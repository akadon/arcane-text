/**
 * ISO 24617-2 Multi-NPC Turn Bidding & Floor Control FSM (Volume 2, Frontier 4.4).
 * Prevents chaotic multi-NPC crosstalk by explicitly managing floor ownership,
 * addressed-speaker priority, urgency bidding, and barge-in interrupts.
 */

export const FLOOR_STATES = Object.freeze(['idle', 'player_speaking', 'npc_speaking', 'contested']);

export function createFloorState(presentNpcs = []) {
  return {
    state: 'idle',
    currentSpeaker: null,
    presentNpcs: [...presentNpcs],
    turnCounts: {},
    queue: [],
  };
}

/**
 * Compute floor bids for each present NPC based on direct address, topic relevance,
 * urgency, personality assertiveness, and recent speaking turn fairness.
 */
export function selectNextNpcSpeaker(floorState, candidates = [], { addressedNpc = null, topicTags = [] } = {}) {
  const topicSet = new Set(topicTags.map((t) => String(t).toLowerCase()));
  const scored = candidates.map((npc) => {
    const isAddressed = addressedNpc && String(npc.id || npc.name).toLowerCase() === String(addressedNpc).toLowerCase();
    const relevance = (npc.interests || []).filter((i) => topicSet.has(String(i).toLowerCase())).length;
    const urgency = Math.max(0, Math.min(1, Number(npc.urgency ?? 0.3)));
    const assertiveness = Math.max(0, Math.min(1, Number(npc.assertiveness ?? 0.5)));
    const recentTurns = Number(floorState?.turnCounts?.[npc.id || npc.name] || 0);
    const fairnessPenalty = recentTurns * 0.18;

    const bid = (isAddressed ? 3.0 : 0) + relevance * 0.75 + urgency * 1.4 + assertiveness * 0.6 - fairnessPenalty;
    return {
      npcId: npc.id || npc.name,
      name: npc.name || npc.id,
      bid: Number(bid.toFixed(3)),
      bargeIn: urgency >= 0.9 && !isAddressed,
    };
  });

  scored.sort((a, b) => b.bid - a.bid);
  const winner = scored[0] || null;

  const nextCounts = { ...(floorState?.turnCounts || {}) };
  if (winner) {
    nextCounts[winner.npcId] = (nextCounts[winner.npcId] || 0) + 1;
  }

  return {
    winner,
    bids: scored,
    nextFloor: {
      ...floorState,
      state: winner ? 'npc_speaking' : 'idle',
      currentSpeaker: winner ? winner.npcId : null,
      turnCounts: nextCounts,
      queue: scored.slice(1, 3).map((s) => s.npcId),
    },
  };
}
