import { DEFAULT_NOVA_CHECKPOINT, DEFAULT_SDXL_VAE, DEFAULT_UPSCALE_MODEL, COMFY_QUALITY_PRESETS } from '../../services/comfyui';
import { isLocalImageProvider } from './image-settings.js';

export const TTS_VOLUME = 0.9;
export const TTS_RATE = 0.95;

export const DEFAULT_IMAGE_PROVIDER = 'nova_furry_xl';
const COMFY_SETTINGS_KEY = 'at_comfy_settings';

export const IMAGE_PROVIDERS = {
  nova_furry_xl: {
    name: 'Nova Furry XL (Local Uncensored)',
    baseUrl: '/comfy',
    local: true,
  },
  ideogram: {
    name: 'Ideogram 4.6 Dev (Legacy)',
    baseUrl: '/comfy',
    local: true,
  },
};

export function getComfySettings() {
  const defaults = {
    provider: DEFAULT_IMAGE_PROVIDER,
    preset: 'balanced',
    checkpoint: DEFAULT_NOVA_CHECKPOINT,
    vae: DEFAULT_SDXL_VAE,
    useBakedVae: false,
    sampler: 'euler_ancestral',
    scheduler: 'karras',
    steps: 26,
    cfg: 4.8,
    pagScale: 1.5,
    cfgZeroStar: true,
    upscaleModel: DEFAULT_UPSCALE_MODEL,
    loraName: 'none',
    loraStrength: 0.75,
    hiresFix: true,
    hiresMode: 'pixel',
    hiresScale: 1.25,
    hiresDenoise: 0.44,
    resolutionLock: 'by_slot',
    lockOutputResolution: true,
    keepWarm: true,
    matureVisuals: true,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(COMFY_SETTINGS_KEY) || '{}');
    return { ...defaults, ...raw, provider: isLocalImageProvider(raw.provider || DEFAULT_IMAGE_PROVIDER) ? (raw.provider || DEFAULT_IMAGE_PROVIDER) : DEFAULT_IMAGE_PROVIDER };
  } catch {
    return defaults;
  }
}

export function setComfySettings(patch = {}) {
  const next = { ...getComfySettings(), ...patch };
  try { localStorage.setItem(COMFY_SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function applyComfyPreset(presetId = 'balanced') {
  const p = COMFY_QUALITY_PRESETS[presetId] || COMFY_QUALITY_PRESETS.balanced;
  return setComfySettings({
    preset: p.id,
    sampler: p.sampler,
    scheduler: p.scheduler,
    steps: p.steps,
    cfg: p.cfg,
    pagScale: p.pagScale,
    cfgZeroStar: Boolean(p.cfgZeroStar),
    upscaleModel: p.upscaleModel !== undefined ? p.upscaleModel : null,
    hiresFix: p.hiresFix,
    hiresMode: p.hiresMode,
    hiresScale: p.hiresScale,
    hiresDenoise: p.hiresDenoise,
  });
}
