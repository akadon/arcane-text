import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { isNpcVisible } from '../../engine/memory/chronicle-memory.js';
import { getNpcVisibleFacts } from '../../engine/world/society/witness.js';
import { describeWitnessIdentityGap } from '../../engine/world/society/witness-identity.js';
import { getWitnessScopedEvents } from '../../engine/world/society/witness-network.js';
import { evaluateEnvironmentAffordances } from '../../engine/rules/survival.js';
import { runSpecialistAgent } from './client.js';
import { formatCausalEvent, formatVisibleFact } from './shared.js';

function getLastNarrationText(history, maxLen = 500) {
  const arr = history || [];
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    if (arr[i]?.type === 'narration' && arr[i].text) {
      return String(arr[i].text).slice(-maxLen);
    }
  }
  return '';
}

export function selectPresentNpcNames(state, command = '', maxNpcs = 3) {
  const cmdLower = String(command || '').toLowerCase();
  const lastLower = getLastNarrationText(state?.history, 700).toLowerCase();
  const picks = [];
  const seen = new Set();
  const tryAdd = (name) => {
    const clean = String(name || '').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key) || !isNpcVisible(state, clean)) return;
    seen.add(key);
    picks.push(clean);
  };
  for (const n of (state?.codex?.npcs || [])) {
    if (n?.name && cmdLower.includes(n.name.toLowerCase())) tryAdd(n.name);
  }
  for (const n of (state?.codex?.npcs || [])) {
    if (n?.name && lastLower.includes(n.name.toLowerCase())) tryAdd(n.name);
  }
  for (const [name, mem] of Object.entries(state?.npcMemory || {})) {
    if (mem?.location === state?.currentLocation) tryAdd(name);
  }
  return picks.slice(0, maxNpcs);
}

/**
 * Fan out ONE isolated private micro-chat PER present NPC.
 * Each NPC sees ONLY their own memory, voice, refusals, and witnessed facts —
 * never another NPC's secrets or hidden curses.
 */
export async function runNpcPersonaAgents(state, command, opts = {}) {
  const names = selectPresentNpcNames(state, command, opts.maxNpcs || 3);
  if (!names.length) return [];

  const tasks = names.map((npcName) => {
    const mem = state.npcMemory?.[npcName] || {};
    const codexEntry = (state.codex?.npcs || []).find(n => String(n?.name || '').toLowerCase() === npcName.toLowerCase()) || {};
    const scopedEvents = getWitnessScopedEvents(state, npcName)
      .slice(-3)
      .map(formatCausalEvent)
      .filter(Boolean);
    const visibleFacts = getNpcVisibleFacts(state.npcMemory, npcName).map(formatVisibleFact).filter(Boolean);
    const ownFacts = [...new Set([...(mem.knowledgeAbout || []), ...visibleFacts, ...scopedEvents])].slice(-6);
    const voice = state.npcVoices?.[npcName] || null;
    const ownRefusals = Object.values(state.npcRefusals || {})
      .filter(r => String(r?.npc || '').toLowerCase() === npcName.toLowerCase())
      .slice(-3)
      .map(r => `${r.topic}${r.reason ? ` (${r.reason})` : ''}`);

    const fallback = () => ({
      npc: npcName,
      internalThought: '',
      immediateReaction: '',
      spokenLineHint: '',
      willingness: mem.relationship > 2 ? 'helpful' : mem.relationship < -2 ? 'guarded' : 'neutral',
      updatedAgenda: mem.agenda || '',
    });

    const identityGap = describeWitnessIdentityGap(npcName, mem, state.character);
    const messages = [
      {
        role: 'system',
        content: `You are ${npcName}, an independent person in a grounded fantasy RPG. Speak/think ONLY from your own witnessed facts. You do NOT know other NPCs' private conversations or hidden curses. Return ONLY JSON: {"npc":"${npcName}","internalThought":"short private thought","immediateReaction":"body language cue","spokenLineHint":"short optional line hint","willingness":"helpful|neutral|guarded|firm","updatedAgenda":"short personal goal"}.`,
      },
      {
        role: 'user',
        content: `Role: ${codexEntry.description || 'local resident'}\nRelationship with ${state.character?.name || 'hero'}: ${mem.relationship || 0}\nVoice: ${voice ? `${voice.tone || ''} ${voice.mannerisms || ''}`.trim() : 'natural'}\nYour agenda: ${mem.agenda || 'go about your day'}\nStanding refusals: ${ownRefusals.join('; ') || 'none'}\nFacts YOU personally witnessed: ${ownFacts.join('; ') || 'none yet'}${identityGap ? `\nWitnessed hero identity: ${identityGap}` : ''}\nPlayer action: ${command}`,
      },
    ];

    return runSpecialistAgent('npc_persona', messages, {
      ...opts,
      turn: state.turn || 0,
      phase: 'pre',
      entity: npcName,
      fallback,
    }).then(res => res?.data || fallback());
  });

  const settled = await Promise.allSettled(tasks);
  return settled
    .filter(s => s.status === 'fulfilled' && s.value?.npc)
    .map(s => s.value);
}

export function formatNpcPersonaBriefs(personas = []) {
  const lines = (Array.isArray(personas) ? personas : [])
    .filter(p => p?.npc && (p.immediateReaction || p.spokenLineHint || p.internalThought))
    .slice(0, 3)
    .map(p => `- ${p.npc} [${p.willingness || 'neutral'}]: ${[p.immediateReaction, p.spokenLineHint && `hint "${p.spokenLineHint}"`].filter(Boolean).join(' · ') || p.internalThought}`);
  if (!lines.length) return '';
  return `[PRIVATE NPC PERSPECTIVES]\n${lines.join('\n')}`.slice(0, 480);
}

