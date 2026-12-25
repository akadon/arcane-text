export async function runRaces({
  test, assert, putSaveRecord, getSaveRecord,
  sanitizeStateDelta, classifySceneBeat, detectBeatLoop,
  resolveUpscalerForStyle, scoreSceneVisualDelta,
  selectTtsVoiceForSegment, splitSpeechSegments,
  tryHandleLocalCommand,
}) {
  test('race: out-of-order putSaveRecord never lets older revision clobber newer write', async () => {
    const id = 'race_rev_slot:1';
    await putSaveRecord(id, { saveRevision: 5, turn: 5, character: { name: 'Newer' } });
    await putSaveRecord(id, { saveRevision: 3, turn: 3, character: { name: 'Stale' } });
    const saved = await getSaveRecord(id);
    assert.equal(saved.saveRevision, 5);
    assert.equal(saved.character.name, 'Newer');
  });

  test('Pass 3: schema-gate whitelists offer/offers and rejects malformed entries', () => {
    const clean = sanitizeStateDelta({
      offer: { id: 'o_dock', title: 'Dock Ledger', payer: 'Guild', rewardGold: 35, status: 'offered' },
      offers: [
        { title: 'Salt Shift', rewardGold: 3, status: 'offered' },
        { notATitle: 123 },
      ],
    });
    assert.equal(clean.offer.id, 'o_dock');
    assert.equal(clean.offer.rewardGold, 35);
    assert.equal(clean.offers.length, 1);
    assert.equal(clean.offers[0].title, 'Salt Shift');
  });

  test('Pass 3: beat classifier and loop detector catch repeated mystery clues', () => {
    assert.equal(classifySceneBeat('You wake up and brew tea quietly.', 'wake up'), 'quiet_rest');
    assert.equal(classifySceneBeat('A red wax seal lies beside the crate.', 'inspect'), 'clue_found');
    const history = [
      { type: 'narration', text: 'A strange wax seal marks the crate.' },
      { type: 'narration', text: 'Another rune is etched on the standing stone.' },
      { type: 'narration', text: 'Footsteps echo with a faint warning whisper.' },
    ];
    assert.ok(detectBeatLoop(history).includes('Break the repeated mystery-cue loop'));
    assert.equal(detectBeatLoop([{ type: 'narration', text: 'She drinks warm tea.' }]), '');
  });

  test('Pass 3: style-aware upscaler routing and visual-delta scene gating', () => {
    assert.equal(resolveUpscalerForStyle('anime'), '4x-AnimeSharp.safetensors');
    assert.equal(resolveUpscalerForStyle('comic'), '4x-AnimeSharp.safetensors');
    assert.equal(resolveUpscalerForStyle('painterly'), '4x-UltraSharp.safetensors');
    assert.equal(resolveUpscalerForStyle('anime', 'custom_upscaler.safetensors'), 'custom_upscaler.safetensors');
    assert.equal(resolveUpscalerForStyle('anime', null), null);

    assert.equal(scoreSceneVisualDelta({ imageChanged: false }).shouldPaint, false);
    assert.equal(scoreSceneVisualDelta({ locationChanged: true }).shouldPaint, true);
    assert.equal(scoreSceneVisualDelta({ formChanged: true }).shouldPaint, true);
    assert.equal(scoreSceneVisualDelta({ combatActive: true }).shouldPaint, true);
  });

  test('Pass 3: multi-voice TTS segment splitter & voice selector', () => {
    const segs = splitSpeechSegments('The clerk nods. "Sign here." Rain taps the glass.');
    assert.equal(segs.length, 3);
    assert.equal(segs[1].isDialogue, true);
    assert.equal(selectTtsVoiceForSegment('"Mind the plank."', { Ferryman: { tone: 'gruff' } }), 'am_adam');
    assert.equal(selectTtsVoiceForSegment('Plain narration.', { Ferryman: { tone: 'gruff' } }, 'af_bella'), 'af_bella');
  });

  test('Pass 3: tryHandleLocalCommand handles read-only/local commands without advancing turn', () => {
    const dispatched = [];
    const dispatch = (type, payload) => dispatched.push({ type, payload });
    const current = { loading: false, turn: 4, character: { name: 'Mira' }, inventory: [], equipment: {}, resources: { gold: 30 } };
    const noop = () => {};
    const oracleRef = { current: { question: '', at: 0 } };

    const rInfo = tryHandleLocalCommand({
      rawInput: '/info seal', cmd: 'info seal', cmdLower: 'info seal',
      current, dispatch, setSubject: noop, setShowHints: noop, setTurnNotice: noop,
      oracleRequestRef: oracleRef, openPanel: noop, pushRoll: noop,
    });
    assert.deepEqual(rInfo, { handled: true, readOnly: true });

    const rName = tryHandleLocalCommand({
      rawInput: '/name Cinder', cmd: 'name Cinder', cmdLower: 'name cinder',
      current, dispatch, setSubject: noop, setShowHints: noop, setTurnNotice: noop,
      oracleRequestRef: oracleRef, openPanel: noop, pushRoll: noop,
    });
    assert.deepEqual(rName, { handled: true, readOnly: false });
    assert.equal(dispatched[0].type, 'UPDATE_CHARACTER');
    assert.equal(dispatched[0].payload.name, 'Cinder');

    const rStory = tryHandleLocalCommand({
      rawInput: 'walk to the pier', cmd: 'walk to the pier', cmdLower: 'walk to the pier',
      current, dispatch, setSubject: noop, setShowHints: noop, setTurnNotice: noop,
      oracleRequestRef: oracleRef, openPanel: noop, pushRoll: noop,
    });
    assert.equal(rStory.handled, false);

    // Natural English starting with "ask " MUST NOT hijack into Oracle
    const rNaturalAsk = tryHandleLocalCommand({
      rawInput: 'ask the guild clerk about the high fee',
      cmd: 'ask the guild clerk about the high fee',
      cmdLower: 'ask the guild clerk about the high fee',
      current, dispatch, setSubject: noop, setShowHints: noop, setTurnNotice: noop,
      oracleRequestRef: oracleRef, openPanel: noop, pushRoll: noop,
    });
    assert.equal(rNaturalAsk.handled, false);

    // Explicit /ask and oracle still trigger Oracle
    const rSlashAsk = tryHandleLocalCommand({
      rawInput: '/ask is the gate watched?',
      cmd: 'ask is the gate watched?',
      cmdLower: 'ask is the gate watched?',
      current, dispatch, setSubject: noop, setShowHints: noop, setTurnNotice: noop,
      oracleRequestRef: oracleRef, openPanel: noop, pushRoll: noop,
    });
    assert.deepEqual(rSlashAsk, { handled: true, readOnly: true });
  });
}
