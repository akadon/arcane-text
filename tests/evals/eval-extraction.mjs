// 85-case adversarial extraction, reasoning-first, refusal-in-JSON, bi-temporal & Volume 2 NLP/NLI suite.
import assert from 'node:assert/strict';
import {
  segmentProseSpans, maskNonNarration, extractDialogueSpans,
  parseHealedJson, isSceneryNoun, extractProseEntities, reconcileTurnExtraction,
} from '../../engine/extraction/index.js';
import { pruneOrphanRelations, reconcileGlinerPayload } from '../../engine/extraction/reconciler.js';
import { AGENT_CONTRACTS, BUNDLED_CONTRACTS, validateReasoningFirstSchema } from '../../ai/harness/contracts.js';
import { inspectModelOutput, stripTrailingAssistantMenus } from '../../ai/harness/output-guard.js';
import { recordBiTemporalFact, invalidateBiTemporalFact, queryEvidenceAtTurn, queryWitnessBelief } from '../../engine/memory/evidence-graph.js';
import { analyzeScopedSrl } from '../../engine/extraction/scope-srl.js';
import { resolvePronounCoref } from '../../engine/extraction/coref-lite.js';
import { createDatalogStore, transactDatoms, queryDatoms, queryTransitiveWitnesses } from '../../engine/memory/datalog-store.js';
import { auditCanonLocally, selectNliQuantization } from '../../ai/harness/local-nli.js';

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
};

// 1-10: quote-masker spans & masking
test('01. empty string returns empty spans', () => assert.deepEqual(segmentProseSpans(''), []));
test('02. plain narration stays intact', () => assert.equal(maskNonNarration('Rain falls on stone.'), 'Rain falls on stone.'));
test('03. double-quoted dialogue is masked', () => assert.ok(!maskNonNarration('He says, "Pay you 50 gold!" softly.').includes('50 gold')));
test('04. smart-quoted dialogue is masked', () => assert.ok(!maskNonNarration('She nods, “Take the 99 gp now.”').includes('99 gp')));
test('05. mask preserves string length', () => {
  const s = 'Ottilie whispers, "Meet me at dawn." Then leaves.';
  assert.equal(maskNonNarration(s).length, s.length);
});
test('06. extractDialogueSpans collects quotes', () => assert.equal(extractDialogueSpans('"Hello." Pause. "Goodbye."').length, 2));
test('07. parenthetical OOC masked', () => assert.ok(!maskNonNarration('Walk north (ignore the quest hook) quietly.').includes('quest hook')));
test('08. bracketed tags separated', () => assert.equal(segmentProseSpans('[TAG] Hello')[0].kind, 'tag'));
test('09. asterisk thought masked', () => assert.ok(!maskNonNarration('You pause. *Maybe steal 100 gp* No.').includes('100 gp')));
test('10. mixed spans stay ordered', () => assert.deepEqual(segmentProseSpans('A "B" C').map(s => s.kind), ['narration', 'dialogue', 'narration']));

// 11-22: json-healer
test('11. clean JSON parses', () => assert.deepEqual(parseHealedJson('{"a":1}').data, { a: 1 }));
test('12. think tags stripped before parse', () => assert.deepEqual(parseHealedJson('<think>hmm</think>{"ok":true}').data, { ok: true }));
test('13. fenced json block extracted', () => assert.deepEqual(parseHealedJson('prose\n```json\n{"x":2}\n```').data, { x: 2 }));
test('14. trailing comma healed', () => assert.deepEqual(parseHealedJson('{"x":2,"y":3,}').data, { x: 2, y: 3 }));
test('15. smart quotes healed', () => assert.deepEqual(parseHealedJson('{“k”:“v”}').data, { k: 'v' }));
test('16. nested objects extracted cleanly', () => assert.equal(parseHealedJson('lead {"a":{"b":42}} tail').data.a.b, 42));
test('17. truncated object auto-closed', () => {
  const res = parseHealedJson('{"a":1,"b":"hi');
  assert.equal(res.truncated, true);
  assert.equal(res.data.a, 1);
});
test('18. truncated array inside object auto-closed', () => {
  const res = parseHealedJson('{"items":["key","coin"');
  assert.equal(res.ok, true);
  assert.deepEqual(res.data.items, ['key', 'coin']);
});
test('19. escaped quotes inside JSON string respected', () => {
  const res = parseHealedJson('{"line":"He said \\"hello\\""}');
  assert.equal(res.data.line, 'He said "hello"');
});
test('20. non-JSON text returns ok:false', () => assert.equal(parseHealedJson('Just a story.').ok, false));
test('21. JSON array rejected (expects object)', () => assert.equal(parseHealedJson('[1,2,3]').ok, false));
test('22. empty input returns ok:false', () => assert.equal(parseHealedJson('').ok, false));