export async function runRulesAdjudicator(state, command, opts = {}) {
  const hero = state.character || {};
  const isFeral = heroIsFeral(hero);
  const isSpirit = /disembodied|spirit|ghost|ethereal/i.test(hero.form || '');
  const affordances = evaluateEnvironmentAffordances(state);

  const fallback = () => ({
    rollNeeded: false,
    suggestedSkill: '',
    fairnessNote: affordances.needsLight ? 'Darkness without light source imposes visibility pressure.' : '',
    formLeverage: affordances.formPerks[0] || (isFeral ? 'quadruped scent/agility' : isSpirit ? 'intangible spirit form' : ''),
    proportionateFailure: '',
    brief: affordances.needsLight ? 'Dark environment without a torch.' : '',
  });

  const messages = [
    {
      role: 'system',
      content: 'You are a tabletop RPG Rules & Fairness Adjudicator. Determine if the action needs a roll or is routine/free, note any form/class leverage, and suggest a proportionate non-lethal failure consequence. Return ONLY JSON: {"rollNeeded":false,"suggestedSkill":"","fairnessNote":"","formLeverage":"","proportionateFailure":"","brief":"one short GM fairness note"}.',
    },
    {
      role: 'user',
      content: `Hero: ${hero.name || 'Wanderer'} (${hero.class || 'Adventurer'}, form: ${hero.form || 'baseline'}, feral: ${isFeral}, spirit: ${isSpirit})\nCombat style: ${state.combatStyle || 'story'} | Difficulty: ${state.difficulty || 'Medium'} | NeedsLight: ${affordances.needsLight} | Perks: ${affordances.formPerks.join('; ') || 'none'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('rules_adjudicator', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatAdjudicationBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [
    data.formLeverage ? `leverage:${data.formLeverage}` : '',
    data.proportionateFailure ? `on fail:${data.proportionateFailure}` : '',
    data.brief || '',
  ].filter(Boolean);
  return parts.length ? `[RULES ADJUDICATOR] ${parts.join(' · ')}`.slice(0, 260) : '';
}

export function shouldRunCombatChoreographer(state) {
  return Boolean(state?.combat?.active || state?.sceneType === 'combat');
}

export async function runCombatChoreographer(state, command, opts = {}) {
  const storyMode = state.combatStyle === 'story';
  const foes = (state.combat?.enemies || []).filter(e => !e.defeated && e.hp > 0).map(e => `${e.name}(${e.hp}/${e.maxHp})`).join(', ');

  const fallback = () => ({
    tempo: storyMode ? 'decisive' : 'tactical',
    foeIntent: '',
    environmentExploit: '',
    exitOption: 'withdraw or negotiate',
    brief: storyMode ? 'Resolve in one decisive exchange with a clear exit.' : '',
  });

  const messages = [
    {
      role: 'system',
      content: 'You are a Combat Choreographer. Match combatStyle: story means one decisive cinematic exchange with a peaceful exit; tactical means clear foe intent and terrain leverage. Return ONLY JSON: {"tempo":"decisive|tactical|standoff","foeIntent":"","environmentExploit":"","exitOption":"","brief":"one short note"}.',
    },
    {
      role: 'user',
      content: `Style: ${state.combatStyle || 'story'} | Foes: ${foes || 'unknown'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('combat_choreographer', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatCombatBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [data.tempo ? `tempo:${data.tempo}` : '', data.exitOption ? `exit:${data.exitOption}` : '', data.brief || ''].filter(Boolean);
  return parts.length ? `[COMBAT CHOREOGRAPHER] ${parts.join(' · ')}`.slice(0, 260) : '';
}

export function shouldRunAfterlifeDirector(state) {
  return Boolean(
    state?.deathSaves?.failures >= 3
    || (state?.character?.hp ?? 1) <= 0
    || /disembodied|spirit|ghost|ethereal/i.test(state?.character?.form || ''),
  );
}

export async function runAfterlifeSpiritDirector(state, command, opts = {}) {
  const dead = (state.deathSaves?.failures || 0) >= 3;
  const fallback = () => ({
    perspective: dead ? 'spirit' : 'collapsed',
    canInteractPhysically: false,
    perceptibleTo: 'none directly unless magically attuned',
    atmosphereNote: '',
    brief: dead ? 'Keep hero dead; do not silently revive or replay the death.' : 'Respect unconscious/collapsed limits.',
  });

  const messages = [
    {
      role: 'system',
      content: 'You are an Afterlife & Spirit Continuity Director. Preserve death, disembodied spirit boundaries, and witness viewpoints. Never silently revive the hero. Return ONLY JSON: {"perspective":"spirit|collapsed|witness","canInteractPhysically":false,"perceptibleTo":"","atmosphereNote":"","brief":"one short continuity rule"}.',
    },
    {
      role: 'user',
      content: `Dead: ${dead} | HP: ${state.character?.hp ?? 0}/${state.character?.maxHp ?? 10} | Form: ${state.character?.form || 'baseline'}\nLocation: ${state.currentLocation || 'unknown'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('afterlife_spirit_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatAfterlifeBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [data.perspective ? `view:${data.perspective}` : '', data.brief || ''].filter(Boolean);
  return parts.length ? `[AFTERLIFE & SPIRIT] ${parts.join(' · ')}`.slice(0, 260) : '';
}
