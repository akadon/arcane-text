// Pass-4 Formal Social Combat, Exalted Intimacies, Drama Tokens, Pendragon Traits & Versu Practices
// Pure deterministic JavaScript engine for tense verbal duels, court hearings, auctions, and romance.

import { resolveStanceModifier } from '../world/society/stances.js';
import { resolveBlindDuelScript } from './stamina-cards.js';
import { selectNextNpcSpeaker, createFloorState } from '../world/society/floor-control.js';

export const SOCIAL_MOVES = {
  press_point: {
    id: 'press_point',
    label: 'Press Point',
    rhetoric: 'diplomacy',
    skill: 'persuasion',
    beats: 'feint',
    counteredBy: 'rebuttal',
    desc: 'Drive your core argument directly against their Resolve.',
  },
  rebuttal: {
    id: 'rebuttal',
    label: 'Rebuttal',
    rhetoric: 'manipulation',
    skill: 'insight',
    beats: 'press_point',
    counteredBy: 'feint',
    desc: 'Build Composure shield and deflect incoming Press Point.',
  },
  feint: {
    id: 'feint',
    label: 'Feint & Trap',
    rhetoric: 'manipulation',
    skill: 'deception',
    beats: 'rebuttal',
    counteredBy: 'press_point',
    desc: 'Shatter Composure (1.5x vs Rebuttal) and plant a targetable Contradiction.',
  },
  probe: {
    id: 'probe',
    label: 'Read Intent',
    rhetoric: 'diplomacy',
    skill: 'insight',
    beats: null,
    counteredBy: null,
    desc: 'Expose a hidden NPC Intimacy or telegraph their next volley.',
  },
  instill: {
    id: 'instill',
    label: 'Instill / Tempt',
    rhetoric: 'hostility',
    skill: 'performance',
    beats: null,
    counteredBy: null,
    desc: 'Upgrade or plant an emotional Intimacy to bypass a high Resolve wall.',
  },
};

export const RELATIONSHIP_RESOLVE_SHIFT = {
  hated: 8,
  disliked: 4,
  neutral: 0,
  liked: -4,
  loved: -6,
};

export const DEFAULT_DRAMATIC_TRAITS = {
  merciful_ruthless: 10,     // >=16 Merciful, <=4 Ruthless
  honest_cunning: 10,        // >=16 Honest, <=4 Cunning
  devoted_hedonistic: 10,    // >=16 Devoted, <=4 Hedonistic
  prudent_reckless: 10,      // >=16 Prudent, <=4 Reckless
  arcane_chrome: 10,         // >=16 Arcane-Bound, <=4 Chrome-Pragmatic
};