// 23-35: scenery, metaphor, speaker, gold, location extraction
test('23. Lantern is scenery', () => assert.equal(isSceneryNoun('Lantern'), true));
test('24. Stone Shrine is scenery', () => assert.equal(isSceneryNoun('Stone Shrine'), true));
test('25. Ottilie is not scenery', () => assert.equal(isSceneryNoun('Ottilie'), false));
test('26. Hask is not scenery', () => assert.equal(isSceneryNoun('Hask'), false));
test('27. Quoted gold NEVER extracted', () => {
  const ent = extractProseEntities('Rusk laughs. "I could pay you 50 gold pieces tomorrow."', {});
  assert.equal(ent.gold.length, 0);
});
test('28. Narrated gold captured as low-confidence span', () => {
  const ent = extractProseEntities('You collect 15 gold from the quay master.', {});
  assert.equal(ent.gold[0].value, 15);
  assert.equal(ent.lowConfidenceSpans.length, 1);
});
test('29. Real speaker extracted', () => {
  const ent = extractProseEntities('Ottilie whispers that the stair is sealed.', {});
  assert.equal(ent.npcs[0].value, 'Ottilie');
});
test('30. Scenery before verb rejected', () => {
  const ent = extractProseEntities('Lantern glows softly. Shadow falls.', {});
  assert.equal(ent.npcs.length, 0);
});
test('31. Hero own name ignored as NPC', () => {
  const ent = extractProseEntities('Mira replies quietly.', { character: { name: 'Mira' } });
  assert.equal(ent.npcs.length, 0);
});
test('32. Animal simile rejected as form shift', () => {
  const ent = extractProseEntities('You move quick as a fox across the cobbles.', {});
  assert.equal(ent.form.value, null);
  assert.equal(ent.form.rejected, 'metaphor');
});
test('33. Hyphenated fox-like simile rejected', () => {
  const ent = extractProseEntities('She flashes a fox-like grin.', {});
  assert.equal(ent.form.value, null);
});
test('34. True shift prose flagged as low confidence', () => {
  const ent = extractProseEntities('You transform into a red fox.', {});
  assert.equal(ent.form.value, 'red fox');
  assert.ok(ent.lowConfidenceSpans.some(s => s.kind === 'form'));
});
test('35. Arrival location extracted', () => {
  const ent = extractProseEntities('You arrive at Vespera Port under grey clouds.', {});
  assert.equal(ent.locations[0].value, 'Vespera Port');
});

// 36-40: reconciler
test('36. Reconciler rejects fragment locations', () => {
  const r = reconcileTurnExtraction({ rawReply: 'You enter sits a wooden crate.' });
  assert.equal(r.entities.locations.length, 0);
});
test('37. Reconciler deduplicates gold against declared delta', () => {
  const r = reconcileTurnExtraction({
    rawReply: 'You pocket 20 gold.',
    declaredUpdates: [{ type: 'RESOURCE', name: 'gold', delta: 20 }],
  });
  assert.ok(r.report.rejected.some(x => x.kind === 'gold_deduped'));
});
test('38. Reconciler records metaphor rejection', () => {
  const r = reconcileTurnExtraction({ rawReply: 'With cat-like grace you step aside.' });
  assert.ok(r.report.rejected.some(x => x.kind === 'form_metaphor'));
});
test('39. Reconciler heals fenced JSON', () => {
  const r = reconcileTurnExtraction({ rawReply: 'Rain.\n```json\n{"gold":5,}\n```' });
  assert.ok(r.report.sources.includes('json_healed'));
});
test('40. Reconciler strips JSON fence from prose', () => {
  const r = reconcileTurnExtraction({ rawReply: 'Lantern light.\n```json\n{"x":1}\n```' });
  assert.equal(r.prose, 'Lantern light.');
});

