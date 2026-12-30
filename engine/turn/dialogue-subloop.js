// In-Character (IC) Dialogue Sub-Loop:
// Pauses worldClocks & director.js during calm NPC conversation, grounds context strictly in
// getNpcVisibleFacts + 3-Layer NPC Personality + 3-Tier Wants, promotes on Escalation Interrupts,
// and consolidates relationship/fact deltas in one deferred batch on conversation exit.

import { createNpcPersonality, applyDispositionShift } from '../world/society/npc-personality.js';
import { detectDialogueEscalation } from './intent-router.js';

function getVisibleNpcFacts(npcMemory = {}, speaker = '') {
  if (!speaker || !npcMemory) return [];
  const exact = npcMemory[speaker];
  if (exact) return Array.isArray(exact.knowledgeAbout) ? exact.knowledgeAbout : [];
  const lower = speaker.toLowerCase();
  const key = Object.keys(npcMemory).find(k => k.toLowerCase() === lower);
  return key && Array.isArray(npcMemory[key]?.knowledgeAbout) ? npcMemory[key].knowledgeAbout : [];
}

export function stepDialogueSubloop(state = {}, input = '', { npcName = '', random = Math.random } = {}) {
  const speaker = String(npcName || '').trim();
  const escalation = detectDialogueEscalation(input, speaker, state);
  if (escalation) {
    return {
      promoted: true,
      pauseClocks: false,
      escalation,
      command: input,
      npcName: speaker,
    };
  }

  const visibleFacts = speaker ? getVisibleNpcFacts(state.npcMemory || {}, speaker) : [];
  const personality = (speaker && state.npcPersonalities?.[speaker])
    || createNpcPersonality(speaker || 'Bystander', {}, random);

  const groundingBrief = [
    `[IC DIALOGUE SUB-LOOP — CLOCKS PAUSED]`,
    `Speaker: ${personality.name} | Pulse: ${personality.pulse} | Traits: ${(personality.staticTraits || []).join(', ')}`,
    `Dispositions: trust=${personality.dispositions?.trust ?? 0}, respect=${personality.dispositions?.respect ?? 0}, fear=${personality.dispositions?.fear ?? 0}${personality.conflictActive ? ` | CONFLICT ACTIVE (${personality.conflictReason})` : ''}`,
    `Current Want: ${personality.wants?.shortWant || 'keep the conversation brief'}`,
    `Witnessed Facts Only: ${visibleFacts.length ? visibleFacts.join('; ') : 'no special secrets known'}`,
  ].join('\n');

  return {
    promoted: false,
    pauseClocks: true,
    pauseDirector: true,
    npcName: personality.name,
    personality,
    visibleFacts,
    groundingBrief,
  };
}

export function consolidateDialogueSubloop(state = {}, exchangeLog = [], npcName = '') {
  const speaker = String(npcName || '').trim();
  if (!speaker || !Array.isArray(exchangeLog) || !exchangeLog.length) {
    return { npcName: speaker, trustDelta: 0, extractedFacts: [], updatedPersonality: null };
  }
  const combined = exchangeLog.map(e => String(e?.text || '')).join(' ');
  let trustDelta = 0;
  if (/\b(?:thank|appreciate|grateful|helpful|kind|fair)\b/i.test(combined)) trustDelta += 1;
  if (/\b(?:rude|waste of time|annoyed|suspicious|cold)\b/i.test(combined)) trustDelta -= 1;

  const basePersonality = state.npcPersonalities?.[speaker] || createNpcPersonality(speaker);
  const updatedPersonality = applyDispositionShift(basePersonality, { trust: trustDelta });
  const extractedFacts = exchangeLog
    .filter(e => e?.fact && typeof e.fact === 'string')
    .map(e => e.fact.trim())
    .filter(Boolean)
    .slice(0, 4);

  return {
    npcName: speaker,
    trustDelta: updatedPersonality.dispositions.trust - (basePersonality.dispositions?.trust || 0),
    extractedFacts,
    updatedPersonality,
  };
}
