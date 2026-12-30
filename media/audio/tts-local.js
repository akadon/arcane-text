// Optional zero-VRAM local CPU TTS connector (Kokoro-FastAPI or Piper HTTP server on 127.0.0.1)
// with seamless fallback to the browser Web Speech API in media.js.

import { speakNarration, stopSpeaking } from '../prompts/media';
import { KOKORO_VOICE_MAP } from '../../ai/agents/shared.js';
import { duckAmbient } from './ambient.js';
import { selectLocalTtsBackend, planVramBudget } from './paralinguistic-tts.js';

export function getRecommendedLocalTtsProfile(vramGb = 12) {
  const budget = planVramBudget(vramGb);
  const backend = selectLocalTtsBackend({ freeVramGb: budget.ttsVramGb + 0.5, wantParalinguistic: vramGb >= 16 });
  return { budget, backend };
}

const KEY_ENABLED = 'at_local_tts_enabled';
const KEY_URL = 'at_local_tts_url';
const KEY_VOICE = 'at_local_tts_voice';

let playback = 0;
let activeAudio = null;
let activeObjectUrl = null;
let activeController = null;

export function splitSpeechSegments(text = '') {
  const parts = String(text || '').split(/([“"][^”"\n]{2,}[”"])/g);
  return parts.filter(Boolean).map(seg => ({
    isDialogue: /^[“"].+[”"]$/.test(seg),
    text: seg.trim(),
  })).filter(s => s.text.length > 0);
}

export function selectTtsVoiceForSegment(text = '', npcVoices = {}, defaultVoice = 'af_bella') {
  if (!/^[“"].+[”"]$/.test(String(text || '').trim())) return defaultVoice;
  const tones = Object.values(npcVoices || {}).map(v => String(v?.tone || '').toLowerCase()).join(' ');
  if (/gruff|stern|deep|raspy/.test(tones)) return 'am_adam';
  if (/warm|gentle|kind|soft/.test(tones)) return 'af_sarah';
  if (/sharp|crisp|noble|cold/.test(tones)) return 'bf_emma';
  if (/playful|quick|sly|bright/.test(tones)) return 'af_sky';
  return defaultVoice;
}

export function getLocalTtsSettings() {
  try {
    return {
      rate: Number(localStorage.getItem('at_read_rate')) || 1,
      enabled: localStorage.getItem(KEY_ENABLED) === '1',
      url: localStorage.getItem(KEY_URL) || 'http://127.0.0.1:8880/v1/audio/speech',
      voice: localStorage.getItem(KEY_VOICE) || 'af_bella',
    };
  } catch {
    return { enabled: false, url: 'http://127.0.0.1:8880/v1/audio/speech', voice: 'af_bella' };
  }
}

export function setLocalTtsSettings(next = {}) {
  try {
    if (next.rate) localStorage.setItem('at_read_rate', String(next.rate));
    if (typeof next.enabled === 'boolean') localStorage.setItem(KEY_ENABLED, next.enabled ? '1' : '0');
    if (typeof next.url === 'string' && next.url.trim()) localStorage.setItem(KEY_URL, next.url.trim());
    if (typeof next.voice === 'string' && next.voice.trim()) localStorage.setItem(KEY_VOICE, next.voice.trim());
  } catch { /* ignore */ }
}

export function stopAllTts() {
  playback++;
  if (activeController) {
    try { activeController.abort(); } catch { /* ignore */ }
    activeController = null;
  }
  if (activeAudio) {
    try { activeAudio.pause(); } catch { /* ignore */ }
    activeAudio = null;
  }
  if (activeObjectUrl) {
    try { URL.revokeObjectURL(activeObjectUrl); } catch { /* ignore */ }
    activeObjectUrl = null;
  }
  duckAmbient(false);
  stopSpeaking();
}

export async function speakWithLocalOrBrowserTts(text = '', { onEnd, speechPlan = null } = {}) {
  stopAllTts();
  const clean = String(text || '')
    .replace(/\[STATE_UPDATE\][\s\S]*/i, '')
    .replace(/<<<ARCANE_STATE_DELTA>>>[\s\S]*/i, '')
    .replace(/[*_`>#]/g, '')
    .trim();
  if (!clean) { onEnd?.(); return false; }
  duckAmbient(true);

  const settings = getLocalTtsSettings();
  const session = playback;
  const rate = settings.rate || 1;
  const current = () => playback === session;
  const finish = () => {
    if (!current()) return;
    stopAllTts();
    onEnd?.();
  };
  const splitLongChunk = (str, voice) => (
    str.length <= 900
      ? [{ text: str, voice }]
      : (str.match(/[\s\S]{1,900}(?:[.!?]\s+|$)|[\s\S]{1,900}(?:\s|$)|[\s\S]{1,900}/g) || [str]).map(t => ({ text: t.trim(), voice })).filter(c => c.text)
  );
  const buildVoicedChunks = () => {
    if (!settings.enabled || !Array.isArray(speechPlan) || !speechPlan.length) {
      return splitLongChunk(clean, settings.voice);
    }
    const rawSegs = splitSpeechSegments(clean);
    let planCursor = 0;
    const out = [];
    for (const seg of rawSegs) {
      if (!seg.isDialogue) {
        out.push(...splitLongChunk(seg.text, settings.voice));
        continue;
      }
      const normSeg = seg.text.replace(/^[“"]|[”"]$/g, '').toLowerCase();
      let matchIdx = -1;
      for (let i = planCursor; i < speechPlan.length; i += 1) {
        const needle = String(speechPlan[i]?.quote || '').replace(/^[“"]|[”"]$/g, '').slice(0, 18).toLowerCase();
        if (needle && normSeg.includes(needle)) { matchIdx = i; break; }
      }
      const match = matchIdx >= 0 ? speechPlan[matchIdx] : null;
      if (matchIdx >= 0) planCursor = matchIdx + 1;
      const voice = (match && KOKORO_VOICE_MAP[match.voiceHint]) || settings.voice;
      out.push(...splitLongChunk(seg.text, voice));
    }
    return out;
  };
  const chunks = buildVoicedChunks();
  async function play(index) {
    if (!current()) return false;
    if (index >= chunks.length) { finish(); return true; }
    const fallback = () => current() && speakNarration(chunks.slice(index).map(c => c.text).join(' '), { rate, onEnd: finish });
    if (!settings.enabled || typeof Audio !== 'function') return fallback();
    const controller = new AbortController();
    activeController = controller;
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(settings.url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'kokoro', input: chunks[index].text, voice: chunks[index].voice || settings.voice, response_format: 'mp3' }),
        signal: controller.signal,
      });
      if (!res.ok) return fallback();
      const blob = await res.blob();
      if (!current()) return false;
      const url = URL.createObjectURL(blob);
      activeObjectUrl = url;
      const audio = new Audio(url);
      activeAudio = audio;
      audio.playbackRate = rate;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        if (!current()) return;
        activeObjectUrl = null;
        play(index + 1);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        if (activeObjectUrl === url) activeObjectUrl = null;
        fallback();
      };
      await audio.play();
      return true;
    } catch { return fallback(); }
    finally {
      clearTimeout(timeout);
      if (activeController === controller) activeController = null;
    }
  }
  return play(0);
}