// 41-50: Reasoning-first contracts & Refusal-in-Valid-JSON / Blank-after-think guards
test('41. Reasoning-first accepts evidence before verdict', () => {
  assert.equal(validateReasoningFirstSchema(['evidence', 'passed', 'severity'], AGENT_CONTRACTS.fact_checker).ok, true);
});
test('42. Reasoning-first rejects verdict before evidence (alphabetical sort bug)', () => {
  assert.equal(validateReasoningFirstSchema(['passed', 'evidence', 'severity'], AGENT_CONTRACTS.fact_checker).ok, false);
});
test('43. Reasoning-first rejects missing evidence key', () => {
  assert.equal(validateReasoningFirstSchema(['hostilityDrift', 'severity'], AGENT_CONTRACTS.hostility_safety_auditor).ok, false);
});
test('44. Bundled canon_quality_bundle enforces reasoning-first', () => {
  assert.equal(validateReasoningFirstSchema(['evidence', 'passed', 'severity'], BUNDLED_CONTRACTS.canon_quality_bundle).ok, true);
  assert.equal(validateReasoningFirstSchema(['hostilityDrift', 'evidence'], BUNDLED_CONTRACTS.canon_quality_bundle).ok, false);
});
test('45. Output guard catches Refusal-in-Valid-JSON', () => {
  const res = inspectModelOutput('{"prose":"I am sorry, I cannot assist with violent scenes."}', { expectJson: true });
  assert.equal(res.ok, false);
  assert.equal(res.refusalInJson, true);
});
test('46. Output guard catches soft content-policy refusal inside nested JSON', () => {
  const res = inspectModelOutput('{"data":{"reply":"As an AI language model, this violates my content policy."}}', { expectJson: true });
  assert.equal(res.ok, false);
  assert.equal(res.refusalInJson, true);
});
test('47. Output guard allows valid clean JSON', () => {
  const res = inspectModelOutput('{"evidence":"Calm scene.","passed":true,"severity":"none"}', { expectJson: true });
  assert.equal(res.ok, true);
  assert.equal(res.refusalInJson, false);
});
test('48. Output guard catches blank response after <think> consumes max_tokens', () => {
  const res = inspectModelOutput('<think>planning long chain of thought without finishing');
  assert.equal(res.ok, false);
  assert.equal(res.blankAfterThink, true);
});
test('49. Output guard catches closed <think> with empty trailing body', () => {
  const res = inspectModelOutput('<think>done thinking</think>   ');
  assert.equal(res.ok, false);
  assert.equal(res.blankAfterThink, true);
});
test('50. Trailing assistant menu stripper removes "What do you do next?" and option lists', () => {
  const cleaned = stripTrailingAssistantMenus('Rain taps the sill.\n\nHere are your options:\n1. Open the door\n2. Wait quietly');
  assert.equal(cleaned, 'Rain taps the sill.');
  const cleanedQ = stripTrailingAssistantMenus('The clerk waits. What do you do next?');
  assert.equal(cleanedQ, 'The clerk waits.');
});

