// HTTP boundary tests with a stub upstream. No network traffic leaves this machine.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { lightConfig, textMiddleware } from '../../gateway/text-gateway.mjs';
import { NARRATOR, GEAR_PATH, UTILITY, AGENT_PATH } from '../../ai/routing/text-providers.js';

const tip = '/api/text/tip';
const narrator = NARRATOR.baseUrl;
const keys = { openuncensored: 'mock-narrator', commandcode: 'mock-goat' };
const body = {
  messages: [{ role: 'user', content: 'Private campaign text' }], temperature: 0.6,
  max_tokens: 80, model: 'ignored', stream: false,
};
const lightEnv = {
  ARCANE_LIGHT_URL: 'https://example.test/v1/chat/completions',
  ARCANE_LIGHT_API_KEY: 'mock-light', ARCANE_LIGHT_MODEL: 'small',
};
assert.equal(lightConfig({}), null);
assert.equal(lightConfig({ ...lightEnv, ARCANE_LIGHT_API_KEY: '' }), null);
assert.equal(lightConfig({ ...lightEnv, ARCANE_LIGHT_URL: 'http://example.test' }), null);

async function withServer(options, run) {
  const calls = [];
  const request = async (url, opts) => {
    calls.push({ url, ...opts, body: JSON.parse(opts.body) });
    if (opts.body.includes('return-denied')) return Response.json({ error: { message: 'mock-narrator' } }, { status: 403 });
    return opts.body.includes('"stream":true')
      ? new Response('data: {"choices":[{"delta":{"content":"A"}}]}\n\ndata: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
      : Response.json({ choices: [{ message: { content: 'OK' } }] });
  };
  const server = createServer(textMiddleware({ keys, request, ...options }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, data, headers) => fetch(base + path, {
    method: data ? 'POST' : 'GET',
    headers: { 'X-Arcane-Text': '1', 'Content-Type': 'application/json', Origin: base, ...headers },
    body: data ? JSON.stringify(data) : undefined,
  });
  try { await run(send, calls); }
  finally { server.closeAllConnections(); server.close(); }
}

await withServer({}, async (send, calls) => {
  assert.deepEqual(await (await send('/api/text/status')).json(), { openuncensored: true, light: true, utility: 'commandcode' });
  assert.equal((await send(narrator, body, { Origin: 'https://example.test' })).status, 403);
  assert.equal((await send(narrator, body, { 'X-Arcane-Text': '' })).status, 403);
  assert.equal((await send('/api/text/commandcode/v1/chat/completions', body)).status, 404);
  assert.equal((await send(narrator, { ...body, max_tokens: 99999 })).status, 400);
  assert.equal((await send(tip, { topic: 'Private campaign text' })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await send(narrator, body)).status, 200);
  assert.equal(calls[0].url, 'https://api.openuncensored.com/v1/chat/completions');
  assert.equal(calls[0].body.model, NARRATOR.model);
  assert.equal(calls[0].headers.Authorization, 'Bearer mock-narrator');
  assert.equal(calls[0].redirect, 'error');
  assert.equal((await send(narrator, { ...body, model: 'glm-5.3-flash-uncensored', top_p: 0.92, frequency_penalty: 0.18, presence_penalty: 0.1 })).status, 200);
  assert.equal(calls[1].body.model, 'glm-5.3-flash-uncensored');
  assert.equal(calls[1].body.top_p, 0.92);
  assert.equal(calls[1].body.frequency_penalty, 0.18);
  assert.equal(calls[1].body.presence_penalty, 0.1);
  const stream = await send(narrator, { ...body, stream: true });
  assert.match(await stream.text(), /data: \[DONE\]/);
  assert.equal((await send(tip, { topic: 'combat' })).status, 200);
  assert.equal(calls[3].url, 'https://api.commandcode.ai/provider/v1/chat/completions');
  assert.equal(calls[3].body.model, UTILITY.model);
  assert.match(calls[3].headers['CommandCode-Session-Id'], /^[a-f\d-]{36}$/);
  assert.equal(calls[3].headers.Authorization, 'Bearer mock-goat');
  assert.equal(calls[0].headers['CommandCode-Session-Id'], undefined);
  const failed = await send(narrator, { ...body, messages: [{role:'user', content:'return-denied'}] });
  assert.equal(failed.status, 403);
  assert.doesNotMatch(await failed.text(), /mock-narrator/);
  assert.equal(calls.length, 5, 'provider failure must not trigger extra billing');
});

await withServer({}, async (send, calls) => {
  const packed = {
    ...body, hp: 11, maxHp: 22, inCombat: true, character: 'Private hero',
    items: [
      { type: 'weapon', name: 'Private label', damageDie: '2d6', slot: 'mainhand', equipped: true, stats: { damage: 6, notes: 'Private notes' } },
      { type: 'armor', name: 'Private unknown', identified: false, stats: { armor: 95 } },
      { type: 'Private type', slot: 'Private slot', damageDie: 'Private die', rarity: 'Private rarity' },
    ],
  };
  assert.equal((await send(GEAR_PATH, packed)).status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.commandcode.ai/provider/v1/chat/completions');
  assert.equal(calls[0].headers.Authorization, 'Bearer mock-goat');
  assert.doesNotMatch(JSON.stringify(calls[0]), /Private|mock-narrator/);
  const facts = JSON.parse(calls[0].body.messages.at(-1).content);
  assert.equal(facts.hp, 11);
  assert.equal(facts.items[0].stats.damage, 6);
  assert.deepEqual(facts.items[1], { type: 'unknown' });
  assert.deepEqual(facts.items[2], { type: 'misc', equipped: false });
  assert.equal((await send(GEAR_PATH, { items: [] })).status, 400);
  assert.equal(calls.length, 1);
});

await withServer({}, async (send, calls) => {
  assert.equal((await send(narrator, { ...body, model: UTILITY.model, stream: true })).status, 200);
  assert.equal(calls[0].url, 'https://api.commandcode.ai/provider/v1/chat/completions');
  assert.equal(calls[0].headers.Authorization, 'Bearer mock-goat');
  assert.equal(calls[0].body.stream, true);
  assert.equal(calls[0].body.model, UTILITY.model);
});

await withServer({ keys: { openuncensored: 'mock-narrator' }, light: null }, async (send, calls) => {
  assert.equal((await send(tip, { topic: 'combat' })).status, 503);
  assert.equal((await send(GEAR_PATH, {items:[{}]})).status, 503);
  assert.equal(calls.length, 0, 'missing utility key must not spend narrator credits');
});

await withServer({ keys: {} }, async (send, calls) => {
  assert.equal((await send(narrator, body)).status, 503);
  assert.equal(calls.length, 0);
});

await withServer({ light: lightConfig(lightEnv) }, async (send, calls) => {
  await send(narrator, { ...body, topic: 'combat' });
  assert.equal(calls[0].body.model, NARRATOR.model);
  await send(tip, { ...body, topic: 'inventory' });
  assert.equal(calls[1].url, lightEnv.ARCANE_LIGHT_URL);
  assert.equal(calls[1].body.model, lightEnv.ARCANE_LIGHT_MODEL);
  assert.equal(calls[1].headers.Authorization, 'Bearer mock-light');
  assert.doesNotMatch(JSON.stringify(calls[1]), /Private campaign text|mock-narrator/);
  assert.match(calls[1].body.messages[0].content, /potion/);
});

await withServer({}, async (send, calls) => {
  const agentPayload = {
    agentId: 'intent',
    model: UTILITY.model,
    messages: [{ role: 'user', content: 'Classify: I decline the contract.' }],
    max_tokens: 180,
    temperature: 0.2,
  };
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'evil' })).status, 400);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, max_tokens: 999 })).status, 400);
  assert.equal((await send(AGENT_PATH, agentPayload, { 'X-Arcane-Text': '' })).status, 403);
  assert.equal(calls.length, 0);
  const res = await send(AGENT_PATH, agentPayload);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.agentId, 'intent');
  assert.equal(json.provider, 'commandcode');
  assert.equal(calls[0].url, 'https://api.commandcode.ai/provider/v1/chat/completions');
  assert.match(calls[0].headers['CommandCode-Session-Id'], /^[a-f\d-]{36}$/);
  assert.equal(calls[0].body.stream, false);
  assert.equal(calls[0].body._agentId, undefined);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'relationship_detector', max_tokens: 260 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'cartographer', max_tokens: 240 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'lore_oracle', max_tokens: 550 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'npc_persona', max_tokens: 220 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'rules_adjudicator', max_tokens: 220 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'quest_detective', max_tokens: 240 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'shopkeeper_agent', max_tokens: 220 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'hint_strategist', max_tokens: 260 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'memory_curator', max_tokens: 220 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'scene_director', max_tokens: 280 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'fact_checker', max_tokens: 240 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'character_architect', max_tokens: 320 })).status, 200);
  assert.equal((await send(AGENT_PATH, { ...agentPayload, agentId: 'duel_opponent', max_tokens: 220 })).status, 200);
});