export const VERSU_PRACTICES = {
  GuildHearing: {
    id: 'GuildHearing',
    label: 'Vanguard Guild Hearing',
    roles: ['Chair', 'Petitioner', 'Witness'],
    affordances: [
      { id: 'cite_charter', label: 'Cite Vanguard Charter', move: 'press_point', req: null, command: 'I cite the Vanguard Guild Charter to press my claim formally.' },
      { id: 'call_witness', label: 'Call Character Witness', move: 'rebuttal', req: null, command: 'I call a character witness to counter the accusation.' },
      { id: 'expose_ledger', label: 'Expose Sealed Ledger', move: 'feint', req: 'has_evidence', command: 'I lay the sealed Berth 4 ledger on the table to expose the contradiction.' },
    ],
  },
  BlackMarketAuction: {
    id: 'BlackMarketAuction',
    label: 'Vespera Shadow Auction',
    roles: ['Auctioneer', 'Bidder', 'Rival'],
    affordances: [
      { id: 'bluff_bid', label: 'Bluff Deep Pockets', move: 'feint', req: null, command: 'I raise my paddle calmly, bluffing deeper coin than the room expects.' },
      { id: 'read_tells', label: 'Read Rival Tells', move: 'probe', req: null, command: 'I study the rival bidder for tells and hesitation.' },
      { id: 'bribe_broker', label: 'Offer Side Favor', move: 'instill', req: null, command: 'I lean toward the broker and offer a quiet side favor.' },
    ],
  },
  FeyBargainCourt: {
    id: 'FeyBargainCourt',
    label: 'Moonthorn Fey Bargain',
    roles: ['Sovereign', 'Supplicant', 'Herald'],
    affordances: [
      { id: 'bind_wording', label: 'Bind Exact Wording', move: 'rebuttal', req: null, command: 'I pin the bargain to its exact literal wording before agreeing.' },
      { id: 'flatter_vanity', label: 'Flatter Ancient Pride', move: 'instill', req: null, command: 'I praise the court with careful ceremony to soften their stance.' },
      { id: 'trade_secret', label: 'Offer a True Secret', move: 'press_point', req: null, command: 'I offer one true secret as weight on the scales.' },
    ],
  },
  TavernCourtship: {
    id: 'TavernCourtship',
    label: 'Hearthside Courtship & Temptation',
    roles: ['Host', 'Partner'],
    affordances: [
      { id: 'tease_closely', label: 'Tease & Lean In', move: 'instill', req: null, command: 'I lean closer with a playful tease to test their composure.' },
      { id: 'read_mood', label: 'Read Ear & Tail Tells', move: 'probe', req: null, command: 'I watch their expression and subtle body tells closely.' },
      { id: 'offer_vow', label: 'Offer Sincere Promise', move: 'press_point', req: null, command: 'I drop the games and offer a sincere, grounded promise.' },
    ],
  },
  DirectorateAudit: {
    id: 'DirectorateAudit',
    label: 'Helios-9 Directorate Audit',
    roles: ['Auditor', 'Subject', 'Handler'],
    affordances: [
      { id: 'cite_protocol', label: 'Cite Transit Protocol', move: 'rebuttal', req: null, command: 'I cite Helios-9 Transit Protocol to challenge the auditor.' },
      { id: 'spoof_clearance', label: 'Spoof Clearance ID', move: 'feint', req: null, command: 'I flash a convincing transit clearance code to throw off the audit.' },
      { id: 'appeal_quota', label: 'Appeal to Efficiency Quota', move: 'press_point', req: null, command: 'I appeal to the Directorate efficiency quota to close the review.' },
    ],
  },
  CaravanParley: {
    id: 'CaravanParley',
    label: 'Roadside Caravan Parley',
    roles: ['CaravanMaster', 'Outrider', 'Traveler'],
    affordances: [
      { id: 'offer_escort', label: 'Offer Armed Escort', move: 'press_point', req: null, command: 'I offer to watch the flanks in exchange for fair passage.' },
      { id: 'haggle_tariff', label: 'Counter Toll Rate', move: 'rebuttal', req: null, command: 'I counter the road tariff with a firmer trade rate.' },
      { id: 'gauge_cargo', label: 'Gauge Hidden Cargo', move: 'probe', req: null, command: 'I eye the wagon axles and tarps to gauge what they are really hauling.' },
    ],
  },
};

export function createSocialDuel({
  opponent = 'Rival Envoy',
  practice = 'GuildHearing',
  playerStatement = 'Win fair terms without concessions',
  opponentStatement = 'Force you to accept strict oversight',
  relationship = 'neutral',
  highStakesDemand = false,
  playerStats = {},
  intimacies = null,
  activeForm = '',
} = {}) {
  const wisMod = Math.floor(((playerStats.wis || 10) - 10) / 2);
  const chaMod = Math.floor(((playerStats.cha || 10) - 10) / 2);
  const relShift = RELATIONSHIP_RESOLVE_SHIFT[String(relationship || 'neutral').toLowerCase()] || 0;
  const npcIntimacies = Array.isArray(intimacies) && intimacies.length > 0
    ? intimacies
    : [
      { id: 'int_duty', kind: 'principle', target: 'Protect faction standing', tier: 'major', revealed: false },
      { id: 'int_pride', kind: 'tie', target: 'Personal honor and pride', tier: 'minor', revealed: true },
    ];
  const hasRevealedMajor = npcIntimacies.some(i => i.revealed && (i.tier === 'major' || i.tier === 'defining'));
  const resolveWall = highStakesDemand && !hasRevealedMajor ? 8 : 0;

  const playerMaxResolve = Math.max(8, 12 + wisMod + Math.max(0, chaMod));
  const npcMaxResolve = Math.max(8, 12 + relShift + resolveWall);

  // Active transformations inject Griftlands-style Parasite traits into social combat.
  const parasites = [];
  if (/fox|vixen|kitsune/i.test(activeForm || '')) {
    parasites.push({ id: 'playful_mischief', label: 'Playful Mischief (+2 Feint dmg, -1 Rebuttal composure)' });
  } else if (/collar|yoke|bound/i.test(activeForm || '')) {
    parasites.push({ id: 'gilded_hesitation', label: 'Gilded Hesitation (-2 hostile pressure unless Drama Token spent)' });
  }

  return {
    active: true,
    opponent,
    practice: VERSU_PRACTICES[practice] ? practice : 'GuildHearing',
    playerStatement,
    opponentStatement,
    exchange: 1,
    maxExchanges: 3,
    playerResolve: playerMaxResolve,
    playerMaxResolve,
    playerComposure: 0,
    npcResolve: npcMaxResolve,
    npcMaxResolve,
    npcComposure: 0,
    resolveWall,
    highStakesDemand,
    intimacies: npcIntimacies,
    parasites,
    bounties: [],
    nextNpcMove: 'press_point',
    log: [],
    outcome: null,
  };
}