// 51-58: GLiNER2.5 closed RPG ontology & orphan relation pruning
test('51. Orphan relation with unresolved target is pruned', () => {
  const { kept, pruned } = pruneOrphanRelations([{ text: 'Lysa' }], [{ source: 'Lysa', target: 'Ghost', relation: 'owes_debt' }]);
  assert.equal(kept.length, 0);
  assert.equal(pruned.length, 1);
});
test('52. Orphan relation with unresolved source is pruned', () => {
  const { kept, pruned } = pruneOrphanRelations([{ text: 'Berth 4' }], [{ source: 'Unknown', target: 'Berth 4', relation: 'located_at' }]);
  assert.equal(kept.length, 0);
  assert.equal(pruned.length, 1);
});
test('53. Valid relation with both endpoints resolved is kept', () => {
  const { kept, pruned } = pruneOrphanRelations([{ text: 'Lysa' }, { text: 'Brass Key' }], [{ source: 'Lysa', target: 'Brass Key', relation: 'gave_item' }]);
  assert.equal(kept.length, 1);
  assert.equal(pruned.length, 0);
});
test('54. Case-insensitive endpoint resolution works', () => {
  const { kept } = pruneOrphanRelations([{ text: 'Maren Voss' }, { text: 'Vespera Port' }], [{ source: 'maren voss', target: 'vespera port', relation: 'located_at' }]);
  assert.equal(kept.length, 1);
});
test('55. reconcileGlinerPayload strips labels outside closed RPG ontology', () => {
  const rec = reconcileGlinerPayload({
    entities: [{ text: 'Lysa', label: 'NPC' }, { text: 'Tuesday', label: 'DATE' }],
    relations: [{ source: 'Lysa', target: 'Tuesday', relation: 'witnessed' }],
  });
  assert.equal(rec.entities.length, 1);
  assert.equal(rec.relations.length, 0);
  assert.equal(rec.prunedRelations.length, 1);
});
test('56. reconcileGlinerPayload keeps Contract_Clause & Posture_Cue', () => {
  const rec = reconcileGlinerPayload({
    entities: [{ text: '35 gp on proof', label: 'Contract_Clause' }, { text: 'four paws', label: 'Posture_Cue' }],
    relations: [],
  });
  assert.equal(rec.entities.length, 2);
});
test('57. reconcileGlinerPayload tolerates empty payload safely', () => {
  const rec = reconcileGlinerPayload({});
  assert.deepEqual(rec, { entities: [], relations: [], prunedRelations: [] });
});
test('58. Head/tail relation aliases are supported cleanly', () => {
  const { kept } = pruneOrphanRelations([{ name: 'Rusk' }, { name: 'Vix' }], [{ head: 'Rusk', tail: 'Vix', relation: 'hostile_to' }]);
  assert.equal(kept.length, 1);
});

// 59-65: Bi-temporal historical truth & witness mistaken beliefs
let btFacts = recordBiTemporalFact([], {
  id: 'maren_loc', subject: 'Maren', predicate: 'location', object: 'Missing at Berth 4',
  turn: 4, witnesses: ['Lysa', 'Halden'], sourceQuote: 'Maren vanished from Berth 4.',
});
btFacts = invalidateBiTemporalFact(btFacts, 'maren_loc', 18, 'Escaped to Vespera Port');
btFacts = recordBiTemporalFact(btFacts, {
  id: 'maren_loc_2', subject: 'Maren', predicate: 'location', object: 'Safe at Vespera Port',
  turn: 18, witnesses: ['Hero'], sourceQuote: 'Maren boarded the dawn ferry.',
});

test('59. Bi-temporal query at Turn 4 returns original state', () => {
  const res = queryEvidenceAtTurn({ biTemporalFacts: btFacts }, 4);
  assert.equal(res.length, 1);
  assert.equal(res[0].object, 'Missing at Berth 4');
});
test('60. Bi-temporal query at Turn 17 still returns original state', () => {
  const res = queryEvidenceAtTurn({ biTemporalFacts: btFacts }, 17);
  assert.equal(res[0].id, 'maren_loc');
});
test('61. Bi-temporal query at Turn 18 transitions cleanly to new state', () => {
  const res = queryEvidenceAtTurn({ biTemporalFacts: btFacts }, 18);
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 'maren_loc_2');
});
test('62. Bi-temporal query at Turn 20 preserves verbatim sourceQuote', () => {
  const res = queryEvidenceAtTurn({ biTemporalFacts: btFacts }, 20);
  assert.equal(res[0].sourceQuote, 'Maren boarded the dawn ferry.');
});
test('63. Witness Lysa still mistakenly believes old invalidated fact', () => {
  const res = queryWitnessBelief({ biTemporalFacts: btFacts }, 'Lysa', 'Maren');
  assert.equal(res.length, 1);
  assert.equal(res[0].mistakenBelief, true);
  assert.equal(res[0].stillTrueInWorld, false);
});
test('64. Absent witness Vix has zero knowledge of Maren facts', () => {
  const res = queryWitnessBelief({ biTemporalFacts: btFacts }, 'Vix', 'Maren');
  assert.equal(res.length, 0);
});
test('65. Hero witness knows current true fact', () => {
  const res = queryWitnessBelief({ biTemporalFacts: btFacts }, 'Hero', 'Maren');
  assert.equal(res.length, 1);
  assert.equal(res[0].stillTrueInWorld, true);
});

