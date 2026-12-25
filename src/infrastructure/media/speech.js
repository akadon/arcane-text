import { TTS_VOLUME, TTS_RATE } from './render-settings.js';

// Sound "presets" — each key is a descriptive string that a generative
// audio model or sound-library lookup could consume.
export const AMBIENT_SOUNDS = {
  forest: 'gentle wind through pine needles, distant birdsong, rustling leaves',
  tavern: 'murmuring voices, clinking tankards, crackling fireplace, lute playing softly',
  dungeon: 'dripping water echoing on stone, faint rattling chains, low subterranean groan',
  castle: 'stone hall reverb, heavy doors opening, distant footsteps, banners flapping',
  battlefield: 'clashing steel, war cries, thundering hooves, catapult impacts',
  cave: 'dripping stalactites, bat wings fluttering, underground stream, deep echoes',
  coast: 'crashing waves, crying seagulls, wind whipping across sand, creaking ship rigging',
  market: 'haggling merchants, animal calls, cart wheels on cobblestone, ringing bells',
  temple: 'chanting monks, gong resonance, incense crackle, hushed prayer echoes',
  desert: 'howling wind across dunes, sand hissing, distant caravan bells, vulture cries',
  swamp: 'bubbling mud, frog croaks, insect drone, splashing in murky water',
  arctic: 'howling blizzard, ice cracking, crunching snow underfoot, eerie silence',
  city: 'distant crowd murmur, carriage wheels, street vendors, clock tower bells',
};

// --- TTS (Text-to-Speech) ------------------------------------------------

/**
 * Returns true when the Web Speech API is available in the current runtime.
 */
export function isTtsSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined'
  );
}

/**
 * Return every voice reported by the browser.
 * On some browsers (notably Chrome) voices load asynchronously — calling
 * this too early may return an empty array.  Consumers can re-call after
 * the `voiceschanged` event on `window.speechSynthesis`.
 */
export function getVoices() {
  if (!isTtsSupported()) return [];
  return window.speechSynthesis.getVoices();
}

/**
 * Speak `text` aloud using the Web Speech API.
 *
 * @param {string}  text       The narration text to speak.
 * @param {number}  voiceIndex Index into the array returned by getVoices().
 *                             Defaults to 0 (system default voice).
 */
let speechSession = 0;
export function speakNarration(text, voiceOrOptions = 0) {
  const options = voiceOrOptions && typeof voiceOrOptions === 'object'
    ? voiceOrOptions
    : { voiceIndex: voiceOrOptions };
  if (!isTtsSupported()) {
    options.onEnd?.();
    return false;
  }

  stopSpeaking();
  const session = speechSession;
  const voices = getVoices();
  const voice = voices[options.voiceIndex] || voices.find(v => /^en/i.test(v.lang) && /natural|neural/i.test(v.name)) || voices.find(v => /^en/i.test(v.lang));
  const parts = text.match(/[\s\S]{1,176}(?:[.!?][”"]?\s+|$)|[\s\S]{1,176}(?:\s|$)|[\s\S]{1,176}/g) || [];
  function next() {
    if (session !== speechSession) return;
    const line = parts.shift();
    if (!line) { options.onEnd?.(); return; }
    const utterance = new SpeechSynthesisUtterance(line);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-US';
    utterance.volume = TTS_VOLUME;
    utterance.rate = TTS_RATE * (options.rate || 1);
    utterance.onend = next;
    utterance.onerror = () => { if (session === speechSession) options.onEnd?.(); };
    window.speechSynthesis.speak(utterance);
  }
  next();
  return true;
}

/**
 * Immediately cancel any in-progress or queued speech.
 */
export function stopSpeaking() {
  speechSession++;
  if (!isTtsSupported()) return;
  window.speechSynthesis.cancel();
}
