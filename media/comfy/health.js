import { COMFY_BASE, DEFAULT_NOVA_CHECKPOINT, DEFAULT_SDXL_VAE, DEFAULT_UPSCALE_MODEL } from './presets.js';

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

let cachedReachable = null;
let cachedReachableAt = 0;

export async function isComfyReachable({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedReachable !== null && now - cachedReachableAt < 6000) {
    return cachedReachable;
  }
  try {
    const res = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(3000) });
    cachedReachable = Boolean(res.ok);
    cachedReachableAt = Date.now();
    return cachedReachable;
  } catch {
    cachedReachable = false;
    cachedReachableAt = Date.now();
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
  if (!(await isComfyReachable())) return out;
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

let cachedCapabilities = null;
let cachedCapabilitiesAt = 0;

export async function detectComfyCapabilities({ force = false } = {}) {
  if (!force && cachedCapabilities && Date.now() - cachedCapabilitiesAt < 60000) {
    return cachedCapabilities;
  }
  const out = {
    reachable: false,
    tier1: { pag: false, cfgZeroStar: false, upscaler: false },
    tier2: { ipAdapter: false, controlNet: false, faceDetailer: false },
  };
  const probe = async (nodeClass) => {
    try {
      const res = await fetch(`${COMFY_BASE}/object_info/${encodeURIComponent(nodeClass)}`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return { reachable: false, present: false };
      const data = await res.json().catch(() => null);
      return { reachable: true, present: Boolean(data && data[nodeClass]) };
    } catch {
      return { reachable: false, present: false };
    }
  };
  const [pag, cfgZero, up, ipA, ipU, cn, fd] = await Promise.all([
    probe('PerturbedAttentionGuidance'),
    probe('CFGZeroStar'),
    probe('UpscaleModelLoader'),
    probe('IPAdapterApply'),
    probe('IPAdapterUnifiedLoader'),
    probe('ControlNetApplyAdvanced'),
    probe('FaceDetailer'),
  ]);
  out.reachable = [pag, cfgZero, up, ipA, ipU, cn, fd].some(r => r.reachable);
  out.tier1.pag = pag.present;
  out.tier1.cfgZeroStar = cfgZero.present;
  out.tier1.upscaler = up.present;
  out.tier2.ipAdapter = ipA.present || ipU.present;
  out.tier2.controlNet = cn.present;
  out.tier2.faceDetailer = fd.present;
  if (out.reachable) {
    cachedCapabilities = out;
    cachedCapabilitiesAt = Date.now();
  }
  return out;
}

export { sleep };
