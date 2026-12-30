/**
 * ComfyUI Visual Consistency, DMD2 4-Step Distillation, Differential Diffusion,
 * and Qwen-Image-Edit Workflow Builders (Volume 2, Frontier 5.1).
 * Routes furry/anthro/feral subjects strictly to CLIP-based IP-Adapter Plus
 * (avoiding InsightFace/FaceID failure on non-human snouts).
 */

const NON_HUMAN_SPECIES_RE = /\b(furry|anthro|feral|kitsune|fox|wolf|dragon|kobold|tabaxi|lizardfolk|canine|feline|avian|snout|muzzle)\b/i;

/**
 * Select the optimal ComfyUI identity-consistency adapter for a character species.
 */
export function selectConsistencyAdapter(characterDescription = '') {
  const isNonHuman = NON_HUMAN_SPECIES_RE.test(String(characterDescription || ''));
  if (isNonHuman) {
    return {
      adapter: 'ip_adapter_plus_clip',
      weight: 0.78,
      useInsightFace: false,
      reason: 'non_human_anatomy_requires_clip_ip_adapter_plus',
    };
  }
  return {
    adapter: 'ip_adapter_faceid_plus_v2',
    weight: 0.72,
    useInsightFace: true,
    reason: 'humanoid_face_consistency',
  };
}

/**
 * Build a DMD2 4-step distilled ComfyUI sampler config (LoRA weight 0.7, LCM sampler).
 */
export function buildDmd2FastSampler({ seed = 42, cfg = 1.0, loraWeight = 0.7 } = {}) {
  return {
    steps: 4,
    cfg,
    samplerName: 'lcm',
    scheduler: 'simple',
    seed,
    dmd2Lora: {
      name: 'dmd2_sdxl_4step_lora_fp16.safetensors',
      strengthModel: loraWeight,
      strengthClip: loraWeight,
    },
  };
}

/**
 * Build a Differential Diffusion soft-mask inpaint workflow descriptor for
 * seamless clothing, scar, or transformation continuity edits.
 */
export function buildDifferentialEditWorkflow({
  baseImageRef,
  maskImageRef,
  positivePrompt,
  negativePrompt = 'blurry, distorted anatomy, watermark',
  denoise = 0.65,
  characterDescription = '',
} = {}) {
  const consistency = selectConsistencyAdapter(characterDescription);
  return {
    mode: 'differential_diffusion',
    baseImageRef,
    maskImageRef,
    positivePrompt,
    negativePrompt,
    denoise,
    consistency,
    sampler: buildDmd2FastSampler(),
  };
}

/**
 * Build a Qwen-Image-Edit instruction-driven workflow descriptor for targeted
 * scene mutations (lighting shifts, injury overlays, weather transitions).
 */
export function buildQwenEditWorkflow({ baseImageRef, editInstruction, preserveIdentity = true } = {}) {
  return {
    mode: 'qwen_image_edit',
    model: 'qwen-image-edit-fp8',
    baseImageRef,
    instruction: String(editInstruction || '').trim(),
    preserveIdentity,
    steps: 8,
    cfg: 2.5,
  };
}