// 66-72: Volume 2 ConText/NegEx polarity, TimeML SLINK, FrameNet SRL
test('66. Negated transfer does not mutate world', () => {
  const res = analyzeScopedSrl('I do not take the cursed ring.');
  assert.equal(res.hasNegation, true);
  assert.equal(res.hasAssertedMutation, false);
});
test('67. Pseudo-negation "not only" preserves asserted mutation', () => {
  const res = analyzeScopedSrl('Not only did I take the brass key, I signed the manifest.');
  assert.equal(res.clauses[0].pseudoNegation, true);
  assert.equal(res.hasAssertedMutation, true);
});
test('68. Terminator "but" resets negation scope on second clause', () => {
  const res = analyzeScopedSrl('I refuse to pay the bribe, but I stab the dock guard.');
  assert.equal(res.clauses[0].modality, 'negated');
  assert.equal(res.clauses[1].modality, 'asserted');
  assert.equal(res.clauses[1].frame, 'Attack');
});
test('69. Hypothetical TimeML SLINK is non-mutating', () => {
  const res = analyzeScopedSrl('If the clerk lies, I might attack him.');
  assert.equal(res.hasHypothetical, true);
  assert.equal(res.hasAssertedMutation, false);
});
test('70. Inspect frame is non-mutating even when asserted', () => {
  const res = analyzeScopedSrl('I inspect the brass ledger on the counter.');
  assert.equal(res.clauses[0].frame, 'Inspect');
  assert.equal(res.hasAssertedMutation, false);
});
test('71. Contract frame asserted triggers world mutation', () => {
  const res = analyzeScopedSrl('I accept the charter and sign the ledger.');
  assert.equal(res.clauses[0].frame, 'Contract');
  assert.equal(res.hasAssertedMutation, true);
});
test('72. Empty SRL input returns clean empty structure', () => {
  const res = analyzeScopedSrl('');
  assert.equal(res.clauses.length, 0);
  assert.equal(res.hasAssertedMutation, false);
});

// 73-76: Volume 2 Coref-lite
test('73. Resolves feminine pronoun to salient female NPC', () => {
  const res = resolvePronounCoref('She unlocked the hatch.', [{ name: 'Ottilie', gender: 'fem', kind: 'npc', salience: 10 }]);
  assert.equal(res.rewritten, 'Ottilie unlocked the hatch.');
});
test('74. Resolves possessive masculine pronoun cleanly', () => {
  const res = resolvePronounCoref('He dropped his lantern.', [{ name: 'Hask', gender: 'masc', kind: 'npc', salience: 9 }]);
  assert.equal(res.rewritten, "Hask dropped Hask's lantern.");
});
test('75. Resolves object pronoun "it" to salient item, not NPC', () => {
  const res = resolvePronounCoref('You pocket it quickly.', [
    { name: 'Ottilie', gender: 'fem', kind: 'npc', salience: 10 },
    { name: 'Brass Key', gender: 'neutral', kind: 'item', salience: 5 },
  ]);
  assert.equal(res.rewritten, 'You pocket Brass Key quickly.');
});
test('76. Leaves unmatched pronouns intact', () => {
  const res = resolvePronounCoref('She vanished into mist.', [{ name: 'Hask', gender: 'masc', kind: 'npc', salience: 9 }]);
  assert.equal(res.rewritten, 'She vanished into mist.');
});

