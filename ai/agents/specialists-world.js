import { runSpecialistAgent } from './client.js';
import { setWorldPulse, setLastQualityCue, getLastQualityCue } from './registry.js';

export function shouldRunCartographer(state, { command = '', prose = '', locationChanged = false } = {}) {
  if (locationChanged) return true;
  if ((Number(state?.turn) || 0) % 3 === 0) return true;
  return /\b(?:north|south|east|west|road|path|gate|stair|bridge|port|harbor|district|town|village|arcology|shrine|ruins|tower|forest|cave|travel|head to|walk to|map)\b/i.test(`${command} ${prose}`);
}

export async function runCartographerAgent(state, { command = '', prose = '', locationChanged = false } = {}, opts = {}) {
  const fallback = () => ({ currentSummary: '', environment: '', rumoredLocations: [] });
  const knownPlaces = Object.keys(state.worldGraph?.nodes || {}).slice(0, 18).join(', ');

  const messages = [
    {
      role: 'system',
      content: 'You are a World Cartographer & Atlas Auditor for a fantasy/magitek RPG. Reject scenery fragments. Summarize the current named place if helpful, and extract up to 3 newly mentioned reachable named landmarks. Return ONLY JSON: {"currentSummary":"","environment":"town|world|cave|scifi|","rumoredLocations":[{"name":"","environment":"town|world|cave|scifi","summary":""}]}.',
    },
    {
      role: 'user',
      content: `Current location: ${state.currentLocation || 'Aurelia Crossing'} (changed: ${Boolean(locationChanged)})\nKnown places: ${knownPlaces || 'none'}\nAction: ${command}\nScene:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  return runSpecialistAgent('cartographer', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export function shouldRunLootAuditor(state, { command = '', prose = '', turnItemsAdded = [] } = {}) {
  if (Array.isArray(turnItemsAdded) && turnItemsAdded.length > 0) return true;
  return /\b(?:potion|vial|elixir|scroll|key|ring|amulet|blade|sword|dagger|coin|gold|pack|give|gave|hand|take|took|drink|drank|consume|use|drop|lose|lost|broke|loot|item)\b/i.test(`${command} ${prose}`);
}

export async function runLootInventoryAuditor(state, { command = '', prose = '', turnItemsAdded = [] } = {}, opts = {}) {
  const fallback = () => ({ spuriousItemNames: [], consumedItemNames: [] });
  const addedList = (turnItemsAdded || []).map(i => i?.name).filter(Boolean).join(', ');
  const consumables = (state.inventory || [])
    .filter(i => i?.identified !== false && !i.equipped && (i.type === 'consumable' || /potion|elixir|scroll|ration|torch|vial/i.test(i.name || '')))
    .slice(0, 12)
    .map(i => i.name)
    .join(', ');

  const messages = [
    {
      role: 'system',
      content: 'You are a Loot & Inventory Auditor. Check items auto-added on THIS turn for false positives (gestures, scenery, or unaccepted offers -> spuriousItemNames). Also list consumables clearly drunk/used/given away in this scene (-> consumedItemNames). Return ONLY JSON: {"spuriousItemNames":[],"consumedItemNames":[]}.',
    },
    {
      role: 'user',
      content: `Items added this turn: ${addedList || 'none'}\nCarried consumables: ${consumables || 'none'}\nAction: ${command}\nScene:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  return runSpecialistAgent('loot_inventory_auditor', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export function shouldRunWorldSimulator(state, { locationChanged = false, dayChanged = false } = {}) {
  const turn = Number(state?.turn) || 0;
  return turn >= 2 && (turn % 3 === 0 || locationChanged || dayChanged);
}

export async function runWorldSimulator(state, opts = {}) {
  const fallback = () => ({ rumor: '', sourceFaction: '', location: state.currentLocation || '', clockEcho: '', brief: '' });
  const factions = (state.factions || []).slice(0, 5).map(f => `${f.name}(standing:${f.standing || 0})`).join(', ');
  const clocks = (state.worldClocks || []).filter(c => c.progress < c.max).slice(0, 4).map(c => `${c.name} ${c.progress}/${c.max} @ ${c.location}`).join('; ');

  const messages = [
    {
      role: 'system',
      content: 'You are a Living World Simulator for a slow, player-led RPG. Describe ONE quiet offscreen faction ripple or ambient rumor the player might overhear later. NEVER invent ambushes, sudden attacks, or forced quests. Return ONLY JSON: {"rumor":"","sourceFaction":"","location":"","clockEcho":"","brief":"short background detail"}.',
    },
    {
      role: 'user',
      content: `Day ${state.day || 1} (${state.timeOfDay || 'morning'}) | Location: ${state.currentLocation || 'Aurelia Crossing'}\nFactions: ${factions || 'none'}\nClocks: ${clocks || 'none'}`,
    },
  ];
  const res = await runSpecialistAgent('world_simulator', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && res.data && (res.data.rumor || res.data.brief)) {
    setWorldPulse({
      rumor: String(res.data.rumor || '').slice(0, 180),
      sourceFaction: String(res.data.sourceFaction || '').slice(0, 60),
      location: String(res.data.location || state.currentLocation || '').slice(0, 60),
      brief: String(res.data.brief || res.data.rumor || '').slice(0, 160),
    });
  }
  return res;
}

export async function runProseCritic(state, { command = '', prose = '' } = {}, opts = {}) {
  const fallback = () => ({
    coherenceScore: 8,
    repetitionFlag: false,
    povSlip: false,
    hostilityDrift: false,
    improvementNote: '',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are a Prose Quality Critic for a second-person fantasy RPG. Score coherence (1-10) and flag repetition, POV slip (deciding player feelings/speech), or unprovoked NPC hostility. Return ONLY JSON: {"coherenceScore":8,"repetitionFlag":false,"povSlip":false,"hostilityDrift":false,"improvementNote":"concise fix note if score<=7 or any flag true"}.',
    },
    {
      role: 'user',
      content: `Action: ${command}\nScene:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  const res = await runSpecialistAgent('prose_critic', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && res.data) {
    const d = res.data;
    const score = Number(d.coherenceScore) || 8;
    if (score <= 7 || d.repetitionFlag || d.povSlip || d.hostilityDrift) {
      setLastQualityCue({
        score,
        note: String(d.improvementNote || 'Keep scenes concrete, varied, and grounded.').slice(0, 180),
        flags: [
          d.repetitionFlag ? 'repetition' : '',
          d.povSlip ? 'pov' : '',
          d.hostilityDrift ? 'hostility' : '',
        ].filter(Boolean),
      });
    } else {
      const prev = getLastQualityCue();
      const preserveGuard = prev?.turn === (state.turn || 0)
        && Array.isArray(prev?.flags)
        && prev.flags.some(f => f === 'fact_check' || f === 'hostility_guard');
      if (!preserveGuard) setLastQualityCue(null);
    }
  }
  return res;
}
