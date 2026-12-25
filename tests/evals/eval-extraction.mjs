// 40-case adversarial extraction torture suite. Run: npm run eval:extraction
import assert from 'node:assert/strict';
import {
  segmentProseSpans, maskNonNarration, extractDialogueSpans,
  parseHealedJson, isSceneryNoun, extractProseEntities, reconcileTurnExtraction,
} from '../../engine/extraction/index.js';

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

console.log(`${passed}/40 extraction torture cases passed`);
