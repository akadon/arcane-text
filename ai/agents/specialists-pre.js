import { classifyPlayerSpeechAct } from '../../engine/turn/delta-policies.js';
import { isCalmAction } from '../../engine/core/director.js';
import { summarizeOffersForPrompt } from '../../engine/world/society/offers.js';
import { getNpcVisibleFacts } from '../../engine/world/society/witness.js';
import { describeWitnessIdentityGap } from '../../engine/world/society/witness-identity.js';
import { detectBeatLoop, buildWitnessBoundaries } from '../../engine/extraction/legacy-narration/beats.js';
import { isNpcVisible } from '../../engine/memory/chronicle-memory.js';
import { runSpecialistAgent } from './client.js';
import { formatVisibleFact } from './shared.js';

function getLastNarrationSnippet(history, maxLen = 520) {
  const arr = history || [];
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    if (arr[i]?.type === 'narration' && arr[i].text) {
      return String(arr[i].text).slice(-maxLen);
    }
  }
  return '';
}

function getRelevantNpcs(state, command, maxCount = 4) {
  const cmdLower = String(command || '').toLowerCase();
  const lastProseLower = getLastNarrationSnippet(state.history, 700).toLowerCase();
  const candidates = [];
  const seen = new Set();
  const add = (name, source) => {
    const clean = String(name || '').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key) || !isNpcVisible(state, clean)) return;
    seen.add(key);
    candidates.push({ name: clean, source });
  };
  for (const c of (state.companions || [])) add(c?.name, 'companion');
  for (const n of (state.codex?.npcs || [])) {
    if (!n?.name) continue;
    const nl = n.name.toLowerCase();
    if (cmdLower.includes(nl) || lastProseLower.includes(nl)) add(n.name, 'present');
  }
  for (const [name, mem] of Object.entries(state.npcMemory || {})) {
    if (mem?.location === state.currentLocation) add(name, 'local');
  }
  return candidates.slice(0, maxCount);
}

export function formatIntentBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [];
  if (data.speechAct) parts.push(`act:${data.speechAct}`);
  if (data.emotionalTone) parts.push(`tone:${data.emotionalTone}`);
  if (data.pureInfoQuestion) parts.push('info-only (do not advance time)');
  if (data.resolvedIntent) parts.push(String(data.resolvedIntent).slice(0, 140));
  if (data.brief) parts.push(String(data.brief).slice(0, 160));
  return parts.length ? `[INTENT DETECTOR] ${parts.join(' · ')}`.slice(0, 360) : '';
}

export function formatNpcBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const lines = [];
  for (const npc of (Array.isArray(data.presentNpcs) ? data.presentNpcs.slice(0, 4) : [])) {
    if (!npc?.name) continue;
    const bits = [npc.mood, npc.agenda].filter(Boolean).join('; ');
    const knows = npc.knows ? `knows: ${String(npc.knows).slice(0, 80)}` : '';
    const blind = npc.doesNotKnow ? `unaware: ${String(npc.doesNotKnow).slice(0, 70)}` : '';
    lines.push(`- ${npc.name}${bits ? ` (${bits})` : ''}${knows ? ` | ${knows}` : ''}${blind ? ` | ${blind}` : ''}`);
  }
  if (data.brief) lines.push(String(data.brief).slice(0, 160));
  if (!lines.length) return '';
  return `[NPC MINDS & WITNESS BRIEF]\n${lines.join('\n')}`.slice(0, 560);
}

export function formatPacingBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [];
  if (data.paceMode) parts.push(`mode:${data.paceMode}`);
  if (Array.isArray(data.avoidMotifs) && data.avoidMotifs.length) {
    parts.push(`avoid: ${data.avoidMotifs.slice(0, 4).join(', ')}`);
  }
  if (data.concreteShift) parts.push(String(data.concreteShift).slice(0, 120));
  if (data.brief) parts.push(String(data.brief).slice(0, 140));
  return parts.length ? `[PACING DIRECTOR] ${parts.join(' · ')}`.slice(0, 320) : '';
}

