// 30-case Model Harness evaluation suite. Run: npm run eval:harness
import assert from 'node:assert/strict';
import {
  getModelProfile, rankRoutesForTask,
  AGENT_CONTRACTS, validateAgainstContract, parseAndValidateAgentOutput, buildMicroRepairMessages,
  estimateTokens, compilePrioritySections,
  hasSentenceLoop, inspectModelOutput,
  recordModelOutcome, getModelScorecards, clearModelScorecards,
} from '../../ai/harness/index.js';

const mem = new Map();
globalThis.sessionStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; };

test('01. deepseek-v4-flash profile is cheap tier', () => assert.equal(getModelProfile('deepseek/deepseek-v4-flash').tier, 'cheap'));
test('02. glm-5.3 profile has high jsonDiscipline', () => assert.ok(getModelProfile('glm-5.3-flash-uncensored').jsonDiscipline >= 0.9));
test('03. unknown model gets safe default profile', () => assert.equal(getModelProfile('custom-x').provider, 'unknown'));
test('04. rankRoutes keeps primary route first', () => {
  const ranked = rankRoutesForTask([
    { provider: 'commandcode', model: 'deepseek/deepseek-v4-flash' },
    { provider: 'openuncensored', model: 'deepseek-v4.1-flash-1214-uncensored' },
    { provider: 'openuncensored', model: 'glm-5.3-flash-uncensored' },
  ], { preferJson: true });
  assert.equal(ranked[0].provider, 'commandcode');
  assert.equal(ranked[1].model, 'glm-5.3-flash-uncensored');
});
test('05. validateAgainstContract passes valid object', () => {
  assert.equal(validateAgainstContract({ passed: true, severity: 'none' }, AGENT_CONTRACTS.fact_checker).valid, true);
});
test('06. validateAgainstContract catches missing required field', () => {
  assert.equal(validateAgainstContract({ passed: true }, AGENT_CONTRACTS.fact_checker).valid, false);
});
test('07. validateAgainstContract catches invalid enum', () => {
  assert.equal(validateAgainstContract({ passed: false, severity: 'catastrophic' }, AGENT_CONTRACTS.fact_checker).valid, false);
});
test('08. validateAgainstContract rejects array', () => {
  assert.equal(validateAgainstContract([1, 2], AGENT_CONTRACTS.intent).valid, false);
});
test('09. parseAndValidateAgentOutput heals trailing commas', () => {
  const res = parseAndValidateAgentOutput('{"passed":true,"severity":"none",}', 'fact_checker');
  assert.equal(res.ok, true);
  assert.equal(res.healed, true);
});
test('10. parseAndValidateAgentOutput handles think leakage', () => {
  const res = parseAndValidateAgentOutput('<think>reason</think>{"answer":"Yes."}', 'lore_oracle');
  assert.equal(res.ok, true);
  assert.equal(res.data.answer, 'Yes.');
});
test('11. parseAndValidateAgentOutput rejects invalid enum', () => {
  const res = parseAndValidateAgentOutput('{"speechAct":"explode"}', 'intent');
  assert.equal(res.ok, false);
});
test('12. parseAndValidateAgentOutput flags invalid JSON', () => {
  assert.equal(parseAndValidateAgentOutput('not json at all', 'intent').ok, false);
});
test('13. buildMicroRepairMessages stays compact', () => {
  const msgs = buildMicroRepairMessages('{"bad":', 'intent', ['Invalid JSON']);
  assert.equal(msgs.length, 2);
  assert.match(msgs[1].content, /Invalid JSON/);
});
test('14. estimateTokens returns positive int', () => assert.ok(estimateTokens('Hello world!') >= 3));
test('15. compilePrioritySections keeps priority 1 even if tight', () => {
  const out = compilePrioritySections([
    { id: 'fluff', priority: 5, content: 'A'.repeat(200) },
    { id: 'dice', priority: 1, content: 'FINAL ROLL: 18' },
  ], 10);
  assert.ok(out.included.includes('dice'));
  assert.ok(out.dropped.includes('fluff'));
});
test('16. compilePrioritySections preserves original section order', () => {
  const out = compilePrioritySections([
    { id: 'first', priority: 2, content: 'one' },
    { id: 'second', priority: 1, content: 'two' },
  ], 200);
  assert.equal(out.text, 'one\n\ntwo');
});
test('17. compilePrioritySections skips empty content', () => {
  const out = compilePrioritySections([{ id: 'empty', priority: 1, content: '   ' }], 100);
  assert.equal(out.included.length, 0);
});
test('18. hasSentenceLoop detects 3x repeated long sentence', () => {
  const s = 'The iron lantern swings silently in the harbor fog.';
  assert.equal(hasSentenceLoop(`${s} ${s} ${s}`), true);
});
test('19. hasSentenceLoop ignores normal prose', () => {
  assert.equal(hasSentenceLoop('Rain hits the cobbles. A gull cries. Ottilie locks the gate.'), false);
});
test('20. inspectModelOutput catches refusal', () => {
  const out = inspectModelOutput("I'm sorry, I cannot assist with that request.");
  assert.equal(out.refusal, true);
  assert.equal(out.ok, false);
});
test('21. inspectModelOutput catches empty output', () => {
  assert.equal(inspectModelOutput('   ').ok, false);
});
test('22. inspectModelOutput flags think leak', () => {
  assert.ok(inspectModelOutput('<think>abc</think>Hello').issues.includes('think_leak'));
});
test('23. inspectModelOutput flags repetition loop', () => {
  const s = 'The cold wind rattles the eastern wooden shutters loudly.';
  assert.ok(inspectModelOutput(`${s} ${s} ${s}`).issues.includes('repetition_loop'));
});
test('24. inspectModelOutput passes clean prose', () => {
  assert.equal(inspectModelOutput('Lanterns gleam over the wet harbor stones.').ok, true);
});
test('25. telemetry records and computes okRate', () => {
  clearModelScorecards();
  recordModelOutcome({ model: 'm1', provider: 'p1', ok: true, jsonValid: true, durationMs: 100 });
  recordModelOutcome({ model: 'm1', provider: 'p1', ok: false, jsonValid: false, durationMs: 300 });
  const card = getModelScorecards().m1;
  assert.equal(card.calls, 2);
  assert.equal(card.okRate, 0.5);
  assert.equal(card.jsonRate, 0.5);
});
test('26. telemetry computes p50 and p95 latency', () => {
  clearModelScorecards();
  for (const ms of [100, 200, 300, 400, 500]) {
    recordModelOutcome({ model: 'm2', provider: 'p1', ok: true, jsonValid: true, durationMs: ms });
  }
  const card = getModelScorecards().m2;
  assert.equal(card.p50Ms, 300);
  assert.ok(card.p95Ms >= 400);
});
test('27. telemetry tracks healed count', () => {
  clearModelScorecards();
  recordModelOutcome({ model: 'm3', ok: true, healed: true, durationMs: 50 });
  assert.equal(getModelScorecards().m3.healed, 1);
});
test('28. telemetry tracks refusals', () => {
  clearModelScorecards();
  recordModelOutcome({ model: 'm4', ok: false, refusal: true, durationMs: 50 });
  assert.equal(getModelScorecards().m4.refusals, 1);
});
test('29. clearModelScorecards empties storage', () => {
  clearModelScorecards();
  assert.deepEqual(getModelScorecards(), {});
});
test('30. validateAgainstContract passes unknown agent gracefully', () => {
  assert.equal(validateAgainstContract({ foo: 'bar' }, AGENT_CONTRACTS.nonexistent).valid, true);
});

console.log(`${passed}/30 model harness cases passed`);