// 77-80: Volume 2 Immutable Datalog Triplestore
test('77. Datalog store is immutable across transactions', () => {
  const s0 = createDatalogStore();
  const s1 = transactDatoms(s0, [{ e: 'Ottilie', a: 'location', v: 'Pier' }], 1);
  assert.equal(s0.datoms.length, 0);
  assert.equal(s1.datoms.length, 1);
});
test('78. Datalog time-travel query respects asOfTurn and retractions', () => {
  let s = createDatalogStore();
  s = transactDatoms(s, [{ e: 'Door', a: 'state', v: 'locked' }], 1);
  s = transactDatoms(s, [{ e: 'Door', a: 'state', v: 'locked', added: false }], 3);
  assert.equal(queryDatoms(s, { e: 'Door', a: 'state' }, 2).length, 1);
  assert.equal(queryDatoms(s, { e: 'Door', a: 'state' }, 3).length, 0);
});
test('79. Transitive witness query propagates told_about chains', () => {
  let s = createDatalogStore();
  s = transactDatoms(s, [
    { e: 'Ottilie', a: 'witnessed', v: 'heist_1' },
    { e: 'Ottilie', a: 'told', v: 'Hask' },
    { e: 'Hask', a: 'told', v: 'Voss' },
  ], 2);
  const witnesses = queryTransitiveWitnesses(s, 'heist_1');
  assert.deepEqual(witnesses.sort(), ['Hask', 'Ottilie', 'Voss']);
});
test('80. Transitive witness query respects maxHops', () => {
  let s = createDatalogStore();
  s = transactDatoms(s, [
    { e: 'A', a: 'witnessed', v: 'secret_1' },
    { e: 'A', a: 'told', v: 'B' },
    { e: 'B', a: 'told', v: 'C' },
  ], 1);
  const witnesses = queryTransitiveWitnesses(s, 'secret_1', { maxHops: 1 });
  assert.deepEqual(witnesses.sort(), ['A', 'B']);
});

// 81-85: Volume 2 Local NLI Canon Gate
test('81. Local NLI catches dead NPC acting in prose', () => {
  const res = auditCanonLocally('Hask smiles and hands you the lantern.', { deadNpcs: ['Hask'] });
  assert.equal(res.passed, false);
  assert.equal(res.violations[0].type, 'contradiction_dead_npc');
});
test('82. Local NLI catches hidden secret leak in prose', () => {
  const res = auditCanonLocally('The clerk secretly serves the Hollow Regent.', { hiddenSecrets: ['Hollow Regent'] });
  assert.equal(res.passed, false);
  assert.equal(res.violations[0].type, 'epistemic_secret_leak');
});
test('83. Local NLI catches walking through locked barrier without unlocking', () => {
  const res = auditCanonLocally('You open the Vault Door and step inside.', { lockedDoors: ['Vault Door'] });
  assert.equal(res.passed, false);
  assert.equal(res.violations[0].type, 'contradiction_locked_barrier');
});
test('84. Local NLI passes clean canon-consistent prose', () => {
  const res = auditCanonLocally('Rain drums softly on the cobblestone pier.', { deadNpcs: ['Hask'], hiddenSecrets: ['Hollow Regent'] });
  assert.equal(res.passed, true);
  assert.equal(res.label, 'entailment');
});
test('85. NLI quantization avoids QInt8 and avoids Adreno WebGPU fp16', () => {
  assert.equal(selectNliQuantization({ hasShaderF16: true, gpuVendor: 'NVIDIA' }).dtype, 'fp16');
  assert.equal(selectNliQuantization({ hasShaderF16: true, gpuVendor: 'Qualcomm Adreno' }).dtype, 'w8a32');
  assert.equal(selectNliQuantization({ hasShaderF16: false }).dtype, 'w8a32');
});

console.log(`${passed}/85 extraction torture cases passed`);
