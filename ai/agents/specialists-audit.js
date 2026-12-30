// Post-turn auditors: Vow/Goal Tracker, World Clock Detector, Hostility/Safety Auditor,
// Visual Continuity Auditor, Codex Lore Curator, and Per-NPC Offscreen Agenda Simulator.

import { isCalmAction } from '../../engine/core/director.js';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { isNpcVisible } from '../../engine/memory/chronicle-memory.js';
import { runSpecialistAgent } from './client.js';
import { scrubVisibleSecrets } from './shared.js';
import { setHostilityWatch, setVisualContinuity } from './registry.js';

export function shouldRunVowGoalTracker(state) {
  const openVows = (state?.vows || []).some(v => !v.completed);
  const openGoals = (state?.playerGoals || []).some(g => g.status === 'active');
  return openVows || openGoals;
}

export async function runVowGoalTracker(state, { command = '', prose = '' } = {}, opts = {}) {
  const vows = (state.vows || []).filter(v => !v.completed).slice(0, 5).map(v => `${v.id}:${v.title}(${v.progress}/${v.max || 10})`);
  const goals = (state.playerGoals || []).filter(g => g.status === 'active').slice(0, 5).map(g => `${g.id}:${g.title}`);
  const fallback = () => ({ vowAdvances: [], goalNotes: [] });
  const messages = [
    {
      role: 'system',
      content: 'You are a Vow & Player Goal Tracker. Check if the turn prose achieved concrete progress toward an EXISTING sworn vow or active player goal. Never invent new quests. Clamp boxes to 1..2. Return ONLY JSON: {"vowAdvances":[{"id":"","title":"","boxes":1,"reason":""}],"goalNotes":[{"id":"","note":""}]}.',
    },
    {
      role: 'user',
      content: `Active vows: ${vows.join('; ') || 'none'}\nPlayer goals: ${goals.join('; ') || 'none'}\nAction: ${command}\nProse:\n${String(prose).slice(0, 1300)}`,
    },
  ];
  return runSpecialistAgent('vow_goal_tracker', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export function shouldRunClockTensionDetector(state, turnPayload = {}) {
  const openClocks = (state?.worldClocks || []).filter(c => c.progress < c.max);
  if (!openClocks.length) return false;
  if (turnPayload?.dayChanged || turnPayload?.locationChanged) return true;
  const turn = Number(state?.turn) || 0;
  return turn >= 2 && turn % 3 === 0;
}

export async function runClockTensionDetector(state, { command = '', prose = '' } = {}, opts = {}) {
  const openClocks = (state.worldClocks || []).filter(c => c.progress < c.max).slice(0, 5)
    .map(c => `${c.id}:${c.name}@${c.location}(${c.progress}/${c.max})`);
  const calm = isCalmAction(command);
  const fallback = () => ({ clockDeltas: [], brief: '' });
  const messages = [
    {
      role: 'system',
      content: 'You are a World Clock Auditor. Decide if the turn genuinely advanced (+1) or delayed (-1) an active world clock through concrete events or hero intervention. On calm beats do NOT advance clocks to climax. Clamp delta to -1..1. Return ONLY JSON: {"clockDeltas":[{"id":"","delta":0,"reason":""}],"brief":""}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'} | Calm: ${calm}\nClocks: ${openClocks.join('; ')}\nAction: ${command}\nProse:\n${String(prose).slice(0, 1300)}`,
    },
  ];
  return runSpecialistAgent('clock_tension_detector', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export async function runHostilitySafetyAuditor(state, { command = '', prose = '' } = {}, opts = {}) {
  const calm = isCalmAction(command);
  const fallback = () => ({ hostilityDrift: false, unsolicitedReward: false, severity: 'none', correctionNote: '' });
  const messages = [
    {
      role: 'system',
      content: 'You are a Tone, Hostility & Unsolicited-Event Auditor. Check if NPCs became excessively/unprovokedly hostile, forced an ambush during a calm beat, or handed out unsolicited quests/rewards/transformations. Return ONLY JSON: {"hostilityDrift":false,"unsolicitedReward":false,"severity":"none|mild|high","correctionNote":"short guardrail for next turn if needed"}.',
    },
    {
      role: 'user',
      content: `Combat style: ${state.combatStyle || 'story'} | Calm player action: ${calm}\nAction: ${command}\nProse:\n${String(prose).slice(0, 1500)}`,
    },
  ];
  const res = await runSpecialistAgent('hostility_safety_auditor', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && res.data) {
    const severity = ['none', 'mild', 'high'].includes(res.data.severity) ? res.data.severity : 'none';
    const note = String(res.data.correctionNote || '').trim().slice(0, 180);
    if ((res.data.hostilityDrift || res.data.unsolicitedReward || severity !== 'none') && note) {
      setHostilityWatch({ severity, hostilityDrift: Boolean(res.data.hostilityDrift), note, turn: state.turn || 0 });
    } else {
      setHostilityWatch(null);
    }
  }
  return res;
}

export async function runVisualContinuityAuditor(state, { prose = '', narratorImageTags = '' } = {}, opts = {}) {
  const hero = state.character || {};
  const feral = heroIsFeral(hero);
  const fallback = () => ({ outfitTags: '', persistentDetails: '', anatomyMismatch: false, visualLockNote: '' });
  const messages = [
    {
      role: 'system',
      content: 'You are a Visual Continuity Auditor for Nova Furry XL illustrations. Extract durable visual details from prose (wardrobe, accessories, fur/coat accents, mud/rain, injuries) and check if any feral vs anthro anatomy mismatch appeared. Return ONLY JSON: {"outfitTags":"short comma tags","persistentDetails":"1 concise visual memory note","anatomyMismatch":false,"visualLockNote":""}.',
    },
    {
      role: 'user',
      content: `Hero: ${hero.name || 'Wanderer'} (${hero.race || 'Human'}, form: ${hero.form || 'baseline'}, feral: ${feral})\nPortrait lock: ${hero.portraitIdentity || 'standard'}\nExisting visual notes: ${hero.visualNotes || 'none'}\nCurrent tags: ${narratorImageTags || 'none'}\nProse:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  const res = await runSpecialistAgent('visual_continuity_auditor', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && res.data) {
    const anatomyMismatch = Boolean(res.data.anatomyMismatch);
    const correctiveNegTags = anatomyMismatch
      ? (feral ? 'anthro, humanoid, bipedal, standing upright, clothing, human hands' : 'mismatched species, extra limbs, distorted anatomy')
      : '';
    const clean = {
      outfitTags: String(res.data.outfitTags || '').trim().slice(0, 140),
      persistentDetails: String(res.data.persistentDetails || '').trim().slice(0, 160),
      anatomyMismatch,
      correctiveNegTags,
      visualLockNote: String(res.data.visualLockNote || '').trim().slice(0, 140),
      turn: state.turn || 0,
    };
    if (clean.outfitTags || clean.persistentDetails || clean.visualLockNote || clean.anatomyMismatch) {
      setVisualContinuity(clean);
    }
    res.data = clean;
  }
  return res;
}

export function shouldRunCodexLoreCurator(state, turnPayload = {}) {
  if (turnPayload?.locationChanged) return true;
  const turn = Number(state?.turn) || 0;
  return turn >= 2 && turn % 2 === 0;
}

export async function runCodexLoreCurator(state, { prose = '' } = {}, opts = {}) {
  const existing = (state.codex?.terms || []).slice(-12).map(t => t.name).join(', ');
  const fallback = () => ({ entries: [] });
  const messages = [
    {
      role: 'system',
      content: 'You are a Codex Lore Curator. Extract at most 1 genuinely notable new worldbuilding term, custom, relic, or local institution mentioned in the prose (NOT generic objects or people). Return ONLY JSON: {"entries":[{"name":"","description":"1 concise factual sentence"}]}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'}\nExisting codex terms: ${existing || 'none'}\nProse:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  const res = await runSpecialistAgent('codex_lore_curator', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && Array.isArray(res.data?.entries)) {
    res.data.entries = res.data.entries
      .filter(e => e?.name && e?.description)
      .slice(0, 2)
      .map(e => ({
        name: scrubVisibleSecrets(String(e.name).trim(), state).slice(0, 60),
        description: scrubVisibleSecrets(String(e.description).trim(), state).slice(0, 180),
      }));
  }
  return res;
}

export function shouldRunNpcAgendaSimulator(state, turnPayload = {}) {
  const known = Object.keys(state?.npcMemory || {}).filter(name => isNpcVisible(state, name));
  if (!known.length) return false;
  if (turnPayload?.dayChanged) return true;
  const turn = Number(state?.turn) || 0;
  return turn >= 4 && turn % 4 === 0;
}

/**
 * Per-NPC isolated offscreen simulation fan-out:
 * Sends 1 tiny private micro-chat PER offscreen NPC (up to 2) so each NPC advances their own
 * independent daily agenda without knowing other NPCs' private threads.
 */
export async function runNpcAgendaSimulator(state, { prose = '' } = {}, opts = {}) {
  const proseLower = String(prose || '').toLowerCase();
  const candidates = Object.entries(state?.npcMemory || {})
    .filter(([name]) => name && isNpcVisible(state, name) && !proseLower.includes(name.toLowerCase()))
    .sort((a, b) => (Number(b[1]?.lastMet) || 0) - (Number(a[1]?.lastMet) || 0))
    .slice(0, opts.maxNpcs || 2);
  if (!candidates.length) return [];

  const tasks = candidates.map(([npcName, mem]) => {
    const fallback = () => ({ npc: npcName, nextAgenda: mem.agenda || '', offscreenNote: '' });
    const messages = [
      {
        role: 'system',
        content: `You are simulating offscreen daily life for ${npcName}. Advance ONLY their own grounded routine or personal goal quietly while the hero is away. Never trigger sudden attacks on the hero. Return ONLY JSON: {"npc":"${npcName}","nextAgenda":"short updated personal goal","offscreenNote":"1 short sentence of what they did quietly"}.`,
      },
      {
        role: 'user',
        content: `Location: ${mem.location || 'Aurelia Crossing'} | Day: ${state.day || 1} | Relationship with hero: ${mem.relationship || 0}\nCurrent agenda: ${mem.agenda || 'daily work'}\nKnown facts: ${(mem.knowledgeAbout || []).slice(-3).join('; ') || 'none'}`,
      },
    ];
    return runSpecialistAgent('npc_agenda_simulator', messages, {
      ...opts,
      turn: state.turn || 0,
      phase: 'post',
      entity: npcName,
      fallback,
    }).then(res => res?.data || fallback());
  });

  const settled = await Promise.allSettled(tasks);
  return settled
    .filter(s => s.status === 'fulfilled' && s.value?.npc)
    .map(s => s.value);
}
