import { gearSnapshot, parseGearReview } from '../../engine/rules/gear-review.js';
import { ALLOWED_NARRATOR_MODELS, NARRATOR, NARRATOR_MODELS, UTILITY, GEAR_PATH, TIP_PATH } from './text-providers.js';

const NARRATOR_PREFS_KEY = 'at_narrator_prefs';
const ROUTE_TELEMETRY_KEY = 'at_route_telemetry';
let aiSessionOffline = false;

export function markAiSessionOffline(flag = true) {
  aiSessionOffline = Boolean(flag);
}

export function isAiSessionOffline() {
  return aiSessionOffline;
}

export class ProviderError extends Error {
  constructor(message, { code = 'provider_error', status = 0, provider = '', model = '', retryable = true, skipProvider = false } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.status = status;
    this.provider = provider;
    this.model = model;
    this.retryable = retryable;
    this.skipProvider = skipProvider;
  }
}

export function recordRouteAttempt({ provider = '', model = '', durationMs = 0, outcome = 'ok', code = '' } = {}) {
  try {
    const prev = getRouteTelemetry();
    const next = [...prev.slice(-24), { provider, model, durationMs: Math.round(durationMs), outcome, code, at: Date.now() }];
    sessionStorage.setItem(ROUTE_TELEMETRY_KEY, JSON.stringify(next));
  } catch { /* telemetry must never affect a turn */ }
}

