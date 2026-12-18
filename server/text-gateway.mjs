import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { NARRATOR, ALLOWED_NARRATOR_MODELS, UTILITY, GEAR_PATH, TIP_PATH } from '../src/services/text-providers.js';
import { gearSnapshot } from '../src/services/gear-review.js';
import { readKeys } from './credentials.mjs';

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
  const { messages, max_tokens, temperature, stream, top_p, frequency_penalty, presence_penalty } = input;
  if (!Array.isArray(messages) || !messages.length || messages.length > 200 ||
      !messages.every(m => m && ['system','user','assistant'].includes(m.role) && typeof m.content === 'string') ||
      !Number.isInteger(max_tokens) || max_tokens < 1 || max_tokens > 4096 ||
      !Number.isFinite(temperature) || temperature < 0 || temperature > 2) return null;
  const resolvedModel = typeof input.model === 'string' && ALLOWED_NARRATOR_MODELS.has(input.model)
    ? input.model
    : model;
  const bodyOut = {
    model: resolvedModel,
    messages: messages.map(({role, content}) => ({role, content})),
    max_tokens, temperature, stream: stream === true,
  };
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
    if (!req.url.startsWith('/api/text/')) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    function send(status, value = { error: 'Request failed' }) {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) return res.destroy();
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    }
    if (!sameMachine(req)) return send(403);
    if (req.url === '/api/text/status' && req.method === 'GET') {
      return send(200, { openuncensored: !!keys.openuncensored, light: !!light, utility: light?.provider || null });
    }
    const utility = req.url === TIP_PATH || req.url === GEAR_PATH;
    if ((!utility && req.url !== NARRATOR.baseUrl) || req.method !== 'POST') return send(404);
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(415);
    if (Number(req.headers['content-length']) > 384 * 1024) return send(413);
    const target = utility ? light : { url: narratorUrl, model: NARRATOR.model, key: keys.openuncensored };
    if (!target?.key) return send(503, { error: utility ? 'missing_utility' : 'missing_key' });
    const parsed = await parseRequest(req, target.model).catch(() => null);
    if (!parsed) return send(400);
    if (res.destroyed) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);
    res.once('close', () => controller.abort());
    try {
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${target.key}` };
      // Each utility request is a standalone conversation with no previous messages.
      if (new URL(target.url).hostname === 'api.commandcode.ai') headers['CommandCode-Session-Id'] = randomUUID();
      const response = await request(target.url, {
        method: 'POST', headers, body: JSON.stringify(parsed), redirect: 'error', signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => null);
        const code = payload?.error?.code || payload?.error?.type;
        const safe = ['upgrade_required', 'model_region_unavailable', 'insufficient_credits'].includes(code);
        return send(response.status >= 400 ? response.status : 502, { error: safe ? code : 'provider_error' });
      }
      if (utility) {
        const payload = await response.json();
        const choice = payload.choices?.[0];
        const content = choice?.message?.content;
        if (typeof content !== 'string' || !content.trim() || choice.message.refusal ||
            (choice.finish_reason && choice.finish_reason !== 'stop')) return send(502);
        return send(200, {
          provider: target.provider,
          content: content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim(),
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
    } catch {
      send(controller.signal.aborted ? 504 : 502);
    } finally { clearTimeout(timeout); }
  };
}

export function hostedText() {
  function install(server) { server.middlewares.use(textMiddleware()); }
  return { name: 'arcane-hosted-text', configureServer: install, configurePreviewServer: install };
}
