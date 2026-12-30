/**
 * Local Inference Control, Activation Steering, Workload-Split Speculation,
 * Safe Multi-LoRA Slot Isolation, and Prompt Boundary Token Healing
 * (Volume 2, Frontier 2.1, 2.2, 2.4).
 *
 * Explicit guardrails:
 *   - Control vector scales strictly clamped to [-0.8, +0.8], layers > 10, blocked on MoE.
 *   - Speculative decoding enabled ONLY on strict JSON/council lanes (low temp),
 *     disabled on high-temperature narrative prose (>= 0.75).
 *   - Multi-LoRA requests on llama-server isolate id_slot (0 = narrator, 1 = council)
 *     or disable cache_prompt to avoid ggml-org/llama.cpp Issue #26207 KV contamination.
 *   - Never emits removed --cfg-negative-prompt flags.
 */

export const CONTROL_VECTOR_MIN_SCALE = -0.8;
export const CONTROL_VECTOR_MAX_SCALE = 0.8;
export const CONTROL_VECTOR_MIN_LAYER = 11;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Build llama-server CLI args for RepE / CAA / Persona control vectors.
 * Blocks MoE architectures (repeng incompatibility) and clamps scale to [-0.8, +0.8].
 */
export function buildControlVectorArgs({
  vectors = [],
  architecture = 'dense',
  layerStart = 12,
  layerEnd = 28,
} = {}) {
  if (String(architecture).toLowerCase() === 'moe') {
    return {
      supported: false,
      reason: 'control_vectors_unsupported_on_moe',
      args: [],
    };
  }

  const start = Math.max(CONTROL_VECTOR_MIN_LAYER, Math.floor(Number(layerStart || 12)));
  const end = Math.max(start, Math.floor(Number(layerEnd || start + 12)));
  const args = [];
  const applied = [];

  for (const vec of vectors) {
    if (!vec?.path) continue;
    const scale = Number(clamp(Number(vec.scale || 0), CONTROL_VECTOR_MIN_SCALE, CONTROL_VECTOR_MAX_SCALE).toFixed(3));
    if (scale === 0) continue;
    args.push('--control-vector-scaled', `${vec.path}:${scale}`);
    applied.push({ path: vec.path, scale });
  }

  if (applied.length > 0) {
    args.push('--control-vector-layer-range', String(start), String(end));
  }

  return {
    supported: true,
    layerRange: [start, end],
    applied,
    args,
  };
}

/**
 * Workload-split speculative decoding configuration.
 * Strict JSON/council lanes (temp < 0.75) get draft-model or N-gram prompt lookup;
 * high-temperature narrative prose disables speculation to prevent 3-10% slowdown.
 */
export function buildSpeculativeConfig({
  lane = 'council',
  temperature = 0.2,
  draftModelPath = null,
  draftQuant = 'Q8_0',
  enablePromptLookup = true,
} = {}) {
  const isProse = lane === 'narrator' || lane === 'prose' || Number(temperature) >= 0.75;
  if (isProse) {
    return {
      enabled: false,
      mode: 'disabled_high_temp_prose',
      args: [],
      parallelSlots: 2,
    };
  }

  const args = [];
  let mode = 'prompt_lookup';
  if (draftModelPath) {
    const safeQuant = /^Q4/i.test(String(draftQuant)) ? 'Q8_0' : String(draftQuant);
    mode = 'draft_model';
    args.push('-md', draftModelPath, '-ngld', '99', '--draft-p-min', '0.65');
    if (safeQuant !== draftQuant) {
      args.push('--draft-quant-warning', 'upgraded_to_Q8_0');
    }
  } else if (enablePromptLookup) {
    args.push('--lookup-ngram-min', '3', '--lookup-cache-dynamic');
  }

  // llama.cpp speculative decoding forces --parallel 1
  args.push('--parallel', '1');
  return {
    enabled: true,
    mode,
    args,
    parallelSlots: 1,
  };
}

/**
 * Construct a KV-cache-safe Multi-LoRA request payload for llama-server or vLLM.
 * Prevents llama.cpp Issue #26207 prompt-cache contamination across LoRA switches.
 */
export function buildSafeLoraSlotRequest({
  backend = 'llama-server',
  lane = 'narrator',
  loraId = null,
  loraScale = 1.0,
  preservePrefixCache = true,
} = {}) {
  const payload = {};
  if (loraId !== null && loraId !== undefined) {
    payload.lora = [{ id: loraId, scale: clamp(Number(loraScale), 0, 2) }];
  }

  if (backend === 'llama-server') {
    const slotMap = { narrator: 0, council: 1, extractor: 1, dialogue: 0 };
    const slot = slotMap[lane] ?? 1;
    if (preservePrefixCache) {
      payload.id_slot = slot;
      payload.cache_prompt = true;
    } else {
      payload.cache_prompt = false;
    }
  }

  return payload;
}

/**
 * Token Healing for prompt boundaries: strips trailing whitespace and ensures
 * assistant prefills terminate on clean newline boundaries without dangling
 * opening quotes or colons that push BPE sampling off-distribution.
 */
export function healPromptBoundary(prompt = '', { isAssistantPrefill = false } = {}) {
  let healed = String(prompt || '').replace(/[ \t]+$/g, '');
  if (isAssistantPrefill) {
    healed = healed.replace(/["':\s]+$/, '').trimEnd();
    if (healed.length > 0 && !healed.endsWith('\n')) {
      healed += '\n';
    }
  }
  return healed;
}
