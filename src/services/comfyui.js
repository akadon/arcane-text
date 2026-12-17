import { checkServerStatus, getCachedServerService, getConfig, setCachedServerService } from './ai-config';

const COMFY_BASE = '/comfy';
export const DEFAULT_NOVA_CHECKPOINT = 'novaFurryXL_ilV180A.safetensors';
export const DEFAULT_SDXL_VAE = 'sdxl_vae.safetensors';
const IDE_GGUF = 'Ideogram-4.6-dev-Q4_K_M.gguf';
const IDE_TEXT_ENCODER = 'qwen3vl_8b_int8_convrot.safetensors';
const IDE_VAE = 'flux2-vae.safetensors';
const GENERATION_TIMEOUT_MS = 360000;
const POLL_INTERVAL_MS = 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function isComfyReachable() {
  try {
    const res = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listComfyModels() {
  const out = { checkpoints: [DEFAULT_NOVA_CHECKPOINT], loras: [], vaes: [DEFAULT_SDXL_VAE] };
  try {
    const [ckptRes, loraRes, vaeRes] = await Promise.all([
      fetch(`${COMFY_BASE}/object_info/CheckpointLoaderSimple`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(`${COMFY_BASE}/object_info/LoraLoader`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(`${COMFY_BASE}/object_info/VAELoader`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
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
  } catch { /* ignore when ComfyUI offline */ }
  return out;
}

function clampDimension(value, fallback) {
  const n = Math.round(Number(value) || fallback);
  return Math.max(512, Math.min(2048, Math.round(n / 16) * 16));
}

export function buildNovaFurryNegativePrompt(prompt = '') {
  const lower = String(prompt || '').toLowerCase();
  const baseNeg = [
    'lowres', 'bad anatomy', 'bad hands', 'missing fingers', 'extra digits', 'fewer digits',
    'cropped', 'very displeasing', '(worst quality, bad quality:1.2)', 'sketch', 'jpeg artifacts',
    'signature', 'watermark', 'username', 'text', 'logo', 'deformed', 'mutated', 'ugly',
    'disfigured', 'long body', 'simple background', 'conjoined', 'bad ai-generated',
    'crayon', 'graphite', 'glitch',
  ];
  const isFurry = /\b(furry|anthro|feral|beastfolk|kitsune|wolfkin|felinid|drakkin|stagkin|aven|lupine|fox|wolf|lion|tiger|dragon|siren|dryad|kobold)\b/i.test(lower);
  const isExplicitHuman = /\badult human\b/i.test(lower) && !isFurry;
  if (!isExplicitHuman) baseNeg.unshift('human', 'humanoid skin face');
  if (!/\b(nine[- ]tail|multiple tails|kitsune)\b/i.test(lower)) baseNeg.push('multiple tails');
  if (!/\b(helios|scifi|sci-fi|cyber|neon|synth|chrome|nanite|arcology)\b/i.test(lower)) baseNeg.push('modern', 'futuristic');
  return baseNeg.join(', ');
}

export function buildNovaFurryWorkflow(prompt, options = {}) {
  const width = clampDimension(options.width, 1024);
  const height = clampDimension(options.height, 1024);
  const seed = Math.max(0, Math.min(Math.floor(Number(options.seed) || 0), 0xffffffff));
  const steps = Math.max(12, Math.min(48, Math.round(Number(options.steps) || 28)));
  const cfg = Math.max(2.5, Math.min(8.5, Number(options.cfg) || 4.5));
  const samplerName = options.sampler || 'euler_ancestral';
  const scheduler = options.scheduler || 'karras';
  const checkpoint = options.checkpoint || DEFAULT_NOVA_CHECKPOINT;
  const vaeName = options.useBakedVae ? null : (options.vae || DEFAULT_SDXL_VAE);
  const useLora = Boolean(options.loraName && options.loraName !== 'none');
  const loraStrength = Math.max(0.05, Math.min(1.5, Number(options.loraStrength) || 0.75));
  const useImg2Img = Boolean(options.sourceImageFilename);
  const denoise = useImg2Img ? Math.max(0.28, Math.min(0.92, Number(options.denoise) || 0.52)) : 1.0;
  const prefix = `arcane_nova_${seed}_${Date.now().toString(36)}`;

  const negPrompt = options.negativePrompt || buildNovaFurryNegativePrompt(prompt);

  const workflow = {
    1: {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: checkpoint },
    },
  };

  let modelRef = ['1', 0];
  let clipRef = ['1', 1];
  let vaeRef = ['1', 2];

  if (vaeName) {
    workflow[2] = {
      class_type: 'VAELoader',
      inputs: { vae_name: vaeName },
    };
    vaeRef = ['2', 0];
  }

  if (useLora) {
    workflow[3] = {
      class_type: 'LoraLoader',
      inputs: {
        model: modelRef,
        clip: clipRef,
        lora_name: options.loraName,
        strength_model: loraStrength,
        strength_clip: loraStrength,
      },
    };
    modelRef = ['3', 0];
    clipRef = ['3', 1];
  }

  workflow[4] = {
    class_type: 'CLIPTextEncode',
    inputs: { clip: clipRef, text: prompt },
  };
  workflow[5] = {
    class_type: 'CLIPTextEncode',
    inputs: { clip: clipRef, text: negPrompt },
  };

  let latentRef;
  if (useImg2Img) {
    workflow[6] = {
      class_type: 'LoadImage',
      inputs: { image: options.sourceImageFilename },
    };
    workflow[7] = {
      class_type: 'VAEEncode',
      inputs: { pixels: ['6', 0], vae: vaeRef },
    };
    latentRef = ['7', 0];
  } else {
    workflow[6] = {
      class_type: 'EmptyLatentImage',
      inputs: { width, height, batch_size: 1 },
    };
    latentRef = ['6', 0];
  }

  workflow[8] = {
    class_type: 'KSampler',
    inputs: {
      model: modelRef,
      positive: ['4', 0],
      negative: ['5', 0],
      latent_image: latentRef,
      seed,
      steps,
      cfg,
      sampler_name: samplerName,
      scheduler,
      denoise,
    },
  };

  let decodeSource = ['8', 0];
  if (options.hiresFix !== false && !useImg2Img) {
    workflow[11] = {
      class_type: 'LatentUpscaleBy',
      inputs: {
        samples: ['8', 0],
        upscale_method: 'bislerp',
        scale_by: 1.25,
      },
    };
    workflow[12] = {
      class_type: 'KSampler',
      inputs: {
        model: modelRef,
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['11', 0],
        seed: (seed + 1) >>> 0,
        steps: Math.max(10, Math.min(20, Math.round(steps * 0.5))),
        cfg,
        sampler_name: samplerName,
        scheduler,
        denoise: 0.42,
      },
    };
    decodeSource = ['12', 0];
  }

  workflow[9] = {
    class_type: 'VAEDecode',
    inputs: { samples: decodeSource, vae: vaeRef },
  };
  workflow[10] = {
    class_type: 'SaveImage',
    inputs: { images: ['9', 0], filename_prefix: prefix },
  };

  return workflow;
}

export function buildIdeogramWorkflow(prompt, options = {}) {
  const width = clampDimension(options.width, 768);
  const height = clampDimension(options.height, 512);
  const seed = Math.max(0, Math.min(Number(options.seed) || 0, 0xffffffff));
  const steps = Math.max(1, Math.min(30, Number(options.steps) || 15));
  const prefix = `arcane_${seed}_${Date.now().toString(36)}`;

  return {
    1: { class_type: 'UnetLoaderGGUF', inputs: { unet_name: IDE_GGUF } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: IDE_TEXT_ENCODER, type: 'ideogram4', device: 'cpu' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: IDE_VAE } },
    4: { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: prompt } },
    5: { class_type: 'RandomNoise', inputs: { noise_seed: seed } },
    6: { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } },
    7: { class_type: 'Ideogram4Scheduler', inputs: { steps, width, height, mu: 1.25, std: 2.25, alpha: 0.25 } },
    8: { class_type: 'EmptyFlux2LatentImage', inputs: { width, height, batch_size: 1 } },
    9: { class_type: 'BasicGuider', inputs: { model: ['1', 0], conditioning: ['4', 0] } },
    10: {
      class_type: 'SamplerCustomAdvanced',
      inputs: { noise: ['5', 0], guider: ['9', 0], sampler: ['6', 0], sigmas: ['7', 0], latent_image: ['8', 0] },
    },
    11: { class_type: 'VAEDecode', inputs: { samples: ['10', 0], vae: ['3', 0] } },
    12: { class_type: 'SaveImage', inputs: { images: ['11', 0], filename_prefix: prefix } },
  };
}

export async function uploadComfyImageBlob(blob, filename = 'arcane_base_portrait.webp') {
  if (!blob || typeof FormData === 'undefined') return null;
  try {
    const fd = new FormData();
    fd.append('image', blob, filename);
    fd.append('overwrite', 'true');
    const res = await fetch(`${COMFY_BASE}/upload/image`, {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.name || null;
  } catch {
    return null;
  }
}

function serviceError(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return { ok: false, error: 'ComfyUI is still rendering. Try again in a moment.', retryAfter: 10 };
  }
  return {
    ok: false,
    error: 'Local image generator is offline. Start ComfyUI with "npm run comfy".',
    retryAfter: 20,
  };
}

async function readError(res) {
  const body = await res.json().catch(() => null);
  if (body?.error?.message) return body.error.message;
  if (body?.error) return String(body.error);
  return `ComfyUI returned HTTP ${res.status}.`;
}

async function freeComfyModels() {
  try {
    await fetch(`${COMFY_BASE}/free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: true, free_memory: true }),
      signal: AbortSignal.timeout(120000),
    });
    await sleep(400);
  } catch {
    return;
  }
}

export async function getEngineHealthSnapshot(aiConfig = null) {
  const provider = aiConfig?.provider || 'qwen';
  const result = {
    qwen: null,
    comfy: false,
    llmOnline: false,
    llmLoaded: false,
    llmModel: null,
    llmContext: null,
    kvSlots: null,
    comfyOnline: false,
    comfyQueue: 0,
  };
  if (aiConfig?.skipLlm) {
    result.llmOnline = Boolean(aiConfig.configured);
  } else if (aiConfig?.mode === 'cloud' && !aiConfig?.apiKey && !aiConfig?.configured) {
    result.llmOnline = false;
  } else if (provider !== 'qwen') {
    try {
      const status = await checkServerStatus(aiConfig || {});
      result.llmOnline = Boolean(status.online);
      result.llmLoaded = status.loaded !== false && Boolean(status.online);
      result.llmModel = status.model || status.models?.[0] || aiConfig?.model || null;
      result.llmContext = status.context ?? null;
    } catch { /* offline */ }
  } else {
    try {
      const cfgBaseUrl = aiConfig?.baseUrl || getConfig().baseUrl || '/llm/v1/chat/completions';
      const fallbackOrigin = (typeof window !== 'undefined' && window.location?.href) || 'http://localhost';
      const u = new URL(cfgBaseUrl, fallbackOrigin);
      const marker = u.pathname.indexOf('/v1/');
      const prefix = `${u.origin === 'null' ? '' : u.origin}${marker >= 0 ? u.pathname.slice(0, marker) : u.pathname.replace(/\/+$/, '')}`;
      const res = await fetch(`${prefix}/health`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        const data = await res.json().catch(() => ({ loaded: true }));
        if (data.service) setCachedServerService(data.service);
        const isBasalt = data.service === 'basalt' || getCachedServerService() === 'basalt';
        result.qwen = data;
        result.llmOnline = true;
        result.llmLoaded = data.loaded !== false;
        result.llmModel = data.model || null;
        result.llmContext = data.max_context ?? data.context ?? null;
        if (isBasalt) {
          result.kvSlots = false;
        } else {
          try {
            const slotRes = await fetch(`${prefix}/slots`, { signal: AbortSignal.timeout(1500) });
            result.kvSlots = slotRes.ok;
            if (slotRes.ok && !result.llmContext) {
              const slotsData = await slotRes.json().catch(() => null);
              if (Array.isArray(slotsData) && slotsData[0]?.n_ctx) result.llmContext = slotsData[0].n_ctx;
            }
          } catch {
            result.kvSlots = null;
          }
        }
      }
    } catch { /* offline */ }
  }
  try {
    const qRes = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(2500) });
    if (qRes.ok) {
      const qData = await qRes.json().catch(() => ({}));
      const running = Array.isArray(qData.queue_running) ? qData.queue_running.length : 0;
      const pending = Array.isArray(qData.queue_pending) ? qData.queue_pending.length : 0;
      result.comfy = true;
      result.comfyOnline = true;
      result.comfyQueue = running + pending;
    }
  } catch { /* offline */ }
  return result;
}

export async function requestComfyImage(prompt, options = {}) {
  if (!String(prompt || '').trim()) return { ok: false, error: 'No image prompt was provided.' };
  const useLegacyIdeogram = options.provider === 'ideogram';
  const buildWorkflow = (opts) => (useLegacyIdeogram ? buildIdeogramWorkflow(prompt, opts) : buildNovaFurryWorkflow(prompt, opts));
  const clientId = globalThis.crypto?.randomUUID?.() || `arcane_${Date.now()}`;

  const submit = async (workflow) => {
    const res = await fetch(`${COMFY_BASE}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: clientId }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { httpError: await readError(res) };
    return { queued: await res.json() };
  };

  let submission;
  try {
    submission = await submit(buildWorkflow(options));
    // Auto-fallback to checkpoint-baked VAE if external sdxl_vae.safetensors is absent
    if (submission.queued?.node_errors?.['2'] && !useLegacyIdeogram && !options.useBakedVae) {
      submission = await submit(buildWorkflow({ ...options, useBakedVae: true }));
    }
  } catch (err) {
    return serviceError(err);
  }

  if (submission.httpError) {
    return { ok: false, error: submission.httpError, retryAfter: 12 };
  }
  const queued = submission.queued;
  if (!queued?.prompt_id) {
    return { ok: false, error: 'ComfyUI rejected the image workflow.', retryAfter: 12 };
  }
  if (queued.node_errors && Object.keys(queued.node_errors).length > 0) {
    const first = Object.values(queued.node_errors)[0];
    const detail = first?.errors?.[0]?.message || first?.class_type || 'workflow error';
    return { ok: false, error: `ComfyUI workflow error: ${detail}`, retryAfter: 15 };
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < GENERATION_TIMEOUT_MS) {
    await sleep(POLL_INTERVAL_MS);
    let history;
    try {
      const res = await fetch(`${COMFY_BASE}/history/${queued.prompt_id}`, {
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) continue;
      history = await res.json();
    } catch {
      continue;
    }

    const item = history?.[queued.prompt_id];
    if (!item) continue;
    if (item.status?.status_str === 'error') {
      await freeComfyModels();
      const messages = (item.status?.messages || []).flatMap((entry) => entry?.[1]?.message || []);
      return { ok: false, error: messages[0] || 'Image generation failed.', retryAfter: 15 };
    }
    if (!item.status?.completed) continue;

    const images = Object.values(item.outputs || {}).flatMap((output) => output?.images || []);
    const image = images[images.length - 1];
    if (!image?.filename) {
      await freeComfyModels();
      return { ok: false, error: 'ComfyUI produced no image.', retryAfter: 15 };
    }

    const params = new URLSearchParams({
      filename: image.filename,
      subfolder: image.subfolder || '',
      type: image.type || 'output',
    });
    const url = `${COMFY_BASE}/view?${params.toString()}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) {
        await freeComfyModels();
        return { ok: false, error: `Generated image could not be loaded (HTTP ${res.status}).`, retryAfter: 10 };
      }
      const blob = await res.blob();
      await freeComfyModels();
      return { ok: true, url, localUrl: URL.createObjectURL(blob), blob };
    } catch (err) {
      await freeComfyModels();
      return serviceError(err);
    }
  }

  await freeComfyModels();
  return { ok: false, error: 'ComfyUI timed out while rendering.', retryAfter: 20 };
}

export const requestIdeogramImage = requestComfyImage;