await withServer({ keys: { openuncensored: 'mock-narrator' }, light: lightConfig(lightEnv) }, async (send, calls) => {
  const res = await send(AGENT_PATH, {
    agentId: 'art_director',
    model: UTILITY.model,
    messages: [{ role: 'user', content: 'Private hero fox scene' }],
    max_tokens: 180,
    temperature: 0.2,
  });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.provider, 'openuncensored');
  assert.equal(calls[0].url, 'https://api.openuncensored.com/v1/chat/completions');
  assert.doesNotMatch(calls[0].url, /example\.test/);
});

await withServer({ keys: {} }, async (send, calls) => {
  const res = await send(AGENT_PATH, {
    agentId: 'intent',
    model: UTILITY.model,
    messages: [{ role: 'user', content: 'hi' }],
    max_tokens: 64,
    temperature: 0.1,
  });
  assert.equal(res.status, 503);
  assert.equal(calls.length, 0);
});

await withServer({
  request: async () => Response.json(
    { error: { message: 'You have insufficient credits to make this request.', type: 'invalid_request_error', code: 'BAD_REQUEST' } },
    { status: 400 },
  ),
}, async (send) => {
  const res = await send(narrator, { ...body, model: UTILITY.model });
  assert.equal(res.status, 402);
  assert.deepEqual(await res.json(), { error: 'insufficient_credits' });
});

console.log('Hosted text tests passed. Separate narration, gear and general tips, specialist agents, streaming, errors and access controls.');
