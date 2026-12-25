import { pickCampfireVignette } from '../../engine/world/companions.js';
import { runSpecialistAgent } from './client.js';
import { setAtmosphereAnchor } from './registry.js';

export function shouldRunCompanionMind(state) {
  return Array.isArray(state?.companions) && state.companions.length > 0;
}

export async function runCompanionMindAgent(state, command, opts = {}) {
  const ally = state?.companions?.[0];
  if (!ally?.name) return { ok: false, source: 'skipped', agentId: 'companion_mind', data: null };

  const fallback = () => ({
    companion: ally.name,
    mood: (ally.bond || 0) >= 4 ? 'loyal' : 'attentive',
    reactionHint: '',
    gambitIdea: '',
    bondDelta: 0,
    brief: '',
  });

  const memories = (ally.memories || []).slice(-3).map(m => m.note).filter(Boolean).join('; ');
  const messages = [
    {
      role: 'system',
      content: `You are ${ally.name}, the hero's traveling companion. Respond with a brief inner mood, reaction hint, and optional tiny bond delta (-1..1). Return ONLY JSON: {"companion":"${ally.name}","mood":"","reactionHint":"","gambitIdea":"","bondDelta":0,"brief":"one short companion cue"}.`,
    },
    {
      role: 'user',
      content: `Species: ${ally.species || 'unknown'} | Role: ${ally.preset || 'vanguard'} | Bond: ${ally.bond || 0}/10\nMemories: ${memories || 'none'}\nHero form: ${state.character?.form || 'baseline'}\nPlayer action: ${command}`,
    },
  ];
  return runSpecialistAgent('companion_mind', messages, {
    ...opts, turn: state.turn || 0, phase: 'pre', entity: ally.name, fallback,
  });
}

export function formatCompanionBrief(data) {
  if (!data?.companion || (!data.brief && !data.reactionHint)) return '';
  return `[COMPANION · ${data.companion}] ${data.reactionHint || data.brief}`.slice(0, 220);
}

export async function runCompanionCampfireAgent(state, companion, opts = {}) {
  const fallback = () => {
    const v = pickCampfireVignette(companion ? [companion] : [], state);
    return { vignette: v?.text || '', bondDelta: v?.bondDelta || 0 };
  };
  if (!companion?.name) return { ok: false, source: 'skipped', data: { vignette: '', bondDelta: 0 } };

  const messages = [
    {
      role: 'system',
      content: `Write ONE short, warm 1-2 sentence campfire moment with companion ${companion.name}. Ground it in the location. Return ONLY JSON: {"vignette":"","bondDelta":1}.`,
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'camp'} | Hero: ${state.character?.name || 'Wanderer'} | Bond: ${companion.bond || 0}/10`,
    },
  ];
  return runSpecialistAgent('companion_mind', messages, {
    ...opts, turn: state.turn || 0, phase: 'interactive', entity: companion.name, fallback,
  });
}

export function shouldRunQuestDetective(state, { prose = '' } = {}) {
  if ((state?.quests?.active?.length || 0) > 0) return true;
  if ((state?.pinnedClues?.length || 0) > 0) return true;
  if (Object.keys(state?.worldOffers || {}).length > 0) return true;
  return /\b(?:clue|lead|secret|mystery|contract|bounty|shrine|crate|key|map|seal|note|letter)\b/i.test(String(prose || ''));
}

export async function runQuestDetective(state, { command = '', prose = '' } = {}, opts = {}) {
  const fallback = () => ({ completedObjectives: [], newClue: null, mysteryPayoffNeeded: false });
  const activeQuests = (state.quests?.active || [])
    .slice(0, 4)
    .map(q => `${q.title}: ${(q.objectives || []).filter(o => !o.done).map(o => o.text).join(' | ') || 'open'}`)
    .join('\n');

  const messages = [
    {
      role: 'system',
      content: 'You are a Quest & Clue Detective. NEVER create unsolicited quests. Only mark an active quest objective complete if the scene clearly accomplished it, and capture at most one concrete new clue. Return ONLY JSON: {"completedObjectives":[{"questTitle":"","objectiveText":""}],"newClue":{"text":"","speaker":""},"mysteryPayoffNeeded":false}.',
    },
    {
      role: 'user',
      content: `Active quests:\n${activeQuests || '(none)'}\nAction: ${command}\nScene:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  return runSpecialistAgent('quest_detective', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export function shouldRunAtmosphereDirector(state, { prose = '', locationChanged = false } = {}) {
  if (locationChanged || (Number(state?.turn) || 0) % 2 === 0) return true;
  return /\b(?:rain|storm|wind|fog|snow|dusk|dawn|night|lantern|fire|harbor|tavern|neon|hum|shadow|sun)\b/i.test(String(prose || ''));
}

export async function runAtmosphereDirector(state, { prose = '', locationChanged = false } = {}, opts = {}) {
  const fallback = () => ({ ambientTrack: '', sensoryAnchor: '', lightingMood: '', weatherHint: '', timeHint: '' });
  const messages = [
    {
      role: 'system',
      content: 'You are an Atmosphere & Soundscape Director. Pick ambientTrack from: rain, forest, campfire, dungeon, tavern, scifi, harbor, none. Note one short sensory anchor and lighting mood. Return ONLY JSON: {"ambientTrack":"","sensoryAnchor":"","lightingMood":"","weatherHint":"","timeHint":""}.',
    },
    {
      role: 'user',
      content: `Place: ${state.currentLocation || 'Aurelia Crossing'} (changed: ${Boolean(locationChanged)}) | Weather: ${state.weather || 'clear'} | Time: ${state.timeOfDay || 'morning'}\nScene:\n${String(prose).slice(0, 1200)}`,
    },
  ];
  const res = await runSpecialistAgent('atmosphere_director', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && res.data && (res.data.sensoryAnchor || res.data.lightingMood)) {
    setAtmosphereAnchor({
      ambientTrack: String(res.data.ambientTrack || '').slice(0, 20),
      sensoryAnchor: String(res.data.sensoryAnchor || '').slice(0, 120),
      lightingMood: String(res.data.lightingMood || '').slice(0, 80),
    });
  }
  return res;
}
