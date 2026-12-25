import { recentActionStrings, isNearDuplicateChoice, keyFor, normalize } from './comparison.js';

/**
 * Summarize story pacing and detect stagnation / repetition so the GM and
 * fallback engine always drive the narrative forward rather than circling.
 */
export function analyzeStoryMomentum(state = {}) {
  const history = state.history || [];
  const turn = state.turn || 0;
  const act = state.act || 1;
  const recentActions = recentActionStrings(state);
  const recentOffers = (state.recentChoiceHistory || [])
    .slice(-6)
    .map(c => (typeof c === 'string' ? c : (c?.label || c?.command || '')))
    .filter(Boolean);

  // Detect repetition in recent player actions or lack of recent forward system events
  let repeatCount = 0;
  for (let i = 1; i < recentActions.length; i++) {
    if (isNearDuplicateChoice(recentActions[i], recentActions[i - 1])) repeatCount++;
  }

  const tail = history.slice(-8);
  const hasProgressMarker = tail.some(e =>
    e?.type === 'system' && /^(?:Found:|Victory!|Acquired:|Progress complete|Past choice echoes|Chronicle shift|You travel|Goal completed)/i.test(e.text || '')
  );
  const recentNarrations = tail.filter(e => e?.type === 'narration').length;
  const idleStreak = hasProgressMarker ? 0 : Math.max(0, recentNarrations - 1);
  const stagnationTurns = Math.max(repeatCount * 2, idleStreak);

  const milestones = state.campaignArc?.milestones?.length || 0;
  const tension = state.campaignArc?.tension || 0;
  let suggestedAct = act;
  if (act === 1 && (milestones >= 2 || turn >= 12)) suggestedAct = 2;
  else if (act === 2 && (milestones >= 4 || tension >= 7 || turn >= 26)) suggestedAct = 3;

  const activeQuest = (state.quests?.active || [])[0];
  const activeGoal = (state.playerGoals || []).find(g => g.status === 'active');
  const seed = state.story?.seed || {};
  const activeLead = activeQuest?.title
    || activeGoal?.title
    || state.storyShift?.text
    || (seed.villain ? `confronting ${seed.villain}` : '')
    || (seed.artifact ? `uncovering ${seed.artifact}` : '');

  const forbidden = [];
  const seen = new Set();
  for (const text of [
    ...recentActions.slice(-4),
    ...(state.actionChoices || []).map(c => c?.label).filter(Boolean),
    ...recentOffers.slice(-6),
  ]) {
    const k = keyFor(text);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    forbidden.push(normalize(text, 72));
  }

  return {
    stagnationTurns,
    stalled: stagnationTurns >= 2,
    recentActions,
    forbidden: forbidden.slice(0, 9),
    activeLead,
    missingMainQuest: turn >= 2 && (state.quests?.active || []).length === 0,
    suggestedAct,
    actTransitionDue: suggestedAct > act,
  };
}
