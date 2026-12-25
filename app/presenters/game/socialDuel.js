import { resolveSocialExchange } from '../../../engine/rules/social-duel';
import { createSeededRng } from '../../../engine/rules/prng';

export function playSocialMove(state, move, duelDramaBoost, dispatch) {
  const chaMod = Math.floor(((state.character?.stats?.cha || 10) - 10) / 2);
  const dramaBonus = duelDramaBoost && (state.dramaTokens ?? 1) >= 2 ? 5 : 0;
  if (dramaBonus > 0) {
    dispatch('ADJUST_DRAMA_TOKENS', -2);
  }
  const duelRand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 163 + (state.socialDuel.exchange || 1) * 17);
  const opponentName = state.socialDuel.opponent;
  const nextDuel = resolveSocialExchange(state.socialDuel, move.id, {
    playerBonus: chaMod + (state.proficiencyBonus || 2) + dramaBonus,
    random: duelRand,
  });
  dispatch('SET_SOCIAL_DUEL', nextDuel.active ? nextDuel : null);
  const lastLog = nextDuel.log?.[nextDuel.log.length - 1];
  if (lastLog?.notes) dispatch('ADD_SYSTEM', { text: `🎭 ${lastLog.notes}${dramaBonus > 0 ? ' (⚡ Drama +5 Inspired)' : ''}` });
  if (nextDuel.outcome?.summary) {
    dispatch('ADD_SYSTEM', { text: `🎭 Duel resolved: ${nextDuel.outcome.summary}` });
    if (nextDuel.outcome.winner === 'player' && /halden/i.test(opponentName || '')) {
      dispatch('SET_FLAG', { key: 'halden_duel_won', value: true });
      dispatch('SET_FLAG', { key: 'manifest_access_granted', value: true });
      dispatch('CLEAR_NPC_REFUSAL', { npc: 'Guard Halden', topic: 'manifest' });
    }
  }
  return dramaBonus > 0;
}
