import { AGENT_PATH, AGENT_ROUTES } from '../routing/text-providers.js';
import { recordReply } from '../routing/ai-config.js';
import { AGENT_SPECS, isAgentEnabled, recordAgentTrace } from './registry.js';
import { isProviderCoolingDown, markProviderCooldown, resetProviderCooldowns } from './pool.js';
import {
  parseAndValidateAgentOutput,
  buildMicroRepairMessages,
  rankRoutesForTask,
  recordModelOutcome,
  inspectModelOutput,
} from '../harness/index.js';
import { getProviderCapabilities } from '../routing/ai-adapters.js';
import { healPromptBoundary } from '../routing/local-control.js';
import { logTelemetry } from '../routing/telemetry-client.js';

const BREAKER_COOLDOWN_MS = 20000;
let breakerOpenUntil = 0;

export function resetAgentCircuitBreaker() {
  breakerOpenUntil = 0;
  resetProviderCooldowns();
}

export function parseAgentJson(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!cleaned) return null;
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch { /* try extracting outermost JSON object */ }
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(candidate.slice(start, end + 1));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch { return null; }
  }
  return null;
}

/**
 * Execute one focused specialist micro-agent chat.
 * Starts on Command Code DeepSeek, falls back to OpenUncensored Flash, and
 * silently returns the deterministic fallback if offline, timed out, or invalid.
 */
