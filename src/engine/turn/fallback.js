import { fallbackActionChoices } from '../../services/action-choices';

/**
 * Deterministic short local fallback reply for offline/timeout recovery using the EXACT same draft & dice (§2A).
 */
export function buildLocalFallbackReply(draft) {
  const loc = draft.draftState?.currentLocation || 'Aurelia Crossing';
  const parts = [];
  if (draft.check) {
    const outcome = draft.check.success ? 'succeeds cleanly' : 'meets sharp resistance';
    parts.push(`Your attempt to ${draft.command} ${outcome} (${draft.check.label} ${draft.check.total} vs DC ${draft.check.dc}).`);
  } else {
    parts.push(`You press forward in ${loc}: ${draft.command}.`);
  }
  if (draft.preResolvedPlayerHit) {
    parts.push(`Your blow lands on ${draft.preResolvedPlayerHit.target} for ${draft.preResolvedPlayerHit.damage} damage.`);
  }
  if (draft.resolvedEnemyTurn?.summary) {
    parts.push(`In response, ${draft.resolvedEnemyTurn.summary}.`);
  } else {
    parts.push(`The scene around ${loc} shifts, opening fresh leads ahead.`);
  }
  const choices = fallbackActionChoices(draft.draftState, parts.join(' ')).map(c => ({
    label: c.label,
    command: c.command,
    check: c.skill || c.check || 'investigation',
  }));
  return `${parts.join(' ')}\n\n\`\`\`json\n${JSON.stringify({ location: loc, choices })}\n\`\`\``;
}
