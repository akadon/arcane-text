const COMFY_BASE = '/comfy';
const IDE_GGUF = 'Ideogram-4.6-dev-Q4_K_M.gguf';
const IDE_TEXT_ENCODER = 'qwen3vl_8b_int8_convrot.safetensors';
const IDE_VAE = 'flux2-vae.safetensors';
const GENERATION_TIMEOUT_MS = 360000;
const POLL_INTERVAL_MS = 1200;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function isComfyReachable() {
  try {
    const res = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

function clampDimension(value, fallback) {
  const n = Math.round(Number(value) || fallback);
  return Math.max(256, Math.min(2048, Math.round(n / 16) * 16));
}

export function buildIdeogramWorkflow(prompt, options = {}) {
  const width = clampDimension(options.width, 768);
  const height = clampDimension(options.height, 512);
  const seed = Math.max(0, Math.min(Number(options.seed) || 0, 0xffffffff));
  const steps = Math.max(1, Math.min(30, Number(options.steps) || 15));
  const prefix = `arcane_${seed}_${Date.now().toString(36)}`;

  return {
    1: {
      class_type: 'UnetLoaderGGUF',
      inputs: { unet_name: IDE_GGUF },
    },
    2: {
      class_type: 'CLIPLoader',
      inputs: { clip_name: IDE_TEXT_ENCODER, type: 'ideogram4', device: 'cpu' },
    },
    3: {
      class_type: 'VAELoader',
      inputs: { vae_name: IDE_VAE },
    },
    4: {
      class_type: 'CLIPTextEncode',
      inputs: { clip: ['2', 0], text: prompt },
    },
    5: {
      class_type: 'RandomNoise',
      inputs: { noise_seed: seed },
    },
    6: {
      class_type: 'KSamplerSelect',
      inputs: { sampler_name: 'euler' },
    },
    7: {
      class_type: 'Ideogram4Scheduler',
      inputs: { steps, width, height, mu: 1.25, std: 2.25, alpha: 0.25 },
    },
    8: {
      class_type: 'EmptyFlux2LatentImage',
      inputs: { width, height, batch_size: 1 },
    },
    9: {
      class_type: 'BasicGuider',
      inputs: { model: ['1', 0], conditioning: ['4', 0] },
    },
    10: {
      class_type: 'SamplerCustomAdvanced',
      inputs: {
        noise: ['5', 0],
        guider: ['9', 0],
        sampler: ['6', 0],
        sigmas: ['7', 0],
        latent_image: ['8', 0],
      },
    },
    11: {
      class_type: 'VAEDecode',
      inputs: { samples: ['10', 0], vae: ['3', 0] },
    },
    12: {
      class_type: 'SaveImage',
      inputs: { images: ['11', 0], filename_prefix: prefix },
    },
  };
}

function serviceError(err) {
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return { ok: false, error: 'Ideogram is still rendering. Try again in a moment.', retryAfter: 12 };
  }
  return {
    ok: false,
    error: 'Ideogram is offline. Start the local ComfyUI image server with "npm run comfy".',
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
    await sleep(500);
  } catch {
    return;
  }
}

export async function requestIdeogramImage(prompt, options = {}) {
  if (!String(prompt || '').trim()) return { ok: false, error: 'No image prompt was provided.' };
  const workflow = buildIdeogramWorkflow(prompt, options);
  const clientId = globalThis.crypto?.randomUUID?.() || `arcane_${Date.now()}`;

  let queued;
  try {
    const res = await fetch(`${COMFY_BASE}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: clientId }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      return { ok: false, error: await readError(res), retryAfter: 12 };
    }
    queued = await res.json();
  } catch (err) {
    return serviceError(err);
  }

  if (!queued?.prompt_id) {
    return { ok: false, error: 'ComfyUI rejected the Ideogram workflow.', retryAfter: 12 };
  }
  if (queued.node_errors && Object.keys(queued.node_errors).length > 0) {
    const first = Object.values(queued.node_errors)[0];
    const detail = first?.errors?.[0]?.message || first?.class_type || 'workflow error';
    return { ok: false, error: `Ideogram workflow error: ${detail}`, retryAfter: 15 };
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
      return { ok: false, error: messages[0] || 'Ideogram generation failed.', retryAfter: 15 };
    }
    if (!item.status?.completed) continue;

    const images = Object.values(item.outputs || {}).flatMap((output) => output?.images || []);
    const image = images[images.length - 1];
    if (!image?.filename) {
      await freeComfyModels();
      return { ok: false, error: 'Ideogram produced no image.', retryAfter: 15 };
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
  return { ok: false, error: 'Ideogram timed out while rendering.', retryAfter: 20 };
}
