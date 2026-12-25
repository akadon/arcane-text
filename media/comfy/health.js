import { COMFY_BASE, DEFAULT_NOVA_CHECKPOINT, DEFAULT_SDXL_VAE, DEFAULT_UPSCALE_MODEL } from './presets.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function isComfyReachable() {
  try {
    const res = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function interruptComfy() {
  try {
    await fetch(`${COMFY_BASE}/interrupt`, {
      method: 'POST',
      signal: AbortSignal.timeout(4000),
    });
    return true;
  } catch {
    return false;
  }
}

export async function listComfyModels() {
  const out = { checkpoints: [DEFAULT_NOVA_CHECKPOINT], loras: [], vaes: [DEFAULT_SDXL_VAE], upscalers: [DEFAULT_UPSCALE_MODEL] };
  try {
    const [ckptRes, loraRes, vaeRes, upscaleRes] = await Promise.all([
      fetch(`${COMFY_BASE}/object_info/CheckpointLoaderSimple`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(`${COMFY_BASE}/object_info/LoraLoader`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(`${COMFY_BASE}/object_info/VAELoader`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(`${COMFY_BASE}/object_info/UpscaleModelLoader`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
    ]);
    if (ckptRes?.ok) {
      const data = await ckptRes.json().catch(() => null);
      const list = data?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
      if (Array.isArray(list) && list.length > 0) out.checkpoints = list;
    }
    if (loraRes?.ok) {
      const data = await loraRes.json().catch(() => null);
      const list = data?.LoraLoader?.input?.required?.lora_name?.[0];
      if (Array.isArray(list)) out.loras = list;
    }
    if (vaeRes?.ok) {
      const data = await vaeRes.json().catch(() => null);
      const list = data?.VAELoader?.input?.required?.vae_name?.[0];
      if (Array.isArray(list) && list.length > 0) out.vaes = list;
    }
    if (upscaleRes?.ok) {
      const data = await upscaleRes.json().catch(() => null);
      const list = data?.UpscaleModelLoader?.input?.required?.model_name?.[1]?.options
        || data?.UpscaleModelLoader?.input?.required?.model_name?.[0];
      if (Array.isArray(list) && list.length > 0) out.upscalers = list;
    }
  } catch { /* ignore when ComfyUI offline */ }
  return out;
}

export async function detectComfyCapabilities() {
  const out = {
    reachable: false,
    tier1: { pag: false, cfgZeroStar: false, upscaler: false },
    tier2: { ipAdapter: false, controlNet: false, faceDetailer: false },
  };
  try {
    const res = await fetch(`${COMFY_BASE}/object_info`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return out;
    const info = await res.json().catch(() => null);
    if (!info || typeof info !== 'object') return out;
    out.reachable = true;
    out.tier1.pag = Boolean(info.PerturbedAttentionGuidance);
    out.tier1.cfgZeroStar = Boolean(info.CFGZeroStar);
    out.tier1.upscaler = Boolean(info.UpscaleModelLoader);
    out.tier2.ipAdapter = Boolean(info.IPAdapterApply || info.IPAdapterUnifiedLoader);
    out.tier2.controlNet = Boolean(info.ControlNetApplyAdvanced);
    out.tier2.faceDetailer = Boolean(info.FaceDetailer);
  } catch { /* offline */ }
  return out;
}

export { sleep };