export function getRouteTelemetry() {
  try {
    const data = JSON.parse(sessionStorage.getItem(ROUTE_TELEMETRY_KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export const SAMPLING_PRESETS = {
  focused: { id: 'focused', label: 'Focused', tempOffset: -0.08, top_p: 0.88, frequency_penalty: 0.14, presence_penalty: 0.06, desc: 'Tighter rules/JSON adherence and grounded prose.' },
  balanced: { id: 'balanced', label: 'Balanced', tempOffset: 0, top_p: 0.92, frequency_penalty: 0.18, presence_penalty: 0.1, desc: 'Scene-adaptive temperature with anti-repetition sampling.' },
  creative: { id: 'creative', label: 'Expressive', tempOffset: 0.08, top_p: 0.95, frequency_penalty: 0.24, presence_penalty: 0.16, desc: 'More vivid character voice, twists, and sensory flair.' },
  glm_natural: { id: 'glm_natural', label: 'Natural (GLM)', tempOffset: 0.06, top_p: 0.95, frequency_penalty: 0, presence_penalty: 0, desc: 'Zero repetition penalties (top_p 0.95) for natural GLM 5.x / DeepSeek prose.' },
};

export function getNarratorPrefs() {
  const defaults = { model: NARRATOR.model, samplingPreset: 'balanced' };
  try {
    const raw = JSON.parse(localStorage.getItem(NARRATOR_PREFS_KEY) || '{}');
    return {
      model: ALLOWED_NARRATOR_MODELS.has(raw.model) ? raw.model : defaults.model,
      samplingPreset: SAMPLING_PRESETS[raw.samplingPreset] ? raw.samplingPreset : defaults.samplingPreset,
    };
  } catch {
    return defaults;
  }
}

export function setNarratorPrefs(patch = {}) {
  const prev = getNarratorPrefs();
  const next = {
    model: ALLOWED_NARRATOR_MODELS.has(patch.model) ? patch.model : prev.model,
    samplingPreset: SAMPLING_PRESETS[patch.samplingPreset] ? patch.samplingPreset : prev.samplingPreset,
  };
  try { localStorage.setItem(NARRATOR_PREFS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function getConfig() {
  const prefs = getNarratorPrefs();
  return { ...NARRATOR, model: prefs.model, samplingPreset: prefs.samplingPreset };
}

export { NARRATOR_MODELS };

export async function checkServerStatus() {
  try {
    const res = await fetch('/api/text/status', {
      headers: { 'X-Arcane-Text': '1' }, signal: AbortSignal.timeout(3500), cache: 'no-store',
    });
    if (!res.ok) throw new Error();
    const flags = await res.json();
    return { connected: true, configured: flags.openuncensored === true || flags.utility === 'commandcode', light: flags.light === true, utility: flags.utility || null };
  } catch {
    return { connected: false, configured: false, light: false, utility: null };
  }
}

export function buildChatBody(config, { messages, temperature = 0.8, max_tokens = 600, stream = false, top_p, frequency_penalty, presence_penalty } = {}) {
  const out = { model: config.model, messages, temperature, max_tokens, stream };
  if (Number.isFinite(top_p)) out.top_p = top_p;
  if (Number.isFinite(frequency_penalty)) out.frequency_penalty = frequency_penalty;
  if (Number.isFinite(presence_penalty)) out.presence_penalty = presence_penalty;
  return out;
}

export function requestChat(config, options, signal) {
  return postText(config, buildChatBody(config, options), signal);
}

async function postText(config, data, signal) {
  const res = await fetch(config.baseUrl, {
    method: 'POST',
    headers: {
      'X-Arcane-Text': '1', 'Content-Type': 'application/json',
      Accept: data.stream ? 'text/event-stream, application/json' : 'application/json',
    },
    body: JSON.stringify(data),
    signal,
  });
  const type = res.headers.get('content-type') || '';
  if (res.ok && /^(text\/event-stream|application\/json)\b/i.test(type)) return res;
  const code = (await res.json().catch(() => null))?.error || '';
  const reason = {
    upgrade_required: 'Your plan does not include API access.',
    missing_utility: 'Run npm run setup:commandcode and restart the game server.',
    missing_key: 'Missing server key. Run npm run setup:text and restart the game server.',
    model_region_unavailable: 'This model is unavailable in your region.',
    insufficient_credits: 'The provider reports insufficient credit.',
    invalid_request: 'The request was rejected as malformed.',
    payload_too_large: 'The prompt exceeded the local gateway size limit.',
    unsupported_media_type: 'Unexpected request format.',
    rate_limit_exceeded: 'Rate limited. Try again in a moment.',
    invalid_api_key: 'The provider rejected the key.',
  }[code] || ({
    400: 'The request was rejected as malformed.',
    401: 'The provider rejected the key.',
    402: 'Check the provider balance.',
    403: 'Access denied. Check your plan and use the game on localhost.',
    413: 'The prompt exceeded the local gateway size limit.',
    429: 'Rate limited. Try again in a moment.',
    502: 'The provider could not complete the request.',
    504: 'The provider timed out.',
  })[res.status] || 'Start the game with npm run dev or npm run preview on this PC.';
  const nonRetryable = res.status === 413 || res.status === 415
    || code === 'invalid_request' || code === 'payload_too_large' || code === 'unsupported_media_type'
    || (res.status === 400 && !code);
  const skipProvider = res.status === 401 || res.status === 402
    || ['missing_key', 'missing_utility', 'insufficient_credits', 'upgrade_required', 'invalid_api_key'].includes(code);
  const resolvedCode = code || (
    nonRetryable ? 'invalid_request'
      : res.status === 402 ? 'insufficient_credits'
        : res.status === 401 ? 'auth_error'
          : res.status === 429 ? 'rate_limited'
            : res.status === 504 ? 'timeout'
              : 'provider_error'
  );
  throw new ProviderError(`${config.label} · ${reason}`, {
    code: resolvedCode,
    status: res.status,
    provider: config.provider || '',
    model: config.model || '',
    retryable: !nonRetryable,
    skipProvider,
  });
}

export function checkCompletion(choice, { allowLength = false } = {}) {
  const reason = choice?.finish_reason;
  const blockedReason = reason && reason !== 'stop' && !(allowLength && reason === 'length');
  if (choice?.message?.refusal || choice?.delta?.refusal || blockedReason) {
    throw new Error('The narrator did not finish the reply. Try another action or narrator.');
  }
}

// Session-only totals. Providers do not always report usage on streams.
export function recordReply(provider, usage) {
  try {
    const key = `at_usage_${provider}`;
    const prev = getUsage(provider);
    sessionStorage.setItem(key, JSON.stringify({
      replies: prev.replies + 1,
      tokens: prev.tokens + (Number(usage?.total_tokens) || 0),
    }));
  } catch { /* Metering must never affect a turn. */ }
}

export function getUsage(provider) {
  try {
    const stats = JSON.parse(sessionStorage.getItem(`at_usage_${provider}`));
    if (Number.isFinite(stats?.replies) && Number.isFinite(stats.tokens)) return stats;
  } catch { /* No session storage. */ }
  return { replies: 0, tokens: 0 };
}

export async function apiCall(messages, { temperature = 0.8, max_tokens = 600, top_p, frequency_penalty, presence_penalty, signal } = {}) {
  const config = getConfig();
  const timeout = AbortSignal.timeout(120000);
  const res = await requestChat(config, { messages, temperature, max_tokens, top_p, frequency_penalty, presence_penalty },
    signal ? AbortSignal.any([signal, timeout]) : timeout);
  const data = await res.json();
  const choice = data.choices?.[0];
  checkCompletion(choice);
  const content = choice?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('Empty narrator reply.');
  recordReply(config.provider, data.usage);
  return content;
}

async function requestUtility(path, input, signal) {
  const timeout = AbortSignal.timeout(45000);
  const res = await postText({ label: 'Gear and rules', baseUrl: path }, input,
    signal ? AbortSignal.any([signal, timeout]) : timeout);
  const { provider, content, tokens } = await res.json();
  if (typeof content !== 'string' || !content.trim()) throw new Error('Empty adviser reply.');
  recordReply(provider === 'custom' ? 'custom' : UTILITY.provider, { total_tokens: tokens });
  return content.trim();
}

export function requestRuleTip(topic, signal) {
  return requestUtility(TIP_PATH, { topic }, signal);
}

export async function reviewInventory(input, signal) {
  const snapshot = gearSnapshot(input);
  if (!snapshot.items.length) throw new Error('Your pack is empty.');
  const result = await requestUtility(GEAR_PATH, snapshot, signal);
  const review = parseGearReview(result, snapshot.items.length);
  if (!review) throw new Error('No matching item in the response. Try reviewing your pack again.');
  return review;
}