export function resolveSocialExchange(duel, playerMoveId = 'press_point', {
  playerBonus = 2,
  npcBonus = 2,
  spendDramaToken = false,
  attitude = 'distanced',
  useBlindScript = false,
  random = Math.random,
} = {}) {
  if (!duel || !duel.active) return duel;
  const move = SOCIAL_MOVES[playerMoveId] || SOCIAL_MOVES.press_point;
  const stanceMod = resolveStanceModifier(attitude, { skill: move.skill || 'persuasion' });
  const npcMoveId = duel.nextNpcMove || ['press_point', 'rebuttal', 'feint'][duel.exchange % 3];
  const npcMove = SOCIAL_MOVES[npcMoveId] || SOCIAL_MOVES.press_point;
  if (useBlindScript) {
    const blind = resolveBlindDuelScript({ playerBody: duel.playerResolve, opponentBody: duel.npcResolve });
    const floor = selectNextNpcSpeaker(createFloorState([duel.opponent]), [{ id: duel.opponent, name: duel.opponent, urgency: 0.7 }]);
    return {
      ...duel,
      active: false,
      playerResolve: blind.playerBody,
      npcResolve: blind.opponentBody,
      outcome: { winner: blind.winner, compromise: blind.compromise, summary: `${floor.winner?.name || duel.opponent} blind-script duel resolved (${blind.winner}, ${blind.compromise} compromise).` },
    };
  }

  const pRoll = Math.floor(random() * 20) + 1 + playerBonus + (stanceMod.modifier || 0) + (spendDramaToken ? 5 : 0);
  const nRoll = Math.floor(random() * 20) + 1 + npcBonus;

  let playerResolve = duel.playerResolve;
  let npcResolve = duel.npcResolve;
  let playerComposure = 0;
  let npcComposure = 0;
  const intimacies = duel.intimacies.map(i => ({ ...i }));
  const bounties = [...(duel.bounties || [])];
  const hasMischief = (duel.parasites || []).some(p => p.id === 'playful_mischief');
  const notes = [];

  // Rebuttal grants Composure before damage resolution
  if (move.id === 'rebuttal') {
    playerComposure = Math.max(2, 4 + Math.floor(playerBonus / 2) - (hasMischief ? 1 : 0));
    notes.push(`You raise ${playerComposure} Composure.`);
  }
  if (npcMove.id === 'rebuttal') {
    npcComposure = Math.max(2, 4 + Math.floor(npcBonus / 2));
  }

  // Probe reveals a hidden Intimacy & telegraphs next move
  if (move.id === 'probe') {
    const hidden = intimacies.find(i => !i.revealed);
    if (hidden) {
      hidden.revealed = true;
      notes.push(`Revealed ${hidden.tier} Intimacy: "${hidden.target}".`);
    } else {
      notes.push(`You read ${duel.opponent}'s posture clearly.`);
    }
  }

  // Instill upgrades an intimacy tier and weakens high-stakes Resolve Wall
  let resolveWall = duel.resolveWall || 0;
  if (move.id === 'instill') {
    const target = intimacies.find(i => i.tier !== 'defining') || intimacies[0];
    if (target) {
      target.revealed = true;
      target.tier = target.tier === 'minor' ? 'major' : 'defining';
      notes.push(`Deepened Intimacy "${target.target}" → ${target.tier}.`);
      if (resolveWall > 0) {
        npcResolve = Math.max(1, npcResolve - Math.min(resolveWall, 6));
        resolveWall = 0;
        notes.push('Resolve wall cracked!');
      }
    }
  }

  // Offensive exchange damage with Burning Wheel / Griftlands triangle counters
  if (['press_point', 'feint'].includes(move.id)) {
    let baseDmg = Math.max(2, Math.floor((pRoll - 6) / 3) + 2);
    if (move.id === 'feint' && hasMischief) baseDmg += 2;
    if (move.beats === npcMove.id) baseDmg = Math.round(baseDmg * 1.5);
    else if (move.counteredBy === npcMove.id) baseDmg = Math.max(1, Math.floor(baseDmg * 0.5));

    const effectiveShield = move.id === 'feint' ? 0 : npcComposure;
    const dealt = Math.max(0, baseDmg - effectiveShield);
    npcResolve = Math.max(0, npcResolve - dealt);
    notes.push(`${move.label} (${pRoll}) deals ${dealt} Resolve damage${move.beats === npcMove.id ? ' (counter!)' : ''}.`);
    if (move.id === 'feint' && dealt > 0) {
      bounties.push({ id: `contradiction_${duel.exchange}`, label: 'Caught Contradiction', bonus: 3 });
    }
  }

  // NPC counter-volley
  if (['press_point', 'feint'].includes(npcMove.id) && npcResolve > 0) {
    let npcDmg = Math.max(2, Math.floor((nRoll - 7) / 3) + 2);
    if (npcMove.beats === move.id) npcDmg = Math.round(npcDmg * 1.5);
    else if (npcMove.counteredBy === move.id) npcDmg = Math.max(1, Math.floor(npcDmg * 0.5));
    const shield = npcMove.id === 'feint' ? 0 : playerComposure;
    const taken = Math.max(0, npcDmg - shield);
    playerResolve = Math.max(0, playerResolve - taken);
    notes.push(`${duel.opponent}'s ${npcMove.label} (${nRoll}) deals ${taken} Resolve damage.`);
  }

  // Check duel end & Burning Wheel Compromise tier
  const nextExchange = duel.exchange + 1;
  let active = true;
  let outcome = null;
  if (npcResolve <= 0 || playerResolve <= 0 || nextExchange > duel.maxExchanges) {
    active = false;
    const playerWon = npcResolve <= 0 || (playerResolve > 0 && (playerResolve / duel.playerMaxResolve) >= (npcResolve / duel.npcMaxResolve));
    const winnerPct = playerWon
      ? playerResolve / Math.max(1, duel.playerMaxResolve)
      : npcResolve / Math.max(1, duel.npcMaxResolve);
    const compromise = winnerPct >= 0.75
      ? 'unconditional'
      : winnerPct >= 0.35
        ? 'minor_compromise'
        : 'major_compromise';
    outcome = {
      winner: playerWon ? 'player' : 'opponent',
      compromise,
      summary: playerWon
        ? (compromise === 'unconditional'
          ? `Unconditional victory! ${duel.opponent} yields: "${duel.playerStatement}".`
          : compromise === 'minor_compromise'
            ? `Victory with Minor Compromise: you achieve "${duel.playerStatement}" with a modest concession.`
            : `Hard-won Major Compromise: both sides bend terms partway.`)
        : `Defeat (${compromise.replace('_', ' ')}): ${duel.opponent} presses "${duel.opponentStatement}".`,
    };
  }

  const nextMoves = ['press_point', 'rebuttal', 'feint'];
  const nextNpcMove = nextMoves[Math.floor(random() * nextMoves.length)];

  return {
    ...duel,
    active,
    exchange: nextExchange,
    playerResolve,
    playerComposure,
    npcResolve,
    npcComposure,
    resolveWall,
    intimacies,
    bounties: bounties.slice(-3),
    nextNpcMove,
    outcome,
    log: [...(duel.log || []), { exchange: duel.exchange, move: move.label, npcMove: npcMove.label, notes: notes.join(' ') }].slice(-6),
  };
}

export function getSignatureTraits(traits = DEFAULT_DRAMATIC_TRAITS) {
  const labels = {
    merciful_ruthless: ['Merciful', 'Ruthless'],
    honest_cunning: ['Honest', 'Cunning'],
    devoted_hedonistic: ['Devoted', 'Hedonistic'],
    prudent_reckless: ['Prudent', 'Reckless'],
    arcane_chrome: ['Arcane-Bound', 'Chrome-Pragmatic'],
  };
  const out = [];
  for (const [key, [highLabel, lowLabel]] of Object.entries(labels)) {
    const val = Number(traits?.[key] ?? 10);
    if (val >= 16) out.push({ key, label: highLabel, value: val });
    else if (val <= 4) out.push({ key, label: lowLabel, value: 20 - val });
  }
  return out;
}

export function getPracticeAffordances(practiceId = 'GuildHearing', facts = {}) {
  const practice = VERSU_PRACTICES[practiceId] || VERSU_PRACTICES.GuildHearing;
  return practice.affordances.filter(a => !a.req || Boolean(facts[a.req]));
}
