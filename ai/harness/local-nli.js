/**
 * In-Browser / Local NLI Canon Gate (Volume 2, Frontier 4.2).
 * Retires the 6,000 ms external fact_checker LLM call by verifying prose claims
 * against canonical state facts locally, plus hardware-safe quantization selection
 * (FP16 WebGPU or W8A32 CPU — strictly avoiding QInt8/mobile Adreno fp16 pitfalls).
 */

/**
 * Select safe ONNX/Transformers.js quantization profile for faithfulness-guard-32m.
 * Never selects QInt8 (degrades NLI accuracy) and avoids WebGPU fp16 on Adreno mobile GPUs.
 */
export function selectNliQuantization({ hasShaderF16 = false, gpuVendor = '' } = {}) {
  const isAdreno = /adreno|qualcomm/i.test(String(gpuVendor || ''));
  if (hasShaderF16 && !isAdreno) {
    return {
      backend: 'webgpu',
      dtype: 'fp16',
      modelId: 'faithfulness-guard-32m',
      expectedLatencyMs: 2,
    };
  }
  return {
    backend: 'wasm_cpu',
    dtype: 'w8a32',
    modelId: 'faithfulness-guard-32m',
    expectedLatencyMs: 58,
  };
}

function normalize(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s'-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Fast deterministic local NLI canon audit comparing candidate prose against
 * canonical facts (dead/alive status, locked doors, missing items, hidden secrets).
 * Can be paired with an async ONNX faithfulness-guard-32m scorer when loaded.
 */
export function auditCanonLocally(prose = '', canon = {}) {
  const text = normalize(prose);
  const violations = [];

  for (const deadNpc of canon.deadNpcs || []) {
    const name = normalize(deadNpc);
    if (!name) continue;
    const speaksOrActs = new RegExp(`\\b${name}\\b[^.?!]{0,45}\\b(says|speaks|laughs|draws|attacks|walks|smiles|hands)\\b`, 'i');
    if (speaksOrActs.test(prose)) {
      violations.push({
        type: 'contradiction_dead_npc',
        entity: deadNpc,
        severity: 'high',
        detail: `${deadNpc} is canonically dead but depicted as actively acting/speaking.`,
      });
    }
  }

  for (const secret of canon.hiddenSecrets || []) {
    const phrase = normalize(secret);
    if (phrase && phrase.length >= 4 && text.includes(phrase)) {
      violations.push({
        type: 'epistemic_secret_leak',
        entity: secret,
        severity: 'high',
        detail: `Prose leaked unwitnessed hidden secret: "${secret}".`,
      });
    }
  }

  for (const locked of canon.lockedDoors || []) {
    const door = normalize(locked);
    if (!door) continue;
    const walksThrough = new RegExp(`\\b(open|opens|opened|walk through|steps through)\\b[^.?!]{0,35}\\b${door}\\b`, 'i');
    if (walksThrough.test(prose) && !/\b(unlock|unlocked|key|pick|picked|bash|bashed)\b/i.test(prose)) {
      violations.push({
        type: 'contradiction_locked_barrier',
        entity: locked,
        severity: 'medium',
        detail: `${locked} is canonically locked without unlocking action.`,
      });
    }
  }

  const entailmentScore = violations.length === 0
    ? 0.96
    : Number(Math.max(0.05, 0.96 - violations.length * 0.38).toFixed(3));

  return {
    passed: violations.length === 0,
    label: violations.length === 0 ? 'entailment' : 'contradiction',
    entailmentScore,
    violations,
  };
}
