/**
 * Gloomhaven Dual-Use Stamina Cards (floor(X^2 / 4) tempo math) and
 * Burning Wheel 3-Volley Blind Scripting (Duel of Wits / Fight!) (Volume 2, Frontier 3.2).
 */

/**
 * Maximum active turns from X starting dual-use cards: floor(X^2 / 4).
 */
export function computeMaxStaminaTurns(cardCount) {
  const x = Math.max(0, Math.floor(Number(cardCount || 0)));
  return Math.floor((x * x) / 4);
}

export function createStaminaHand(cards = []) {
  return {
    hand: cards.map((c, idx) => ({ id: c.id || `card_${idx + 1}`, name: c.name || `Card ${idx + 1}`, top: c.top || 'Attack 2', bottom: c.bottom || 'Move 2' })),
    discard: [],
    lost: [],
  };
}

export function playStaminaPair(deck, topCardId, bottomCardId, { burnTop = false, burnBottom = false } = {}) {
  const hand = [...deck.hand];
  const discard = [...deck.discard];
  const lost = [...deck.lost];

  const topIdx = hand.findIndex((c) => c.id === topCardId);
  if (topIdx === -1) return { ok: false, reason: 'missing_top_card', deck };
  const [topCard] = hand.splice(topIdx, 1);

  const bottomIdx = hand.findIndex((c) => c.id === bottomCardId);
  if (bottomIdx === -1) return { ok: false, reason: 'missing_bottom_card', deck };
  const [bottomCard] = hand.splice(bottomIdx, 1);

  (burnTop ? lost : discard).push(topCard);
  (burnBottom ? lost : discard).push(bottomCard);

  return {
    ok: true,
    deck: { hand, discard, lost },
    activeCardsRemaining: hand.length + discard.length,
    exhausted: hand.length < 2 && discard.length < 2,
  };
}

export function restStaminaDeck(deck, { mode = 'short', chosenBurnId = null } = {}) {
  if (deck.discard.length === 0) return { ok: false, reason: 'no_discards', deck };
  const discard = [...deck.discard];
  const burnIdx = chosenBurnId ? discard.findIndex((c) => c.id === chosenBurnId) : 0;
  const [burned] = discard.splice(burnIdx === -1 ? 0 : burnIdx, 1);
  return {
    ok: true,
    mode,
    burned,
    healed: mode === 'long' ? 2 : 0,
    deck: {
      hand: [...deck.hand, ...discard],
      discard: [],
      lost: [...deck.lost, burned],
    },
  };
}

// --- Burning Wheel 3-Volley Blind Scripting ---

const INTERACTION_MATRIX = Object.freeze({
  point: { point: 'both_test', avoid: 'vs_avoid', obfuscate: 'vs_obfuscate', dismiss: 'both_test', feint: 'standard_vs_feint' },
  avoid: { point: 'defend', avoid: 'stalemate', obfuscate: 'stalemate', dismiss: 'defend', feint: 'feint_wins' },
  obfuscate: { point: 'contest_suppress', avoid: 'stalemate', obfuscate: 'stalemate', dismiss: 'contest_suppress', feint: 'feint_wins' },
  dismiss: { point: 'heavy_test', avoid: 'vs_avoid', obfuscate: 'vs_obfuscate', dismiss: 'both_test', feint: 'standard_vs_feint' },
  feint: { point: 'feint_misses', avoid: 'feint_wins', obfuscate: 'feint_wins', dismiss: 'feint_misses', feint: 'both_test' },
});

/**
 * Resolve a 3-volley blind script with anti-Point-spam counter-bonus
 * and proportional Compromise calculation.
 */
export function resolveBlindDuelScript({
  playerVolleys = ['point', 'feint', 'point'],
  opponentVolleys = ['avoid', 'point', 'dismiss'],
  playerBody = 8,
  opponentBody = 8,
  playerRolls = [3, 4, 3],
  opponentRolls = [2, 3, 2],
} = {}) {
  let pBody = playerBody;
  let oBody = opponentBody;
  const log = [];

  for (let i = 0; i < 3; i += 1) {
    const pAct = playerVolleys[i] || 'point';
    const oAct = opponentVolleys[i] || 'point';
    const pConsecutivePoint = i > 0 && pAct === 'point' && playerVolleys[i - 1] === 'point';
    const oConsecutivePoint = i > 0 && oAct === 'point' && opponentVolleys[i - 1] === 'point';

    const pRoll = Number(playerRolls[i] ?? 2) + (oConsecutivePoint && pAct === 'avoid' ? 2 : 0);
    const oRoll = Number(opponentRolls[i] ?? 2) + (pConsecutivePoint && oAct === 'avoid' ? 2 : 0);
    const interaction = INTERACTION_MATRIX[pAct]?.[oAct] || 'both_test';

    let pDmg = 0;
    let oDmg = 0;
    if (interaction === 'feint_wins') oDmg = pRoll;
    else if (interaction === 'feint_misses') pDmg = oRoll;
    else if (interaction === 'both_test' || interaction === 'heavy_test') {
      oDmg = pRoll;
      pDmg = oRoll;
    } else if (interaction === 'vs_avoid' || interaction === 'vs_obfuscate') {
      oDmg = Math.max(0, pRoll - oRoll);
    } else if (interaction === 'defend') {
      pDmg = Math.max(0, oRoll - pRoll);
    }

    pBody = Math.max(0, pBody - pDmg);
    oBody = Math.max(0, oBody - oDmg);
    log.push({ volley: i + 1, pAct, oAct, interaction, pDmg, oDmg, pBody, oBody });
  }

  const winner = oBody <= 0 && pBody > 0 ? 'player' : pBody <= 0 && oBody > 0 ? 'opponent' : pBody >= oBody ? 'player' : 'opponent';
  const winnerLost = winner === 'player' ? playerBody - pBody : opponentBody - oBody;
  const winnerMax = winner === 'player' ? playerBody : opponentBody;
  const lossRatio = winnerMax > 0 ? winnerLost / winnerMax : 0;
  const compromise = lossRatio === 0 ? 'none' : lossRatio < 0.5 ? 'minor' : lossRatio < 0.75 ? 'major' : 'severe';

  return { winner, playerBody: pBody, opponentBody: oBody, compromise, log };
}
