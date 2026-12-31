import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  NARRATOR, ALLOWED_NARRATOR_MODELS, UTILITY, GEAR_PATH, TIP_PATH, AGENT_PATH,
  GLINER_EXTRACT_PATH, ALLOWED_AGENT_IDS, BUNDLED_AGENT_IDS,
} from '../ai/routing/text-providers.js';
import { gearSnapshot } from '../engine/rules/gear-review.js';
import { readKeys } from './credentials.mjs';
import { writeTelemetryLog } from './telemetry-log.mjs';

const narratorUrl = 'https://api.openuncensored.com/v1/chat/completions';

// The utility provider receives no free-form player input or story text.
const tipTopics = {
  combat: 'using cover and choosing a target during combat',
  exploration: 'investigating an unfamiliar room',
  dialogue: 'asking an NPC for a useful clue',
  inventory: 'deciding when to use a healing potion',
};
export function lightConfig(env = process.env, keys = {}) {
  // A stored Command Code key can only be sent to this fixed endpoint.
  if (keys.commandcode) return {
    provider: UTILITY.provider, url: 'https://api.commandcode.ai/provider/v1/chat/completions',
    model: UTILITY.model, key: keys.commandcode,
  };

  const { ARCANE_LIGHT_URL: url, ARCANE_LIGHT_MODEL: model, ARCANE_LIGHT_API_KEY: key } = env;
  if (!url || !model || !key) return null;
  try {
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash) return null;
    return { provider: 'custom', url: target.href, model, key };
  } catch { return null; }
}

const loopback = new Set(['::1', '127.0.0.1', '::ffff:127.0.0.1']);

function sameMachine(req) {
  const { host, origin } = req.headers;
  return loopback.has(req.socket.remoteAddress)
    && /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i.test(host)
    && (!origin || origin === `${req.socket.encrypted ? 'https' : 'http'}://${host}`)
    && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
    && req.headers['x-arcane-text'] === '1';
}

async function parseRequest(req, model) {
  let size = 0;
  const parts = [];
  for await (const part of req) {
    size += part.length;
    if (size > 384 * 1024) return null;
    parts.push(part);
  }
  const input = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (req.url === GEAR_PATH) {
    const gear = gearSnapshot(input);
    if (!gear.items.length) return null;
    return {
      model, max_tokens: 480, temperature: 0.3, stream: false,
      messages: [
        { role: 'system', content: 'You are a family-friendly fantasy RPG equipment adviser. Choose the most useful item to inspect right now. Compare the equipped gear and carried options. Consider HP, healing, attunement and combat. Unknown items can only be identified. Never assume unlisted powers or change inventory. Return only JSON {"item":1,"advice":"One or two short sentences explaining a practical next step and why."} Use a 1-based item number. The game displays the name separately, so say "this item" and do not mention its number.' },
        { role: 'user', content: JSON.stringify(gear) },
      ],
    };
  }
  if (req.url === TIP_PATH) {
    if (typeof input.topic !== 'string' || !Object.hasOwn(tipTopics, input.topic)) return null;
    return {
      model, max_tokens: 300, temperature: 0.6, stream: false,
      messages: [{ role: 'user', content: `Give one family-friendly D&D tip for ${tipTopics[input.topic]}. Use two short sentences, no specific characters or invented rules.` }],
    };
  }
  if (req.url === AGENT_PATH) {
    const { agentId, messages, max_tokens, temperature } = input;
    if (typeof agentId !== 'string' || (!ALLOWED_AGENT_IDS.has(agentId) && !BUNDLED_AGENT_IDS.has(agentId))) return null;
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12 ||
        !messages.every(m => m && ['system', 'user', 'assistant'].includes(m.role) && typeof m.content === 'string')) return null;
    const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    if (totalChars > 48000) return null;
    if (!Number.isInteger(max_tokens) || max_tokens < 16 || max_tokens > 1800) return null;
    if (!Number.isFinite(temperature) || temperature < 0 || temperature > 0.8) return null;
    const resolvedModel = input.model === UTILITY.model || (typeof input.model === 'string' && ALLOWED_NARRATOR_MODELS.has(input.model))
      ? input.model
      : UTILITY.model;
    return {
      _agentId: agentId,
      model: resolvedModel,
      messages: messages.map(({ role, content }) => ({ role, content })),
      max_tokens,
      temperature,
      stream: false,
    };
  }
  const { messages, max_tokens, temperature, stream, top_p, frequency_penalty, presence_penalty, reasoning_effort } = input;
  if (!Array.isArray(messages) || !messages.length || messages.length > 200 ||
      !messages.every(m => m && ['system','user','assistant'].includes(m.role) && typeof m.content === 'string') ||
      !Number.isInteger(max_tokens) || max_tokens < 1 || max_tokens > 6144 ||
      !Number.isFinite(temperature) || temperature < 0 || temperature > 2) return null;
  const resolvedModel = input.model === UTILITY.model || typeof input.model === 'string' && ALLOWED_NARRATOR_MODELS.has(input.model)
    ? input.model
    : model;
  const bodyOut = {
    model: resolvedModel,
    messages: messages.map(({role, content}) => ({role, content})),
    max_tokens, temperature, stream: stream === true,
  };
  if (typeof reasoning_effort === 'string' && ['none', 'minimal', 'low', 'medium', 'high'].includes(reasoning_effort)) {
    bodyOut.reasoning_effort = reasoning_effort;
  }
  if (Number.isFinite(top_p) && top_p >= 0.1 && top_p <= 1) bodyOut.top_p = Number(top_p.toFixed(3));
  if (Number.isFinite(frequency_penalty) && frequency_penalty >= -2 && frequency_penalty <= 2) {
    bodyOut.frequency_penalty = Number(frequency_penalty.toFixed(3));
  }
  if (Number.isFinite(presence_penalty) && presence_penalty >= -2 && presence_penalty <= 2) {
    bodyOut.presence_penalty = Number(presence_penalty.toFixed(3));
  }
  return bodyOut;
}

