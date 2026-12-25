// Multi-faction Alexandrian-style "Seasonal Arc" blueprints (8–15 session scope, chill-paced).
import { createSeededRng } from '../services/prng';

export const SEASONAL_ARCS = [
  {
    id: 'gilded_ledger_heist',
    title: 'The Three-Key Ledger',
    theme: 'Urban Faction Heist',
    targetSessions: 10,
    summary: 'Three factions quietly bid for a lost harbor ledger linking Aurelia Crossing tariffs to Helios-9 freight.',
    endgame: 'Decide who holds the ledger—publish it to the Vanguard, trade it to the Veil, or hand it to Helios-9.',
    competingFactions: [
      { name: "Adventurer's Vanguard", goal: 'Protect dockworkers and expose tariff fraud cleanly.' },
      { name: 'Crimson Veil Syndicate', goal: 'Acquire the ledger before anyone else can burn it.' },
      { name: 'Helios Directorate', goal: 'Keep eastern Rift shipping lanes quiet and regulated.' },
    ],
    clues: [
      { id: 'ledger_berth', location: 'Aurelia Crossing', hint: 'A duplicate wax stamp in the Guild manifest room names Berth 4.', discovered: false },
      { id: 'ledger_broker', location: 'Vespera Port', hint: 'A harbor auctioneer holds the second cipher key in a brass signet.', discovered: false },
      { id: 'ledger_pass', location: 'Helios-9 Arcology', hint: 'Transit logs show who signed the last sealed freight cylinder.', discovered: false },
      { id: 'ledger_vault', location: 'Hollowbone Crypts', hint: 'The original ledger sits inside a dry stone vault behind the old customs seal.', discovered: false },
    ],
  },
  {
    id: 'lantern_bell_mystery',
    title: 'The Quiet Toll',
    theme: 'Gothic Mystery',
    targetSessions: 10,
    summary: 'A sunken chapel bell begins ringing softly at dusk, drawing curious travelers and cautious wardens alike.',
    endgame: 'Learn what the bell is warning against—calm the oath, seal the vault, or claim its relic.',
    competingFactions: [
      { name: 'Wildheart Circle', goal: 'Keep the marsh ward intact without waking the drowned oath.' },
      { name: 'Crimson Veil Syndicate', goal: 'Salvage the old chapel relics before the tide shifts.' },
      { name: "Adventurer's Vanguard", goal: 'Map safe causeways and keep merchant roads open.' },
    ],
    clues: [
      { id: 'bell_rubbing', location: 'Aurelia Crossing', hint: 'A retired bell-founder recognizes the bronze rubbing and its inscription.', discovered: false },
      { id: 'bell_causeway', location: 'Drowned Bellmire', hint: 'Marked reed stakes reveal a dry low-tide path to the sunken tower.', discovered: false },
      { id: 'bell_shrine', location: 'Whispering Timberline', hint: 'An overgrown fox-shrine mirrors the exact same vow carved in cedar.', discovered: false },
      { id: 'bell_auction', location: 'Vespera Port', hint: 'A smuggled bronze clapper surfaced in the Night Bazaar last week.', discovered: false },
    ],
  },
  {
    id: 'rift_frontier_delve',
    title: 'The Frontier Charter',
    theme: 'Frontier Expedition',
    targetSessions: 12,
    summary: 'Surveyors open a charter for the eastern frontier; factions compete to chart safe camps and old ruins.',
    endgame: 'File the final frontier charter—backing conservation, open trade, or Helios-9 research.',
    competingFactions: [
      { name: 'Helios Directorate', goal: 'Anchor a permanent relay linking Aurelia to the eastern Rift.' },
      { name: 'Wildheart Circle', goal: 'Keep the cedar shrines and wild borderlands protected.' },
      { name: "Adventurer's Vanguard", goal: 'Ensure every route posted on the board is safe for rookies.' },
    ],
    clues: [
      { id: 'charter_map', location: 'Aurelia Crossing', hint: 'The Guild Board carries two conflicting surveys of the north ridge.', discovered: false },
      { id: 'charter_cairn', location: 'Whispering Timberline', hint: 'Old ranger cairns mark a sheltered path past the hex-bloom groves.', discovered: false },
      { id: 'charter_core', location: 'Hollowbone Crypts', hint: 'A dormant survey beacon inside the ossuary still matches Helios-9 frequencies.', discovered: false },
      { id: 'charter_relay', location: 'Helios-9 Arcology', hint: 'An engineer in Synth-Clinic Row knows why the first expedition turned back.', discovered: false },
    ],
  },
];

function cloneArc(tpl) {
  return {
    id: tpl.id,
    title: tpl.title,
    theme: tpl.theme,
    targetSessions: tpl.targetSessions,
    summary: tpl.summary,
    endgame: tpl.endgame,
    phase: 1,
    maxPhase: 3,
    competingFactions: tpl.competingFactions.map(f => ({ ...f })),
    clues: tpl.clues.map(c => ({ ...c, discovered: false })),
  };
}

export function pickSeasonalArc(seed = 1337, arcId = null) {
  if (arcId) {
    const exact = SEASONAL_ARCS.find(a => a.id === arcId);
    if (exact) return cloneArc(exact);
  }
  const rng = createSeededRng(((Number(seed) || 1337) ^ 0x51a9) >>> 0);
  const idx = Math.floor(rng() * SEASONAL_ARCS.length);
  return cloneArc(SEASONAL_ARCS[idx] || SEASONAL_ARCS[0]);
}

export function discoverArcClue(arc, clueId) {
  if (!arc || !clueId) return arc;
  const clues = (arc.clues || []).map(c => (c.id === clueId ? { ...c, discovered: true } : c));
  const count = clues.filter(c => c.discovered).length;
  const phase = count >= 3 ? 3 : count >= 2 ? 2 : 1;
  return { ...arc, clues, phase };
}

export function summarizeSeasonalArcForPrompt(arc) {
  if (!arc?.title) return '';
  const openClues = (arc.clues || []).filter(c => !c.discovered);
  const lead = openClues.length > 0
    ? `Open clue locations: ${openClues.slice(0, 2).map(c => c.location).join(', ')}.`
    : 'All core clues found—ready for endgame choice.';
  return `Seasonal Arc "${arc.title}" (${arc.theme}, Phase ${arc.phase || 1}/${arc.maxPhase || 3}): ${lead} Surface clues organically when investigated; never force unprovoked attacks.`;
}
