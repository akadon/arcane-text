import { getComfySettings, DEFAULT_IMAGE_PROVIDER, IMAGE_PROVIDERS } from './render-settings.js';

// --- Image Generation ----------------------------------------------------

export const IMAGE_STYLES = [
  { id: 'painterly', label: 'Furry Fantasy Painted', prompt: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest, painterly fantasy RPG illustration, volumetric lighting, rich colors' },
  { id: 'dark', label: 'Dark Fantasy', prompt: 'masterpiece, best quality, very aesthetic, absurdres, newest, dark fantasy concept art, chiaroscuro lighting, gothic atmosphere, dramatic rim light' },
  { id: 'cinematic', label: 'Cinematic', prompt: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest, cinematic lighting, depth of field, rim light, dramatic angle' },
  { id: 'watercolor', label: 'Watercolor Storybook', prompt: 'masterpiece, best quality, very aesthetic, newest, watercolor and ink fantasy illustration, textured paper, warm atmosphere' },
  { id: 'anime', label: 'Anime / Kemono', prompt: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest, kemono, crisp lineart, vibrant shading, expressive eyes' },
  { id: 'comic', label: 'Graphic Fantasy', prompt: 'masterpiece, best quality, very aesthetic, newest, bold ink lines, fantasy graphic novel panel, dramatic shading' },
];

export const IMAGE_ASPECTS = [
  { id: 'landscape', label: 'Landscape (1152×896)', width: 1152, height: 896 },
  { id: 'square', label: 'Square (1024×1024)', width: 1024, height: 1024 },
  { id: 'portrait', label: 'Portrait (832×1216)', width: 832, height: 1216 },
];

const IMAGE_SETTINGS_KEY = 'at_image_settings';
const AUTO_IMAGE_KEY = 'at_auto_illustrate';
export function isLocalImageProvider(provider = getComfySettings().provider || DEFAULT_IMAGE_PROVIDER) {
  return !!IMAGE_PROVIDERS[provider]?.local;
}

// Local jobs are serialized by the image queue.
export function getImageCooldown() { return 0; }

export function getImageSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(IMAGE_SETTINGS_KEY) || '{}');
    const rawCadence = stored.sceneCadence;
    const cadence = stored.cadenceDefaultV !== 2 && (!rawCadence || rawCadence === 'dynamic')
      ? 'every_turn'
      : (['dynamic', 'every_turn', 'milestones', 'manual'].includes(rawCadence) ? rawCadence : 'every_turn');
    return {
      // Automatic every turn by default: fresh story-matched art appears continuously without manual prompts.
      autoIllustrate: localStorage.getItem(AUTO_IMAGE_KEY) !== '0',
      sceneCadence: cadence,
      style: IMAGE_STYLES.some(s => s.id === stored.style) ? stored.style : 'painterly',
      aspect: IMAGE_ASPECTS.some(a => a.id === stored.aspect) ? stored.aspect : 'landscape',
    };
  } catch {
    return { autoIllustrate: true, sceneCadence: 'every_turn', style: 'painterly', aspect: 'landscape' };
  }
}

export function setImageSettings(patch) {
  const next = { ...getImageSettings(), ...patch };
  if (Object.prototype.hasOwnProperty.call(patch, 'autoIllustrate')) {
    localStorage.setItem(AUTO_IMAGE_KEY, patch.autoIllustrate ? '1' : '0');
  }
  localStorage.setItem(IMAGE_SETTINGS_KEY, JSON.stringify({
    style: next.style,
    aspect: next.aspect,
    sceneCadence: next.sceneCadence || 'every_turn',
    cadenceDefaultV: 2,
  }));
  return next;
}