export async function runSpecialistAgent(agentId, messages, options = {}) {
  const spec = AGENT_SPECS[agentId];
  const {
    signal,
    timeoutMs = spec?.timeoutMs || 5000,
    maxTokens = spec?.maxTokens || 240,
    temperature = spec?.temperature ?? 0.25,
    turn = 0,
    phase = spec?.phase || 'pre',
    entity = '',
    fallback = null,
    prefs = undefined,
    fetchImpl = globalThis.fetch,
  } = options;

  const runFallback = (reason = 'fallback') => ({
    ok: false,
    source: reason,
    agentId,
    data: typeof fallback === 'function' ? fallback() : null,
  });

  if (!spec || !isAgentEnabled(agentId, prefs)) {
    return runFallback('disabled');
  }
  if (signal?.aborted) {
    return { ok: false, source: 'aborted', agentId, data: null };
  }
  if (Date.now() < breakerOpenUntil || typeof fetchImpl !== 'function') {
    return runFallback('offline_fallback');
  }

  const startedAt = Date.now();
  const skippedProviders = new Set();
  let lastError = '';
  let sawOfflineFailure = false;

  for (const route of rankRoutesForTask(AGENT_ROUTES, { preferJson: true })) {
    if (signal?.aborted) return { ok: false, source: 'aborted', agentId, data: null };
    if (route.provider && (skippedProviders.has(route.provider) || isProviderCoolingDown(route.provider, 'agent'))) continue;

    const timeout = AbortSignal.timeout(Math.max(800, timeoutMs));
    const attemptSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

    const healedMessages = (messages || []).map((m, idx) => (
      idx === (messages.length - 1) && m?.content
        ? { ...m, content: healPromptBoundary(m.content) }
        : m
    ));
    const caps = getProviderCapabilities(route.provider);

    try {
      const res = await fetchImpl(AGENT_PATH, {
        method: 'POST',
        headers: {
          'X-Arcane-Text': '1',
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          agentId,
          model: route.model,
          messages: healedMessages,
          max_tokens: maxTokens,
          temperature,
          ...(caps?.supportsJsonObject ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: attemptSignal,
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        const code = errPayload?.error || '';
        lastError = code || `http_${res.status}`;
        if (res.status === 429 || code === 'rate_limit_exceeded') {
          markProviderCooldown(route.provider, 12000, 'agent');
          if (route.provider) skippedProviders.add(route.provider);
          continue;
        }
        if (res.status === 503 && (code === 'missing_key' || code === 'missing_utility')) {
          sawOfflineFailure = true;
          markProviderCooldown(route.provider, 60000);
          if (route.provider) skippedProviders.add(route.provider);
          continue;
        }
        if (res.status === 401 || res.status === 402 || ['invalid_api_key', 'insufficient_credits', 'upgrade_required'].includes(code)) {
          markProviderCooldown(route.provider, 60000);
          if (route.provider) skippedProviders.add(route.provider);
          continue;
        }
        if (res.status === 413 || res.status === 415 || code === 'invalid_request' || (res.status === 400 && !code)) {
          break;
        }
        continue;
      }

      const payload = await res.json().catch(() => null);
      const rawContent = String(payload?.content || '');
      const guard = inspectModelOutput(rawContent, { expectJson: true });
      if (guard.refusal || guard.blankAfterThink) {
        recordModelOutcome({ model: route.model, provider: route.provider, ok: false, jsonValid: false, durationMs: Date.now() - startedAt });
        lastError = guard.refusalInJson ? 'refusal_in_json' : (guard.blankAfterThink ? 'blank_after_think' : 'refusal');
        continue;
      }
      let checked = parseAndValidateAgentOutput(rawContent, agentId);
      let data = checked.ok ? checked.data : parseAgentJson(rawContent);
      let healed = checked.healed;
      let totalTokens = Number(payload?.tokens) || 0;

      // 1-shot micro-repair if raw output failed JSON parsing or typed contract validation
      if ((!data || !checked.ok) && rawContent.trim() && !attemptSignal.aborted) {
        const repairRes = await fetchImpl(AGENT_PATH, {
          method: 'POST',
          headers: {
            'X-Arcane-Text': '1',
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            agentId,
            model: route.model,
            messages: buildMicroRepairMessages(rawContent, agentId, checked.errors),
            max_tokens: Math.min(260, Math.max(64, maxTokens)),
            temperature: 0.05,
          }),
          signal: attemptSignal,
        }).catch(() => null);
        if (repairRes?.ok) {
          const repairPayload = await repairRes.json().catch(() => null);
          const repaired = parseAndValidateAgentOutput(repairPayload?.content || '', agentId);
          totalTokens += Number(repairPayload?.tokens) || 0;
          if (repaired.ok && repaired.data) {
            checked = repaired;
            data = repaired.data;
            healed = true;
          }
        }
      }

      const durationMs = Date.now() - startedAt;
      if (!data || !checked.ok) {
        recordModelOutcome({ model: route.model, provider: route.provider, ok: false, jsonValid: false, durationMs });
        lastError = !data ? 'invalid_json' : 'contract_invalid';
        logTelemetry('issues', {
          kind: 'agent_parse_error',
          level: 'warn',
          agentId,
          turn,
          provider: route.provider,
          model: route.model,
          reason: lastError,
          rawSnippet: rawContent.slice(0, 600),
        });
        continue;
      }
      breakerOpenUntil = 0;
      const tokens = totalTokens;
      const provider = payload?.provider || route.provider || '';
      const model = payload?.model || route.model || '';
      recordModelOutcome({ model, provider, ok: true, jsonValid: checked.ok, healed, durationMs });
      recordReply(provider || route.provider, { total_tokens: tokens });
      recordAgentTrace({
        agentId,
        phase,
        turn,
        entity,
        status: 'ok',
        provider,
        model,
        durationMs,
        tokens,
        brief: data.brief || data.reason || data.recap || '',
      });
      logTelemetry('prompts', {
        kind: 'agent',
        agentId,
        phase,
        turn,
        entity,
        provider,
        model,
        durationMs,
        tokens,
        healed,
        messages: healedMessages,
        rawContent,
        parsed: data,
      });
      return { ok: true, source: 'ai', agentId, provider, model, tokens, durationMs, data };
    } catch (err) {
      if (signal?.aborted) {
        return { ok: false, source: 'aborted', agentId, data: null };
      }
      const isNetwork = err?.name === 'TypeError' || /fetch|network/i.test(String(err?.message || ''));
      if (isNetwork) sawOfflineFailure = true;
      lastError = timeout.aborted ? 'timeout' : (err?.message || 'network_error');
    }
  }

  if (sawOfflineFailure && skippedProviders.size === 0) {
    breakerOpenUntil = Date.now() + BREAKER_COOLDOWN_MS;
  } else if (sawOfflineFailure && skippedProviders.size >= new Set(AGENT_ROUTES.map(r => r.provider)).size) {
    breakerOpenUntil = Date.now() + BREAKER_COOLDOWN_MS;
  }

  recordAgentTrace({
    agentId,
    phase,
    turn,
    entity,
    status: 'fallback',
    durationMs: Date.now() - startedAt,
    error: lastError,
  });
  logTelemetry('issues', {
    kind: 'agent_fallback',
    level: 'warn',
    agentId,
    phase,
    turn,
    entity,
    durationMs: Date.now() - startedAt,
    error: lastError,
  });
  return runFallback('fallback');
}
