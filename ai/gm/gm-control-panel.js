// "Ten Foot Pole"-style scannable GM Control-Panel Card generator (pure JS, zero React deps).
import { isNpcVisible } from '../../engine/memory/chronicle-memory';

const BIOME_SKILL_DCS = {
  town: [
    { label: 'Insight', dc: 12 },
    { label: 'Persuasion', dc: 13 },
  ],
  world: [
    { label: 'Survival', dc: 12 },
    { label: 'Perception', dc: 13 },
  ],
  cave: [
    { label: 'Investigation', dc: 13 },
    { label: 'Perception', dc: 14 },
  ],
  scifi: [
    { label: 'Arcana', dc: 13 },
    { label: 'Investigation', dc: 13 },
  ],
};

export function buildGmControlPanel(state = {}) {
  const locName = state.currentLocation || 'Aurelia Crossing';
  const node = state.worldGraph?.nodes?.[locName] || null;
  const env = node?.environment || state.locationEnvironment || 'town';

  const location = {
    name: locName,
    subtitle: node?.subtitle || 'Active Scene',
    environment: env,
    danger: node?.danger || 1,
    summary: node?.summary || 'Keep sensory details crisp and let the AI player lead the pace.',
    landmarks: (node?.landmarks || []).slice(0, 4),
  };

  const npcs = [];
  const seenNames = new Set();

  for (const npc of (state.codex?.npcs || [])) {
    if (!npc?.name || !isNpcVisible(state, npc.name)) continue;
    const key = npc.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    npcs.push({
      name: npc.name,
      role: npc.role || 'Local contact',
      motive: npc.description ? String(npc.description).slice(0, 90) : 'Pursuing ordinary local business.',
    });
    if (npcs.length >= 4) break;
  }

  if (npcs.length < 4) {
    for (const sim of (state.simAdventurers || [])) {
      if (sim?.location !== locName || !sim?.name) continue;
      const key = sim.name.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      npcs.push({
        name: sim.name,
        role: `${sim.species || 'Adventurer'} ${sim.class || ''}`.trim(),
        motive: sim.lastDeed || `Passing through ${locName}.`,
      });
      if (npcs.length >= 4) break;
    }
  }

  if (npcs.length < 4 && state.seasonalArc?.competingFactions?.length) {
    for (const fac of state.seasonalArc.competingFactions) {
      if (npcs.length >= 4) break;
      npcs.push({
        name: fac.name,
        role: 'Faction agent',
        motive: fac.goal,
      });
    }
  }

  const clocks = (state.worldClocks || [])
    .filter(c => (c?.progress || 0) < (c?.max || 1))
    .slice(0, 3)
    .map(c => ({ id: c.id, name: c.name, progress: c.progress || 0, max: c.max || 6, location: c.location || locName }));

  const hooks = [];
  const arcClue = (state.seasonalArc?.clues || []).find(c => !c.discovered && c.location === locName)
    || (state.seasonalArc?.clues || []).find(c => !c.discovered);
  if (arcClue) {
    hooks.push({
      label: `Arc clue (${arcClue.location})`,
      text: `Near ${arcClue.location}: ${arcClue.hint}`,
    });
  }
  const activeQuest = (state.quests?.active || [])[0];
  if (activeQuest?.title) {
    hooks.push({
      label: `Lead: ${activeQuest.title}`,
      text: `A small reminder of "${activeQuest.title}" surfaces in the background—a witness, notice, or sound the hero can check or ignore.`,
    });
  }
  if (location.landmarks[0] && hooks.length < 3) {
    hooks.push({
      label: location.landmarks[0],
      text: `At ${location.landmarks[0]}, ordinary life carries on while one curious detail stands out to a sharp eye.`,
    });
  }
  if (hooks.length === 0) {
    hooks.push({
      label: 'Calm local beat',
      text: `The street near ${locName} stays quiet and unhurried; a merchant waves casually if the hero looks their way.`,
    });
  }

  const skillChips = BIOME_SKILL_DCS[env] || BIOME_SKILL_DCS.town;
  const quickDcs = [
    { label: 'Easy', dc: 10 },
    { label: 'Moderate', dc: 13 },
    { label: 'Hard', dc: 16 },
    ...skillChips,
  ];

  const arc = state.seasonalArc?.title
    ? {
      title: state.seasonalArc.title,
      theme: state.seasonalArc.theme,
      phase: state.seasonalArc.phase || 1,
      maxPhase: state.seasonalArc.maxPhase || 3,
      endgame: state.seasonalArc.endgame,
      discoveredCount: (state.seasonalArc.clues || []).filter(c => c.discovered).length,
      totalClues: (state.seasonalArc.clues || []).length,
      factions: (state.seasonalArc.competingFactions || []).slice(0, 3),
    }
    : null;

  return { location, npcs, clocks, hooks: hooks.slice(0, 3), quickDcs, arc };
}
