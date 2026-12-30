/**
 * Paralinguistic Local TTS Backends & Co-Resident VRAM Budget Planner
 * (Volume 2, Frontier 5.2).
 * Respects licensing & archival constraints (notes Chatterbox archival and
 * excludes non-commercial F5-TTS from commercial default routes).
 */

export const TTS_BACKENDS = Object.freeze([
  {
    id: 'kokoro_82m',
    label: 'Kokoro-82M (Apache 2.0)',
    license: 'Apache-2.0',
    commercialSafe: true,
    vramGb: 0.4,
    cpuCapable: true,
    paralinguisticTags: [],
    streamingLatencyMs: 95,
  },
  {
    id: 'orpheus_3b_q4',
    label: 'Orpheus-3B Q4 (Apache 2.0)',
    license: 'Apache-2.0',
    commercialSafe: true,
    vramGb: 2.4,
    cpuCapable: false,
    paralinguisticTags: ['<laugh>', '<chuckle>', '<sigh>', '<gasp>', '<yawn>'],
    streamingLatencyMs: 185,
  },
  {
    id: 'qwen3_tts',
    label: 'Qwen3-TTS (Apache 2.0)',
    license: 'Apache-2.0',
    commercialSafe: true,
    vramGb: 3.1,
    cpuCapable: false,
    paralinguisticTags: ['whisper', 'excited', 'somber'],
    streamingLatencyMs: 210,
  },
  {
    id: 'dia_1_6b',
    label: 'Dia-1.6B Multi-Speaker (Apache 2.0)',
    license: 'Apache-2.0',
    commercialSafe: true,
    vramGb: 3.8,
    cpuCapable: false,
    paralinguisticTags: ['(laughs)', '(sighs)', '(clears throat)', '[S1]', '[S2]'],
    streamingLatencyMs: 290,
  },
  {
    id: 'chatterbox_turbo',
    label: 'Chatterbox Turbo (MIT, Archived Aug 2026)',
    license: 'MIT',
    archived: true,
    commercialSafe: true,
    vramGb: 2.1,
    cpuCapable: false,
    paralinguisticTags: ['[laugh]', '[sigh]', '[cough]'],
    streamingLatencyMs: 160,
  },
]);

/**
 * Select the best local TTS backend given available VRAM headroom and feature flags.
 */
export function selectLocalTtsBackend({
  freeVramGb = 2.0,
  wantParalinguistic = true,
  wantMultiSpeaker = false,
  allowArchived = false,
} = {}) {
  const candidates = TTS_BACKENDS.filter((b) => {
    if (!allowArchived && b.archived) return false;
    if (b.vramGb > freeVramGb && !b.cpuCapable) return false;
    if (wantMultiSpeaker && !b.paralinguisticTags.includes('[S1]')) return false;
    if (wantParalinguistic && b.paralinguisticTags.length === 0) return false;
    return true;
  });

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.streamingLatencyMs - b.streamingLatencyMs);
    return candidates[0];
  }
  return TTS_BACKENDS[0]; // Kokoro-82M fallback
}

/**
 * Plan co-resident VRAM allocation across LLM narrator, KV cache, TTS, and STT
 * for 8 GB, 12 GB, 16 GB, and 24 GB+ consumer GPUs.
 */
export function planVramBudget(vramGb = 24) {
  const total = Math.max(4, Number(vramGb));
  if (total >= 24) {
    return {
      tier: '24gb_plus',
      narratorBudgetGb: 16.5,
      kvCacheGb: 2.5,
      ttsBackend: 'orpheus_3b_q4',
      ttsVramGb: 2.4,
      sttOnCpu: true,
      headroomGb: Number((total - 21.4).toFixed(2)),
    };
  }
  if (total >= 12) {
    return {
      tier: '12_16gb',
      narratorBudgetGb: 8.5,
      kvCacheGb: 1.5,
      ttsBackend: total >= 16 ? 'orpheus_3b_q4' : 'kokoro_82m',
      ttsVramGb: total >= 16 ? 2.4 : 0.4,
      sttOnCpu: true,
      headroomGb: Number((total - (total >= 16 ? 12.4 : 10.4)).toFixed(2)),
    };
  }
  return {
    tier: '8gb',
    narratorBudgetGb: 5.2,
    kvCacheGb: 1.0,
    ttsBackend: 'kokoro_82m',
    ttsVramGb: 0.4,
    sttOnCpu: true,
    headroomGb: Number((total - 6.6).toFixed(2)),
  };
}
