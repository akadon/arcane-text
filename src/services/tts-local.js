// Optional zero-VRAM local CPU TTS connector (Kokoro-FastAPI or Piper HTTP server on 127.0.0.1)
// with seamless fallback to the browser Web Speech API in media.js.

import { speakNarration, stopSpeaking } from './media';

const KEY_ENABLED = 'at_local_tts_enabled';
const KEY_URL = 'at_local_tts_url';
const KEY_VOICE = 'at_local_tts_voice';

let activeAudio = null;
let activeObjectUrl = null;
let activeController = null;

export function getLocalTtsSettings() {
  try {
    return {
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
    if (typeof next.enabled === 'boolean') localStorage.setItem(KEY_ENABLED, next.enabled ? '1' : '0');
    if (typeof next.url === 'string' && next.url.trim()) localStorage.setItem(KEY_URL, next.url.trim());
    if (typeof next.voice === 'string' && next.voice.trim()) localStorage.setItem(KEY_VOICE, next.voice.trim());
  } catch { /* ignore */ }
}

export function stopAllTts() {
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
  stopSpeaking();
}

export async function speakWithLocalOrBrowserTts(text = '', { onEnd } = {}) {
  stopAllTts();
  const clean = String(text || '')
    .replace(/\[STATE_UPDATE\][\s\S]*/i, '')
    .replace(/<<<ARCANE_STATE_DELTA>>>[\s\S]*/i, '')
    .replace(/[*_`>#]/g, '')
    .trim();
  if (!clean) { onEnd?.(); return false; }

  const settings = getLocalTtsSettings();
  if (settings.enabled && typeof fetch === 'function' && typeof Audio === 'function') {
    const controller = new AbortController();
    activeController = controller;
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(settings.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'kokoro',
          input: clean.slice(0, 1200),
          voice: settings.voice,
          response_format: 'mp3',
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        activeObjectUrl = url;
        const audio = new Audio(url);
        activeAudio = audio;
        audio.onended = () => {
          stopAllTts();
          onEnd?.();
        };
        audio.onerror = () => {
          stopAllTts();
          onEnd?.();
        };
        await audio.play();
        return true;
      }
    } catch {
      clearTimeout(timeoutId);
      if (controller.signal.aborted) return false;
      // Graceful fallback to browser speech synthesis below
    } finally {
      if (activeController === controller) activeController = null;
    }
  }

  return speakNarration(clean, { onEnd });
}