export async function runIntentAgent(state, command, opts = {}) {
  const act = classifyPlayerSpeechAct(command);
  const calm = isCalmAction(command);
  const lastProse = getLastNarrationSnippet(state.history, 520);
  const offersText = summarizeOffersForPrompt(state.worldOffers);

  const fallback = () => ({
    speechAct: act.isQuestion ? 'inquiry' : act.isNegated ? 'refusal' : act.acceptsWork ? 'acceptance' : act.smallTalk ? 'calm_beat' : 'action',
    resolvedIntent: String(command || '').slice(0, 120),
    targetNpc: '',
    targetOffer: '',
    pureInfoQuestion: Boolean(act.isQuestion && !act.hasTransferIntent && !act.acceptsWork),
    shouldAdvanceTime: !act.isQuestion && !calm,
    emotionalTone: calm ? 'calm' : 'neutral',
    explicitRename: '',
    clarificationNeeded: false,
    clarificationQuestion: '',
    brief: act.isNegated ? 'Respect the refusal; do not force acceptance or quests.' : '',
  });

  const messages = [
    {
      role: 'system',
      content: 'You are an RPG Intent Detector. Classify the player input strictly as JSON: {"speechAct":"inquiry|refusal|acceptance|negotiation|calm_beat|travel|hazard|action","resolvedIntent":"short summary","targetNpc":"","targetOffer":"","pureInfoQuestion":false,"shouldAdvanceTime":true,"emotionalTone":"calm|curious|cautious|warm|tense|neutral","explicitRename":"","clarificationNeeded":false,"clarificationQuestion":"","brief":"one crisp instruction for the GM"}. Never invent quests or threats.',
    },
    {
      role: 'user',
      content: `Hero: ${state.character?.name || 'Wanderer'} (${state.character?.form || state.character?.race || 'Human'})\nLocation: ${state.currentLocation || 'Aurelia Crossing'}\nOpen offers: ${offersText || 'none'}\nLast scene: ${lastProse || '(start)'}\nPlayer input: ${command}`,
    },
  ];

  return runSpecialistAgent('intent', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export async function runNpcDirectorAgent(state, command, opts = {}) {
  const npcs = getRelevantNpcs(state, command, 4);
  if (npcs.length === 0) {
    return {
      ok: false,
      source: 'skipped',
      agentId: 'npc_minds',
      data: { presentNpcs: [], brief: '' },
    };
  }

  const fallback = () => ({
    presentNpcs: npcs.map(({ name }) => {
      const mem = state.npcMemory?.[name] || {};
      const facts = getNpcVisibleFacts(state.npcMemory, name).map(formatVisibleFact).filter(Boolean);
      return {
        name,
        mood: mem.relationship > 2 ? 'friendly' : mem.relationship < -2 ? 'wary' : 'neutral',
        agenda: mem.agenda || '',
        knows: facts.slice(-2).join('; '),
        doesNotKnow: 'private thoughts or offscreen events',
      };
    }),
    brief: buildWitnessBoundaries(state, command) || '',
  });

  const npcBlock = npcs.map(({ name, source }) => {
    const mem = state.npcMemory?.[name] || {};
    const facts = getNpcVisibleFacts(state.npcMemory, name).map(formatVisibleFact).filter(Boolean).slice(-3).join('; ');
    const idGap = describeWitnessIdentityGap(name, mem, state.character);
    return `- ${name} [${source}] rel:${mem.relationship || 0}${mem.agenda ? ` agenda:${mem.agenda}` : ''}${facts ? ` witnessed:${facts}` : ''}${idGap ? ` | ${idGap}` : ''}`;
  }).join('\n');

  const messages = [
    {
      role: 'system',
      content: 'You are an NPC Mind & Witness Director for a grounded fantasy RPG. NPCs are independent ordinary people, never omniscient or randomly hostile. Return ONLY JSON: {"presentNpcs":[{"name":"","mood":"","agenda":"","knows":"","doesNotKnow":""}],"emotionalContinuity":"","brief":"one short continuity note"}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'}\nNPCs:\n${npcBlock}\nLast scene: ${getLastNarrationSnippet(state.history, 420)}\nPlayer action: ${command}`,
    },
  ];

  return runSpecialistAgent('npc_minds', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export async function runWorldPacingAgent(state, command, opts = {}) {
  const calm = isCalmAction(command);
  const loopNote = detectBeatLoop(state.history);
  const topClock = (state.worldClocks || []).find(c => c.progress < c.max) || null;

  const fallback = () => ({
    paceMode: calm ? 'calm' : loopNote ? 'resolve' : 'steady',
    avoidMotifs: [],
    concreteShift: loopNote ? 'Finish the current beat with a concrete answer or change.' : '',
    clockHint: topClock ? `${topClock.name} (${topClock.progress}/${topClock.max})` : '',
    brief: calm ? 'Keep this quiet beat unhurried with no ambush or crisis.' : '',
  });

  const recentBeats = (state.history || [])
    .filter(e => e?.type === 'narration' && e.text)
    .slice(-3)
    .map((e, idx) => `${idx + 1}. ${String(e.text).slice(0, 140)}`)
    .join('\n');

  const messages = [
    {
      role: 'system',
      content: 'You are a Story Pacing Director for a slow, player-led D&D text adventure. Never force ambushes or unsolicited crises. Return ONLY JSON: {"paceMode":"calm|steady|escalate|resolve","avoidMotifs":["short motif"],"concreteShift":"one subtle concrete progression","clockHint":"","brief":"one concise pacing instruction"}.',
    },
    {
      role: 'user',
      content: `Combat style: ${state.combatStyle || 'story'} | Calm input: ${calm}\nClock: ${topClock ? `${topClock.name} ${topClock.progress}/${topClock.max}` : 'none'}\nLoop warning: ${loopNote || 'none'}\nRecent beats:\n${recentBeats || '(opening)'}\nPlayer action: ${command}`,
    },
  ];

  return runSpecialistAgent('world_pacing', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}
