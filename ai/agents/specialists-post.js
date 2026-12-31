import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { sanitizeGmImageTags } from '../../media/prompts/media.js';
import { scoreSceneVisualDelta } from '../../media/prompts/scene.js';
import { stripProperNamesFromTags } from '../../media/prompts/prompt-tuner.js';
import { buildActionChoices } from '../../engine/world/action-choices.js';
import { filterVisibleSecrets, isNpcVisible } from '../../engine/memory/chronicle-memory.js';
import { runSpecialistAgent } from './client.js';
import { getVisualContinuity } from './registry.js';

function scrubVisibleSecrets(text, state) {
  let out = String(text || '');
  const blocked = filterVisibleSecrets(state);
  if (!Array.isArray(blocked) || !blocked.length) return out;
  for (const secret of blocked) {
    if (!secret || String(secret).length < 3) continue;
    const escaped = String(secret).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), '[hidden]');
  }
  return out;
}

export function shouldRunChronicler(state, { locationChanged = false, dayChanged = false } = {}) {
  const turn = Number(state?.turn) || 0;
  return turn >= 2 && (turn % 4 === 0 || locationChanged || dayChanged);
}

export async function runContinuityAuditor(state, { command = '', prose = '', locationChanged = false } = {}, opts = {}) {
  const fallback = () => ({
    verifiedNpcs: [],
    sceneryRejects: [],
    offers: [],
    witnessFacts: [],
    canonRule: null,
    formAudit: 'ok',
  });

  const existingNpcs = (state.codex?.npcs || []).slice(-12).map(n => n.name).filter(Boolean).join(', ');
  const messages = [
    {
      role: 'system',
      content: 'You are a Continuity & Scenery-Filter Auditor for a D&D text adventure. Distinguish real speaking/acting people from scenery, statues, or props. Return ONLY JSON: {"verifiedNpcs":[{"name":"","description":""}],"sceneryRejects":["mistaken object name"],"offers":[{"id":"","title":"","status":"heard|offered|accepted|declined|paid","npc":""}],"witnessFacts":[{"npc":"","fact":"","agenda":""}],"canonRule":{"key":"","rule":""},"formAudit":"ok|mismatch"}. Never invent gold, XP, or items.',
    },
    {
      role: 'user',
      content: `Hero: ${state.character?.name || 'Wanderer'} | Form: ${state.character?.form || state.character?.race || 'Human'}\nLocation: ${state.currentLocation || 'Aurelia Crossing'} (changed: ${locationChanged})\nKnown NPCs: ${existingNpcs || 'none'}\nPlayer action: ${command}\nNew scene prose:\n${String(prose).slice(0, 2200)}`,
    },
  ];

  return runSpecialistAgent('continuity', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export async function runArtDirector(state, payload = {}, opts = {}) {
  const {
    prose = '',
    locationChanged = false,
    formChanged = false,
    clockClimax = false,
    narratorImageTags = '',
    narratorImageMode = '',
    narratorImageNegTags = '',
    narratorImageChanged = undefined,
  } = payload;

  const isFeral = heroIsFeral(state.character);
  const delta = scoreSceneVisualDelta({
    isOpening: (state.turn || 0) <= 1,
    locationChanged: Boolean(locationChanged),
    formChanged: Boolean(formChanged),
    clockClimax: Boolean(clockClimax),
    combatActive: Boolean(state.combat?.active),
    imageChanged: narratorImageChanged,
  });

  const fallback = () => ({
    shouldIllustrate: delta.shouldPaint,
    visualDeltaScore: delta.score ?? (delta.shouldPaint ? 1 : 0),
    imageMode: isFeral ? 'feral' : (narratorImageMode || 'default'),
    imageTags: narratorImageTags || '',
    imageNegTags: narratorImageNegTags || '',
    expression: '',
    lighting: '',
    reason: delta.reason || 'local_delta',
  });

  const activeCompanion = (state.companions || [])
    .find(c => c?.name && String(prose).toLowerCase().includes(String(c.name).toLowerCase()));

  const visualLock = [state.character?.visualNotes, getVisualContinuity()?.outfitTags, getVisualContinuity()?.visualLockNote].filter(Boolean).join('; ');
  const injuries = (state.lingeringInjuries || []).slice(0, 2).map(i => i.name).join(', ') || 'none';
  const specialMode = [
    state.activeChase?.active ? 'chase' : '',
    state.activeHeist?.active ? 'heist' : '',
    state.activeSiege?.active ? 'siege' : '',
  ].filter(Boolean).join(', ') || 'none';
  const messages = [
    {
      role: 'system',
      content: 'You are a Nova Furry XL (ComfyUI) Cinematography & Art Director. Convert the scene into pure Danbooru booru visual tags (spaces not underscores, NO proper character names, NO full sentences). Keep quadruped feral forms strictly four-legged with zero clothing. Return ONLY JSON: {"shouldIllustrate":true,"visualDeltaScore":0.8,"imageMode":"default|feral|duo|scifi","cameraShot":"wide_establishing|medium_action|close_up|dutch_combat|overhead_tactical","imageTags":"tag1, tag2, ...","imageNegTags":"extra negative tags","expression":"short visual expression tag","lighting":"short lighting palette tag","reason":"short visual reason"}.',
    },
    {
      role: 'user',
      content: `Hero: ${state.character?.race || 'Human'} | Form: ${state.character?.form || 'baseline'} | Feral: ${isFeral} | BodyPref: ${state.character?.bodyPreference || 'auto'}\nIdentity: ${String(state.character?.portraitIdentity || '').slice(0, 220)}\nVisual continuity: ${visualLock || 'standard'} | Injuries: ${injuries}\nCompanion present: ${activeCompanion ? activeCompanion.species || 'companion' : 'none'}\nLocation: ${state.currentLocation || 'Aurelia Crossing'} | Weather: ${state.weather || 'clear'} | Time: ${state.timeOfDay || 'morning'} | Pacing: ${state.intensityDirector?.phase || 'build_up'} | Encounter: ${specialMode}\nLocation changed: ${Boolean(locationChanged)} | Form changed: ${Boolean(formChanged)}\nProse:\n${String(prose).slice(0, 1400)}`,
    },
  ];

  const result = await runSpecialistAgent('art_director', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (result.ok && result.data) {
    const properNames = [
      state.character?.name,
      ...(state.companions || []).map(c => c?.name),
      ...(state.codex?.npcs || []).slice(-8).map(n => n?.name),
    ].filter(Boolean);
    const rawTags = typeof result.data.imageTags === 'string' ? result.data.imageTags : narratorImageTags;
    const scrubbedTags = stripProperNamesFromTags(rawTags || '', properNames);
    result.data = {
      ...result.data,
      shouldIllustrate: typeof result.data.shouldIllustrate === 'boolean' ? result.data.shouldIllustrate : delta.shouldPaint,
      imageMode: isFeral ? 'feral' : (['default', 'feral', 'duo', 'scifi'].includes(result.data.imageMode) ? result.data.imageMode : (narratorImageMode || 'default')),
      cameraShot: ['wide_establishing', 'medium_action', 'close_up', 'dutch_combat', 'overhead_tactical'].includes(result.data.cameraShot) ? result.data.cameraShot : '',
      expression: String(result.data.expression || '').trim().slice(0, 60),
      lighting: String(result.data.lighting || '').trim().slice(0, 70),
      imageTags: sanitizeGmImageTags(scrubbedTags || rawTags || '', { feralMode: isFeral, hasDuo: Boolean(activeCompanion) }).slice(0, 280),
      imageNegTags: String(result.data.imageNegTags || narratorImageNegTags || '').slice(0, 160),
    };
  }
  return result;
}

export async function runChoiceArchitect(state, { prose = '', command = '', baselineChoices = [] } = {}, opts = {}) {
  const fallback = () => ({
    upgrade: false,
    reason: 'keep_baseline',
    choices: baselineChoices,
  });

  const baseText = (baselineChoices || [])
    .slice(0, 3)
    .map((c, i) => `${i + 1}. ${c.label} [${c.check || 'free'}]`)
    .join('\n');

  const messages = [
    {
      role: 'system',
      content: 'You are a Choice Architect for a D&D text adventure. Evaluate the 3 suggested choices against the scene. Return ONLY JSON: {"upgrade":false,"reason":"short reason","choices":[{"label":"short action","command":"first-person player command","check":"free|perception|investigation|persuasion|insight|stealth|athletics|arcana|survival","dc":12}]}. Set upgrade:true ONLY if you clearly fix repetitive, stalling, or non-peaceful choices. Always include one peaceful option.',
    },
    {
      role: 'user',
      content: `Hero: ${state.character?.name || 'Wanderer'} (${state.character?.class || 'Adventurer'}, ${state.character?.form || state.character?.race || 'Human'})\nLocation: ${state.currentLocation || 'Aurelia Crossing'}\nLast action: ${command}\nScene:\n${String(prose).slice(0, 1200)}\nBaseline choices:\n${baseText || '(none)'}`,
    },
  ];

  const result = await runSpecialistAgent('choice_architect', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (result.ok && result.data) {
    if (result.data.upgrade && Array.isArray(result.data.choices) && result.data.choices.length >= 3) {
      const sanitized = buildActionChoices(result.data.choices, state, prose);
      if (sanitized.length >= 3) {
        result.data = { ...result.data, upgrade: true, choices: sanitized.slice(0, 3) };
      } else {
        result.data = { ...result.data, upgrade: false, choices: baselineChoices };
      }
    } else {
      result.data = { ...result.data, upgrade: false, choices: baselineChoices };
    }
  }
  return result;
}

export async function runChroniclerAgent(state, opts = {}) {
  const fallback = () => ({
    recap: state.sessionRecap || '',
    openThreads: [],
    npcSummary: '',
  });

  const recentNarrations = (state.history || [])
    .filter(e => e?.type === 'narration' && e.text)
    .slice(-5)
    .map(e => scrubVisibleSecrets(String(e.text).slice(0, 260), state))
    .join('\n---\n');

  const visibleNpcs = Object.entries(state.npcMemory || {})
    .filter(([name]) => isNpcVisible(state, name))
    .slice(-6)
    .map(([name, m]) => `${name}(rel:${m.relationship || 0})`)
    .join(', ');

  const messages = [
    {
      role: 'system',
      content: 'You are a Background Chronicler for a text RPG. Distill visible facts into a neutral, tone-free data-point summary (no melodrama or literary prose). Return ONLY JSON: {"recap":"[BEGINNING] 1 short sentence preserving the original premise.\\n[EVENTS] - concise chronological factual bullets of key actions/outcomes\\n[IMPORTANT STRINGS] - unresolved threads, established setting rules, key items/debts","openThreads":["short thread"],"npcSummary":"short factual summary"}. Never invent facts or reveal hidden curses.',
    },
    {
      role: 'user',
      content: `Day ${state.day || 1} | Location: ${state.currentLocation || 'Aurelia Crossing'}\nPrevious recap: ${String(state.sessionRecap || '').slice(0, 450)}\nVisible NPCs: ${visibleNpcs || 'none'}\nRecent scenes:\n${recentNarrations}`,
    },
  ];

  const result = await runSpecialistAgent('chronicler', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (result.ok && result.data?.recap) {
    result.data = {
      ...result.data,
      recap: scrubVisibleSecrets(String(result.data.recap).trim().slice(0, 900), state),
    };
  }
  return result;
}