export function textMiddleware({ keys = readKeys(), request = fetch, light = lightConfig(process.env, keys) } = {}) {
  return async function handleText(req, res, next) {
    if (!req.url.startsWith('/api/text/') && req.url !== GLINER_EXTRACT_PATH && req.url !== '/api/log') return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    function send(status, value = { error: 'Request failed' }) {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) return res.destroy();
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    }
    if (!sameMachine(req)) return send(403, { error: 'forbidden' });
    if (req.url === '/api/log') {
      if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' });
      const parts = [];
      let sz = 0;
      for await (const p of req) {
        sz += p.length;
        if (sz > 512 * 1024) return send(413, { error: 'payload_too_large' });
        parts.push(p);
      }
      try {
        const parsedLog = JSON.parse(Buffer.concat(parts).toString('utf8'));
        writeTelemetryLog(parsedLog?.channel || 'issues', parsedLog?.record || {});
      } catch { /* ignore malformed log payloads */ }
      if (!res.destroyed && !res.writableEnded) {
        res.writeHead(204);
        res.end();
      }
      return;
    }
    if (req.url === GLINER_EXTRACT_PATH) {
      if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' });
      const parts = [];
      let sz = 0;
      for await (const p of req) {
        sz += p.length;
        if (sz > 64 * 1024) return send(413, { error: 'payload_too_large' });
        parts.push(p);
      }
      const glinerUrl = process.env.ARCANE_GLINER_URL || 'http://127.0.0.1:8788/extract';
      try {
        const up = await request(glinerUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: Buffer.concat(parts).toString('utf8'),
          signal: AbortSignal.timeout(4000),
        });
        if (!up.ok) return send(503, { error: 'gliner_unavailable' });
        return send(200, await up.json());
      } catch {
        return send(503, { error: 'gliner_unavailable' });
      }
    }
    if (req.url === '/api/text/status' && req.method === 'GET') {
      return send(200, { openuncensored: !!keys.openuncensored, light: !!light, utility: light?.provider || null });
    }
    const utility = req.url === TIP_PATH || req.url === GEAR_PATH;
    const isAgent = req.url === AGENT_PATH;
    if ((!utility && !isAgent && req.url !== NARRATOR.baseUrl) || req.method !== 'POST') return send(404, { error: 'not_found' });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(415, { error: 'unsupported_media_type' });
    const maxLen = isAgent ? 64 * 1024 : 384 * 1024;
    if (Number(req.headers['content-length']) > maxLen) return send(413, { error: 'payload_too_large' });
    let target = utility ? light : { provider: NARRATOR.provider, url: narratorUrl, model: NARRATOR.model, key: keys.openuncensored };
    if (utility && !target?.key) return send(503, { error: 'missing_utility' });
    const parsed = await parseRequest(req, target?.model || UTILITY.model).catch(() => null);
    if (!parsed) return send(400, { error: 'invalid_request' });
    const agentId = isAgent ? parsed._agentId : null;
    const outboundBody = isAgent ? { ...parsed } : parsed;
    if (isAgent) delete outboundBody._agentId;
    if (isAgent) {
      // Never send agent story context to a custom equipment provider.
      if (outboundBody.model === UTILITY.model) {
        if (keys.commandcode) {
          target = lightConfig({}, keys);
        } else if (keys.openuncensored) {
          target = { provider: NARRATOR.provider, url: narratorUrl, model: NARRATOR.model, key: keys.openuncensored };
          outboundBody.model = NARRATOR.model;
        } else {
          target = null;
        }
      } else {
        target = keys.openuncensored
          ? { provider: NARRATOR.provider, url: narratorUrl, model: outboundBody.model, key: keys.openuncensored }
          : null;
      }
    } else if (!utility && outboundBody.model === UTILITY.model) {
      // Never send narrative context to a custom equipment provider.
      target = keys.commandcode ? lightConfig({}, keys) : null;
    }
    if (!target?.key) return send(503, { error: 'missing_key' });
    if (res.destroyed) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), isAgent ? 25000 : 120000);
    req.once('close', () => { if (!req.complete) controller.abort(); });
    res.once('close', () => controller.abort());
    try {
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${target.key}` };
      // Utility/agent requests use fresh UUIDs; narrative requests honor a campaign-sticky session header if provided.
      if (new URL(target.url).hostname === 'api.commandcode.ai') {
        const sticky = !utility && !isAgent && typeof req.headers['x-arcane-session'] === 'string'
          ? req.headers['x-arcane-session'].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : '';
        headers['CommandCode-Session-Id'] = sticky || randomUUID();
      }
      const response = await request(target.url, {
        method: 'POST', headers, body: JSON.stringify(outboundBody), redirect: 'error', signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const rawText = await response.text().catch(() => '');
        let payload = null;
        try { payload = rawText ? JSON.parse(rawText) : null; } catch { /* plain text error */ }
        const rawCode = payload?.error?.code || payload?.error?.type;
        const rawMsg = String(payload?.error?.message || rawText || '');
        if (rawCode === 'insufficient_credits' || /insufficient\s+credits?|out\s+of\s+credits?|purchase\s+more\s+credits?|credit\s+balance/i.test(rawMsg)) {
          writeTelemetryLog('issues', { source: 'gateway', url: req.url, provider: target.provider, model: outboundBody.model, agentId, status: 402, code: 'insufficient_credits', detail: rawMsg.slice(0, 300) });
          return send(402, { error: 'insufficient_credits' });
        }
        const safe = ['upgrade_required', 'model_region_unavailable', 'insufficient_credits', 'invalid_api_key', 'rate_limit_exceeded'].includes(rawCode);
        const outStatus = response.status === 400 ? 502 : (response.status >= 400 ? response.status : 502);
        writeTelemetryLog('issues', { source: 'gateway', url: req.url, provider: target.provider, model: outboundBody.model, agentId, status: response.status, outStatus, code: safe ? rawCode : 'provider_error', detail: rawMsg.slice(0, 300) });
        return send(outStatus, { error: safe ? rawCode : 'provider_error' });
      }
      if (utility || isAgent) {
        const payload = await response.json();
        const choice = payload.choices?.[0];
        const content = choice?.message?.content;
        if (typeof content !== 'string' || !content.trim() || choice.message.refusal ||
            (choice.finish_reason && choice.finish_reason !== 'stop')) {
          writeTelemetryLog('issues', { source: 'gateway', url: req.url, provider: target.provider, model: outboundBody.model, agentId, status: 502, code: 'incomplete_or_refusal', finish_reason: choice?.finish_reason || '', refusal: Boolean(choice?.message?.refusal) });
          return send(502);
        }
        const cleaned = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        if (isAgent) {
          return send(200, {
            agentId,
            provider: target.provider,
            model: outboundBody.model,
            content: cleaned,
            tokens: Number(payload.usage?.total_tokens) || 0,
          });
        }
        return send(200, {
          provider: target.provider,
          content: cleaned,
          tokens: Number(payload.usage?.total_tokens) || 0,
        });
      }
      const type = response.headers.get('content-type') || '';
      if (!/^(text\/event-stream|application\/json)\b/i.test(type)) {
        await response.body.cancel();
        return send(502);
      }
      res.writeHead(200, { 'Content-Type': type, 'X-Accel-Buffering': 'no' });
      await pipeline(Readable.fromWeb(response.body), res, { signal: controller.signal });
    } catch (err) {
      writeTelemetryLog('issues', { source: 'gateway', url: req.url, provider: target?.provider, model: outboundBody?.model, agentId, status: controller.signal.aborted ? 504 : 502, code: controller.signal.aborted ? 'provider_timeout' : 'provider_error', detail: String(err?.message || '').slice(0, 240) });
      send(controller.signal.aborted ? 504 : 502, { error: controller.signal.aborted ? 'provider_timeout' : 'provider_error' });
    } finally { clearTimeout(timeout); }
  };
}

export function hostedText() {
  function install(server) { server.middlewares.use(textMiddleware()); }
  return { name: 'arcane-hosted-text', configureServer: install, configurePreviewServer: install };
}
