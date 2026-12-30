import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { splitSpeechSegments, selectTtsVoiceForSegment } from '../../media/audio/tts-local.js';
import { isNpcVisible } from '../../engine/memory/chronicle-memory.js';
import { extractDialogueSpans } from '../../engine/extraction/quote-masker.js';
import { runSpecialistAgent } from './client.js';
export { voiceHintToKokoroVoice } from './shared.js';

export function shouldRunRelationshipDetector(state, { command = '', prose = '' } = {}) {
  const combined = `${command} ${prose}`;
  const lower = combined.toLowerCase();
  const hasKnownNpc = (state?.codex?.npcs || []).some(n => n?.name && lower.includes(n.name.toLowerCase()));
  if (hasKnownNpc) return true;
  return /\b[A-Z][a-z]{2,}\s+(?:says|said|asks|asked|replies|smiles|frowns|nods|whispers|mutters|glances|offers)\b/.test(combined);
}

export async function runRelationshipDetector(state, { command = '', prose = '' } = {}, opts = {}) {
  const fallback = () => ({ deltas: [], refusals: [], clearedRefusals: [], voices: [] });
  const visibleNpcs = (state.codex?.npcs || [])
    .filter(n => n?.name && isNpcVisible(state, n.name))
    .slice(-10)
    .map(n => `${n.name}(rel:${state.npcMemory?.[n.name]?.relationship || 0})`)
    .join(', ');

  const activeRefusals = Object.values(state.npcRefusals || {})
    .slice(-6)
    .map(r => `${r.npc}: ${r.topic}${r.requiredLeverage ? ` (needs ${r.requiredLeverage})` : ''}`)
    .join('; ');

  const messages = [
    {
      role: 'system',
      content: 'You are an NPC Relationship & Trust Detector for a grounded RPG. Only report genuine, evidenced shifts from this scene. Clamp delta to -2..2. Return ONLY JSON: {"deltas":[{"npc":"","delta":0,"reason":""}],"refusals":[{"npc":"","topic":"","reason":"","requiredLeverage":""}],"clearedRefusals":[{"npc":"","topic":""}],"voices":[{"npc":"","tone":"","mannerisms":""}]}. Never make NPCs randomly hostile.',
    },
    {
      role: 'user',
      content: `Known NPCs: ${visibleNpcs || 'none'}\nActive refusals: ${activeRefusals || 'none'}\nPlayer action: ${command}\nScene:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  return runSpecialistAgent('relationship_detector', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export async function runBodyIdentityDetector(state, { command = '', prose = '', formChanged = false } = {}, opts = {}) {
  const fallback = () => ({
    storyBody: 'unchanged',
    exposureDetected: false,
    hazardSource: '',
    visualCue: '',
    portraitNeedsRepaint: Boolean(formChanged),
  });
  const hero = state.character || {};
  const messages = [
    {
      role: 'system',
      content: 'You are a Character Body & Form Continuity Detector. Audit whether the scene clearly describes the hero as four-legged feral or upright bipedal, or telegraphs a transformation exposure. Never force a mutation. Return ONLY JSON: {"storyBody":"feral|upright|unchanged","exposureDetected":false,"hazardSource":"","visualCue":"short visible physical detail or empty","portraitNeedsRepaint":false}.',
    },
    {
      role: 'user',
      content: `Hero: ${hero.name || 'Wanderer'} | Race: ${hero.race || 'Human'} | Form: ${hero.form || 'baseline'} | BodyPref: ${hero.bodyPreference || 'auto'} | Currently feral: ${heroIsFeral(hero)}\nAction: ${command}\nScene:\n${String(prose).slice(0, 1400)}`,
    },
  ];
  return runSpecialistAgent('body_identity_detector', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export function shouldRunDialogueVoiceDirector(prose = '') {
  return extractDialogueSpans(prose).some(span => span.length >= 4);
}

export async function runDialogueVoiceDirector(state, { prose = '' } = {}, opts = {}) {
  const fallback = () => {
    const segs = splitSpeechSegments(prose).filter(s => s.isDialogue).slice(0, 8);
    return {
      segments: segs.map(s => ({
        quote: s.text,
        speaker: '',
        emotion: 'neutral',
        voiceHint: selectTtsVoiceForSegment(s.text, state.npcVoices) === 'am_adam' ? 'gruff_male' : 'narrator',
      })),
    };
  };

  const knownVoices = Object.entries(state.npcVoices || {})
    .slice(-8)
    .map(([name, v]) => `${name}: ${v?.tone || 'neutral'}`)
    .join(', ');

  const messages = [
    {
      role: 'system',
      content: 'You are a Dialogue Voice Casting Director for multi-voice TTS. Identify who speaks each quoted line and pick a fitting voiceHint from: narrator, warm_female, crisp_female, playful_female, gruff_male, gentle_male, ethereal. Return ONLY JSON: {"segments":[{"quote":"exact quoted text","speaker":"name","emotion":"calm|curious|stern|warm|tense","voiceHint":"narrator"}]}. Max 8 segments.',
    },
    {
      role: 'user',
      content: `Known NPC tones: ${knownVoices || 'none'}\nScene:\n${String(prose).slice(0, 1500)}`,
    },
  ];
  return runSpecialistAgent('dialogue_voice_director', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}
