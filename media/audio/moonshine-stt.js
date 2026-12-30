/**
 * Moonshine v2 Streaming CPU STT Profiles & Silero VAD Speech-Endpoint Gate
 * (Volume 2, Frontier 5.4).
 * Targets sub-900 ms local voice-to-audio turnaround with zero GPU contention.
 */

export const MOONSHINE_PROFILES = Object.freeze({
  tiny: {
    id: 'moonshine-v2-tiny',
    paramsM: 27,
    ramMb: 120,
    expectedLatencyMs: 65,
    language: 'en',
  },
  base: {
    id: 'moonshine-v2-base',
    paramsM: 61,
    ramMb: 245,
    expectedLatencyMs: 115,
    language: 'en',
  },
});

export function selectMoonshineProfile({ lowMemory = false } = {}) {
  return lowMemory ? MOONSHINE_PROFILES.tiny : MOONSHINE_PROFILES.base;
}

/**
 * Create a continuous Silero-VAD-style speech gate tracking active speech,
 * silence tail duration, and barge-in detection for hands-free RPG turns.
 */
export function createVadGate({
  speechThreshold = 0.55,
  rmsFloor = 0.015,
  endpointSilenceMs = 450,
} = {}) {
  return {
    speechThreshold,
    rmsFloor,
    endpointSilenceMs,
    speaking: false,
    silenceMs: 0,
    utteranceMs: 0,
  };
}

/**
 * Feed one audio frame (32 ms default) into the VAD gate.
 */
export function stepVadGate(gate, { speechProb = 0, rms = 0, frameMs = 32 } = {}) {
  const isVoice = speechProb >= gate.speechThreshold && rms >= gate.rmsFloor;
  if (isVoice) {
    return {
      state: {
        ...gate,
        speaking: true,
        silenceMs: 0,
        utteranceMs: gate.utteranceMs + frameMs,
      },
      event: gate.speaking ? 'speech_continue' : 'speech_start',
      endpointReached: false,
    };
  }

  if (gate.speaking) {
    const nextSilence = gate.silenceMs + frameMs;
    if (nextSilence >= gate.endpointSilenceMs) {
      return {
        state: {
          ...gate,
          speaking: false,
          silenceMs: 0,
          utteranceMs: 0,
        },
        event: 'speech_end',
        endpointReached: true,
      };
    }
    return {
      state: { ...gate, silenceMs: nextSilence },
      event: 'speech_pause',
      endpointReached: false,
    };
  }

  return { state: gate, event: 'silence', endpointReached: false };
}

/**
 * Estimate total voice-to-audio turnaround latency (VAD + STT + LLM TTFT + TTS).
 */
export function estimateVoiceTurnaroundMs({
  mode = 'local',
  sttMs = 115,
  llmTtftMs = 420,
  ttsFirstByteMs = 185,
  vadTailMs = 150,
} = {}) {
  const totalMs = Math.round(sttMs + llmTtftMs + ttsFirstByteMs + vadTailMs);
  return {
    mode,
    totalMs,
    withinSubSecondTarget: totalMs < 1000,
  };
}
