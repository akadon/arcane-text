// Campfire / Dawn Sleep-Time Consolidation (append/invalidate-only, never wholesale overwrite).
// Distills chapter summaries and applies soft decay weights to stale rumors during rests or dawn.

export function runSleepConsolidation(state = {}) {
  const turn = Number(state.turn) || 0;
  const day = Number(state.day) || 1;
  const recentNarrations = (state.history || [])
    .filter(e => e?.type === 'narration' && e.text)
    .slice(-5)
    .map(e => String(e.text).replace(/\s+/g, ' ').trim().slice(0, 140));

  const chapterDigest = recentNarrations.length
    ? `Day ${day} (T${turn}) at ${state.currentLocation || 'Aurelia Crossing'}: ${recentNarrations[recentNarrations.length - 1]}`
    : '';

  const activeOffers = (state.worldOffers || []).filter(o => o.status === 'accepted' || o.status === 'fulfilled').length;
  const decayedFacts = (state.biTemporalFacts || []).map(f => {
    if (!f || f.invalidAtTurn !== null) return f;
    const age = Math.max(0, turn - (Number(f.validAtTurn) || 0));
    const salience = Number(Math.max(0.2, 1 - age * 0.015).toFixed(2));
    return { ...f, salience };
  });

  return {
    appendChapterNote: chapterDigest,
    activeObligationsCount: activeOffers,
    biTemporalFacts: decayedFacts,
    preservedAllFacts: decayedFacts.length === (state.biTemporalFacts || []).length,
  };
}
