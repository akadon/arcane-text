import { getComfySettings, DEFAULT_IMAGE_PROVIDER } from './render-settings.js';
import { isLocalImageProvider } from './image-settings.js';
import { requestComfyImage } from '../../services/comfyui';

export async function requestImage(prompt, options = {}) {
  const opts = typeof options === 'string' ? { provider: options } : options;
  const cfg = getComfySettings();
  const provider = isLocalImageProvider(opts.provider || cfg.provider) ? (opts.provider || cfg.provider) : DEFAULT_IMAGE_PROVIDER;
  return requestComfyImage(prompt, { ...cfg, ...opts, provider });
}
