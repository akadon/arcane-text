const COMFY_BASE = '/comfy';
export const DEFAULT_NOVA_CHECKPOINT = 'novaFurryXL_ilV180A.safetensors';
export const DEFAULT_SDXL_VAE = 'sdxl_vae.safetensors';
export const DEFAULT_UPSCALE_MODEL = '4x-UltraSharp.safetensors';
export const ANIME_UPSCALE_MODEL = '4x-AnimeSharp.safetensors';
const IDE_GGUF = 'Ideogram-4.6-dev-Q4_K_M.gguf';
const IDE_TEXT_ENCODER = 'qwen3vl_8b_int8_convrot.safetensors';
const IDE_VAE = 'flux2-vae.safetensors';
const GENERATION_TIMEOUT_MS = 360000;
const POLL_INTERVAL_MS = 850;

export const COMFY_SAMPLERS = [
  { id: 'euler_ancestral', label: 'Euler a (Crisp Furry/Anime)' },
  { id: 'dpmpp_2m_sde', label: 'DPM++ 2M SDE (Rich Painterly)' },
  { id: 'dpmpp_2m', label: 'DPM++ 2M (Clean Fast)' },
  { id: 'dpmpp_sde', label: 'DPM++ SDE (Soft Lighting)' },
];

export const COMFY_SCHEDULERS = [
  { id: 'karras', label: 'Karras' },
  { id: 'normal', label: 'Normal' },
  { id: 'sgm_uniform', label: 'SGM Uniform' },
  { id: 'exponential', label: 'Exponential' },
];

export const COMFY_QUALITY_PRESETS = {
  turbo: {
    id: 'turbo',
    label: 'DMD2 Turbo (~2s)',
    sampler: 'lcm',
    scheduler: 'simple',
    steps: 4,
    cfg: 1.0,
    pagScale: 0,
    fastDistilled: true,
    hiresFix: false,
    hiresMode: 'pixel',
    hiresScale: 1.25,
    hiresDenoise: 0.44,
    desc: '4-step DMD2 LCM distillation for near-instant automatic every-turn illustrations.',
  },
  fast: {
    id: 'fast',
    label: 'Fast (~4–6s)',
    sampler: 'euler_ancestral',
    scheduler: 'karras',
    steps: 22,
    cfg: 4.5,
    pagScale: 1.2,
    hiresFix: false,
    hiresMode: 'pixel',
    hiresScale: 1.25,
    hiresDenoise: 0.44,
    desc: 'Single-pass native SDXL resolution with light PAG — ideal for quick scene flips.',
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced 2-Pass (~9–12s)',
    sampler: 'euler_ancestral',
    scheduler: 'karras',
    steps: 26,
    cfg: 4.8,
    pagScale: 1.5,
    cfgZeroStar: true,
    upscaleModel: DEFAULT_UPSCALE_MODEL,
    hiresFix: true,
    hiresMode: 'pixel',
    hiresScale: 1.25,
    hiresDenoise: 0.44,
    desc: '4x-UltraSharp Neural Hi-Res Fix + PAG 1.5 + CFGZeroStar for crisp eyes, fur/scales, and zero latent blur.',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra Painterly (~16–20s)',
    sampler: 'dpmpp_2m_sde',
    scheduler: 'karras',
    steps: 30,
    cfg: 4.8,
    pagScale: 1.6,
    cfgZeroStar: true,
    upscaleModel: DEFAULT_UPSCALE_MODEL,
    hiresFix: true,
    hiresMode: 'pixel',
    hiresScale: 1.35,
    hiresDenoise: 0.42,
    desc: 'DPM++ 2M SDE + 4x-UltraSharp Neural 1.35× SSAA + CFGZeroStar tuned to prevent dark-fur haloing.',
  },
};

export { COMFY_BASE, IDE_GGUF, IDE_TEXT_ENCODER, IDE_VAE, GENERATION_TIMEOUT_MS, POLL_INTERVAL_MS };
