import { checkServerStatus, getConfig } from './ai-config';

const COMFY_BASE = '/comfy';
export const DEFAULT_NOVA_CHECKPOINT = 'novaFurryXL_ilV180A.safetensors';
export const DEFAULT_SDXL_VAE = 'sdxl_vae.safetensors';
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
    hiresFix: true,
    hiresMode: 'pixel',
    hiresScale: 1.25,
    hiresDenoise: 0.44,
    desc: 'Pixel-space Lanczos 1.25× Hi-Res Fix + PAG 1.5 for crisp eyes, fur/scales, and zero latent blur.',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra Painterly (~16–20s)',
    sampler: 'dpmpp_2m_sde',
    scheduler: 'karras',
    steps: 32,
    cfg: 5.0,
    pagScale: 1.8,
    hiresFix: true,
    hiresMode: 'pixel',
    hiresScale: 1.35,
    hiresDenoise: 0.46,
    desc: 'DPM++ 2M SDE + 1.35× Pixel Hi-Res detail pass for gallery-grade portraits and key scenes.',
  },
};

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

function alignTo64(value) {
  return Math.max(512, Math.min(2048, Math.round(Number(value) / 64) * 64));
}

export const CANONICAL_RESOLUTIONS = {
  portrait: { width: 832, height: 1216, label: 'Portrait 832×1216' },
  scene: { width: 1152, height: 896, label: 'Landscape 1152×896' },
  square: { width: 1024, height: 1024, label: 'Square 1024×1024' },
  world_map: { width: 1216, height: 832, label: 'Atlas 1216×832' },
};

export function buildNovaFurryNegativePrompt(prompt = '') {
  const lower = String(prompt || '').toLowerCase();
  const baseNeg = [
    'lowres', 'bad anatomy', 'bad hands', 'bad paws', 'missing fingers', 'extra digits', 'fewer digits',
    'extra limbs', 'cropped', 'worst quality', 'low quality', 'very displeasing', '(worst quality, bad quality:1.2)',
    'blurry', 'jpeg artifacts', 'signature', 'watermark', 'username', 'text', 'logo',
    'deformed', 'mutated', 'ugly', 'disfigured', 'long body', 'conjoined', 'bad ai-generated',
    'sketch', 'crayon', 'graphite', 'glitch', 'flat color', 'simple background',
  ];
  const isFeral = /\b(feral|quadruped|standing on all fours|four legs)\b/i.test(lower);
  const isFurry = /\b(furry|anthro|feral|beastfolk|kitsune|wolfkin|felinid|drakkin|stagkin|aven|lupine|fox|wolf|lion|tiger|dragon|siren|dryad|kobold|scalie|avian)\b/i.test(lower);
  const isHybridHuman = /\b(fox[- ]eared|cat[- ]eared|wolf[- ]eared|lynx[- ]eared|wolf[- ]marked|fey[- ]touched|circuit[- ]veined|gill[- ]marked|scale[- ]kissed|kemonomimi|animal ears on human)\b/i.test(lower);
  const isNonFurryHumanoid = /\b(adult human|\belf\b|\bdwarf\b|half[- ]elf|tiefling|\borc\b)\b/i.test(lower) && !isFurry;

  if (isFeral) {
    baseNeg.unshift(
      '(anthro:1.5)', '(bipedal:1.5)', '(humanoid:1.4)', 'standing on two legs', 'upright posture',
      'human', 'person', '1girl', '1boy', 'furry anthro', 'clothes', 'clothing', 'cloak', 'tunic', 'armor', 'boots', 'pants', 'gloves',
    );
  } else if (isFurry && !isHybridHuman) {
    baseNeg.unshift('human', 'humanoid skin face', 'extra ears', 'four ears');
  } else if (isNonFurryHumanoid) {
    baseNeg.unshift('furry', 'animal muzzle', 'snout');
  } else if (!isHybridHuman) {
    baseNeg.unshift('human', 'humanoid skin face');
  }

  if (!/\b(nine[- ]tail|multiple tails|kitsune)\b/i.test(lower)) baseNeg.push('multiple tails');
  if (!/\b(helios|scifi|sci-fi|cyber|neon|synth|chrome|nanite|arcology)\b/i.test(lower)) baseNeg.push('modern', 'futuristic');
  if (!/\b(muzzle strap|leather muzzle|gag|bondage|restraint|harness|bdsm)\b/i.test(lower)) baseNeg.push('leather muzzle', 'muzzle strap', 'gag');
  return baseNeg.join(', ');
}

export function buildNovaFurryWorkflow(prompt, options = {}) {
  const width = clampDimension(options.width, 1024);
  const height = clampDimension(options.height, 1024);
  const seed = Math.max(0, Math.min(Math.floor(Number(options.seed) || 0), 0xffffffff));
  const steps = Math.max(12, Math.min(48, Math.round(Number(options.steps) || 26)));
  const cfg = Math.max(2.5, Math.min(8.5, Number(options.cfg) || 4.8));
  const samplerName = options.sampler || 'euler_ancestral';
  const scheduler = options.scheduler || 'karras';
  const checkpoint = options.checkpoint || DEFAULT_NOVA_CHECKPOINT;
  const vaeName = options.useBakedVae ? null : (options.vae || DEFAULT_SDXL_VAE);
  const useLora = Boolean(options.loraName && options.loraName !== 'none');
  const loraStrength = Math.max(0.05, Math.min(1.5, Number(options.loraStrength) || 0.75));
  const useImg2Img = Boolean(options.sourceImageFilename);
  const denoise = useImg2Img ? Math.max(0.28, Math.min(0.92, Number(options.denoise) || 0.52)) : 1.0;
  const pagScale = options.pagScale === undefined
    ? (options.worldMap ? 0 : 1.5)
    : Math.max(0, Math.min(5.0, Number(options.pagScale) || 0));
  const hiresScale = Math.max(1.1, Math.min(1.6, Number(options.hiresScale) || 1.25));
  const hiresMode = options.hiresMode || 'latent';
  const hiresDenoise = Math.max(0.25, Math.min(0.65, Number(options.hiresDenoise) || (hiresMode === 'pixel' ? 0.44 : 0.42)));
  const prefix = `arcane_nova_${seed}_${Date.now().toString(36)}`;

  const baseNegPrompt = options.negativePrompt || buildNovaFurryNegativePrompt(prompt);
  const extraNeg = String(options.extraNegativePrompt || '').replace(/[()[\]{}:]/g, ' ').replace(/\s+/g, ' ').trim();
  const negPrompt = extraNeg ? `${baseNegPrompt}, ${extraNeg}` : baseNegPrompt;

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

  if (options.predictionType === 'v_prediction') {
    workflow[32] = {
      class_type: 'ModelSamplingDiscrete',
      inputs: { model: modelRef, sampling: 'v_prediction', zsnr: true },
    };
    modelRef = ['32', 0];
  }

  // Built-in PerturbedAttentionGuidance sharpens Illustrious anatomy, paws, eyes & fur strands with zero custom nodes
  if (pagScale > 0) {
    workflow[26] = {
      class_type: 'PerturbedAttentionGuidance',
      inputs: { model: modelRef, scale: pagScale },
    };
    modelRef = ['26', 0];
  }

  if (options.cfgZeroStar) {
    workflow[27] = {
      class_type: 'CFGZeroStar',
      inputs: { model: modelRef },
    };
    modelRef = ['27', 0];
  }

  // Illustrious / Pony-hybrid Nova Furry XL expects Clip Skip 2 (-2) for crisp anatomy and prompt adherence.
  const clipSkip = Math.max(-4, Math.min(-1, Math.round(Number(options.clipSkip ?? -2))));
  workflow[13] = {
    class_type: 'CLIPSetLastLayer',
    inputs: { clip: clipRef, stop_at_clip_layer: clipSkip },
  };
  clipRef = ['13', 0];

  workflow[4] = {
    class_type: 'CLIPTextEncode',
    inputs: { clip: clipRef, text: prompt },
  };
  workflow[5] = {
    class_type: 'CLIPTextEncode',
    inputs: { clip: clipRef, text: negPrompt },
  };

  let positiveRef = ['4', 0];
  let negativeRef = ['5', 0];

  // Zero-bleed two-subject regional conditioning using 100% built-in ComfyUI nodes (ConditioningSetArea + ConditioningCombine)
  if (options.duoSubjects?.left && options.duoSubjects?.right) {
    const halfW = Math.max(64, Math.floor((width / 2) / 8) * 8);
    const rightW = Math.max(64, width - halfW);
    const areaStrength = Math.max(0.35, Math.min(1.0, Number(options.duoSubjects.strength) || 0.88));

    workflow[14] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.left) } };
    workflow[15] = {
      class_type: 'ConditioningSetArea',
      inputs: { conditioning: ['14', 0], width: halfW, height, x: 0, y: 0, strength: areaStrength },
    };
    workflow[16] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.right) } };
    workflow[17] = {
      class_type: 'ConditioningSetArea',
      inputs: { conditioning: ['16', 0], width: rightW, height, x: halfW, y: 0, strength: areaStrength },
    };
    workflow[18] = {
      class_type: 'ConditioningCombine',
      inputs: { conditioning_1: ['15', 0], conditioning_2: ['17', 0] },
    };
    workflow[19] = {
      class_type: 'ConditioningCombine',
      inputs: { conditioning_1: ['4', 0], conditioning_2: ['18', 0] },
    };
    positiveRef = ['19', 0];

    if (options.duoSubjects.leftNeg && options.duoSubjects.rightNeg) {
      workflow[20] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.leftNeg) } };
      workflow[21] = {
        class_type: 'ConditioningSetArea',
        inputs: { conditioning: ['20', 0], width: halfW, height, x: 0, y: 0, strength: 0.78 },
      };
      workflow[22] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.rightNeg) } };
      workflow[23] = {
        class_type: 'ConditioningSetArea',
        inputs: { conditioning: ['22', 0], width: rightW, height, x: halfW, y: 0, strength: 0.78 },
      };
      workflow[24] = {
        class_type: 'ConditioningCombine',
        inputs: { conditioning_1: ['21', 0], conditioning_2: ['23', 0] },
      };
      workflow[25] = {
        class_type: 'ConditioningCombine',
        inputs: { conditioning_1: ['5', 0], conditioning_2: ['24', 0] },
      };
      negativeRef = ['25', 0];
    }
  }

  let latentRef;
  if (useImg2Img) {
    workflow[6] = {
      class_type: 'LoadImage',
      inputs: { image: options.sourceImageFilename },
    };
    // Ensure compressed WebP base portraits restore cleanly to native SDXL portrait dimensions before VAEEncode
    workflow[31] = {
      class_type: 'ImageScale',
      inputs: {
        image: ['6', 0],
        upscale_method: 'lanczos',
        width,
        height,
        crop: 'center',
      },
    };
    workflow[7] = {
      class_type: 'VAEEncode',
      inputs: { pixels: ['31', 0], vae: vaeRef },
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
      positive: positiveRef,
      negative: negativeRef,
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
  let usedPixelHires = false;
  if (options.hiresFix !== false && !useImg2Img) {
    const detailSteps = Math.max(10, Math.min(20, Math.round(steps * 0.5)));
    if (hiresMode === 'pixel') {
      // Pixel-space Lanczos upscale to exact 64px-aligned SDXL dimensions avoids UNet padding blur
      const hiW = alignTo64(width * hiresScale);
      const hiH = alignTo64(height * hiresScale);
      workflow[28] = {
        class_type: 'VAEDecode',
        inputs: { samples: ['8', 0], vae: vaeRef },
      };
      workflow[29] = {
        class_type: 'ImageScale',
        inputs: { image: ['28', 0], upscale_method: 'lanczos', width: hiW, height: hiH, crop: 'disabled' },
      };
      workflow[30] = {
        class_type: 'VAEEncode',
        inputs: { pixels: ['29', 0], vae: vaeRef },
      };
      workflow[12] = {
        class_type: 'KSampler',
        inputs: {
          model: modelRef,
          positive: positiveRef,
          negative: negativeRef,
          latent_image: ['30', 0],
          seed: (seed + 1) >>> 0,
          steps: detailSteps,
          cfg,
          sampler_name: samplerName,
          scheduler,
          denoise: hiresDenoise,
        },
      };
      decodeSource = ['12', 0];
      usedPixelHires = true;
    } else {
      workflow[11] = {
        class_type: 'LatentUpscaleBy',
        inputs: {
          samples: ['8', 0],
          upscale_method: 'bislerp',
          scale_by: hiresScale,
        },
      };
      workflow[12] = {
        class_type: 'KSampler',
        inputs: {
          model: modelRef,
          positive: positiveRef,
          negative: negativeRef,
          latent_image: ['11', 0],
          seed: (seed + 1) >>> 0,
          steps: detailSteps,
          cfg,
          sampler_name: samplerName,
          scheduler,
          denoise: hiresDenoise,
        },
      };
      decodeSource = ['12', 0];
    }
  }

  workflow[9] = {
    class_type: 'VAEDecode',
    inputs: { samples: decodeSource, vae: vaeRef },
  };
  let finalImageRef = ['9', 0];
  // Super-sampled output lock: Lanczos downsample Hi-Res pass back to exact locked canvas dimensions
  // so Fast, Balanced, Ultra, and Img2Img stages always produce identical, razor-sharp pixel dimensions.
  if (usedPixelHires && options.lockOutputResolution !== false) {
    workflow[33] = {
      class_type: 'ImageScale',
      inputs: {
        image: ['9', 0],
        upscale_method: 'lanczos',
        width,
        height,
        crop: 'disabled',
      },
    };
    finalImageRef = ['33', 0];
  }
  workflow[10] = {
    class_type: 'SaveImage',
    inputs: { images: finalImageRef, filename_prefix: prefix },
  };

  return workflow;
}

/**
 * Dedicated 1216x832 SDXL World Map workflow (no characters, no AI text labels)
 * so interactive SVG pins and routes overlay cleanly on top of painted cartography.
 */
export function buildWorldMapWorkflow(prompt, options = {}) {
  const mapPrompt = prompt || 'no humans, empty map, (parchment map:1.4), (fantasy world map:1.3), overhead cartography, aged sepia parchment paper, inked coastlines, winding blue rivers, dense pine forests, snowy mountain range, southern coastal bay, eastern crystal canyon, watercolor terrain illustration, compass rose, tabletop RPG atlas';
  const mapNeg = [
    '(text:1.5)', '(words:1.5)', '(letters:1.5)', '(labels:1.5)', '(handwriting:1.4)', 'numbers', 'signature', 'watermark', 'logo', 'map legend',
    '(character:1.5)', '(person:1.5)', '(human:1.5)', '(body:1.5)', '(lying:1.4)', 'furry', 'anthro', 'animal', 'creature', 'monster', 'portrait', 'silhouette', '1girl', '1boy', 'solo',
    'sky', 'horizon', 'clouds', '3d perspective', 'landscape view', 'scenery', 'castle exterior',
    'ui', 'lowres', 'blurry', 'jpeg artifacts',
  ].join(', ');
  return buildNovaFurryWorkflow(mapPrompt, {
    ...options,
    worldMap: true,
    pagScale: 0,
    width: clampDimension(options.width, 1216),
    height: clampDimension(options.height, 832),
    steps: Math.max(18, Math.min(36, Math.round(Number(options.steps) || 26))),
    cfg: Math.max(4.0, Math.min(7.5, Number(options.cfg) || 5.5)),
    clipSkip: -2,
    hiresFix: false,
    negativePrompt: options.negativePrompt || mapNeg,
  });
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

export async function freeComfyModels() {
  try {
    await fetch(`${COMFY_BASE}/free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: true, free_memory: true }),
      signal: AbortSignal.timeout(30000),
    });
    await sleep(250);
  } catch {
    return;
  }
}

export async function getEngineHealthSnapshot(aiConfig = getConfig()) {
  const status = checkServerStatus(aiConfig);
  const result = {
    provider: aiConfig.provider, model: aiConfig.model, comfyOnline: false, comfyQueue: 0,
  };
  try {
    const qRes = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(2500) });
    if (qRes.ok) {
      const qData = await qRes.json().catch(() => ({}));
      const running = Array.isArray(qData.queue_running) ? qData.queue_running.length : 0;
      const pending = Array.isArray(qData.queue_pending) ? qData.queue_pending.length : 0;
      result.comfyOnline = true;
      result.comfyQueue = running + pending;
    }
  } catch { /* offline */ }
  return { ...result, ...await status };
}

function openComfyProgressSocket(clientId, promptIdRef, onProgress) {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined' || typeof onProgress !== 'function') {
    return null;
  }
  try {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}${COMFY_BASE}/ws?clientId=${encodeURIComponent(clientId)}`);
    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'progress' && msg.data) {
          const { value, max, prompt_id: pid, node } = msg.data;
          if (promptIdRef.current && pid && pid !== promptIdRef.current) return;
          const step = Number(value) || 0;
          const total = Math.max(1, Number(max) || 1);
          const pass = String(node) === '12' ? 'Hi-Res Detail' : 'Base Pass';
          onProgress({ step, max: total, pct: Math.min(100, Math.round((step / total) * 100)), pass, node });
        } else if (msg.type === 'executing' && msg.data?.node) {
          const n = String(msg.data.node);
          if (n === '1') onProgress({ step: 0, max: 1, pct: 5, pass: 'Loading checkpoint…', node: n });
          else if (n === '9' || n === '28') onProgress({ step: 1, max: 1, pct: 95, pass: 'Decoding VAE…', node: n });
        }
      } catch { /* ignore binary preview frames */ }
    };
    return ws;
  } catch {
    return null;
  }
}

export async function requestComfyImage(prompt, options = {}) {
  if (!String(prompt || '').trim()) return { ok: false, error: 'No image prompt was provided.' };
  const useLegacyIdeogram = options.provider === 'ideogram';
  const keepWarm = options.keepWarm !== false && !useLegacyIdeogram && !options.unloadAfter;
  const buildWorkflow = (opts) => (
    opts.worldMap
      ? buildWorldMapWorkflow(prompt, opts)
      : useLegacyIdeogram
        ? buildIdeogramWorkflow(prompt, opts)
        : buildNovaFurryWorkflow(prompt, opts)
  );
  const clientId = globalThis.crypto?.randomUUID?.() || `arcane_${Date.now()}`;
  const promptIdRef = { current: '' };
  const ws = openComfyProgressSocket(clientId, promptIdRef, options.onProgress);

  const cleanupWs = () => {
    try { ws?.close(); } catch { /* ignore */ }
  };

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
  let effectiveOpts = { ...options };
  try {
    submission = await submit(buildWorkflow(effectiveOpts));
    // Auto-fallback to checkpoint-baked VAE if external sdxl_vae.safetensors is absent
    if (submission.queued?.node_errors?.['2'] && !useLegacyIdeogram && !effectiveOpts.useBakedVae) {
      effectiveOpts = { ...effectiveOpts, useBakedVae: true };
      submission = await submit(buildWorkflow(effectiveOpts));
    }
    // Auto-fallback if PerturbedAttentionGuidance / CFGZeroStar / ModelSamplingDiscrete node is absent on older ComfyUI
    if ((submission.queued?.node_errors?.['26'] || submission.queued?.node_errors?.['27'] || submission.queued?.node_errors?.['32']) && !useLegacyIdeogram) {
      effectiveOpts = {
        ...effectiveOpts,
        ...(submission.queued.node_errors['26'] ? { pagScale: 0 } : {}),
        ...(submission.queued.node_errors['27'] ? { cfgZeroStar: false } : {}),
        ...(submission.queued.node_errors['32'] ? { predictionType: 'epsilon' } : {}),
      };
      submission = await submit(buildWorkflow(effectiveOpts));
    }
  } catch (err) {
    cleanupWs();
    return serviceError(err);
  }

  if (submission.httpError) {
    cleanupWs();
    return { ok: false, error: submission.httpError, retryAfter: 12 };
  }
  const queued = submission.queued;
  if (!queued?.prompt_id) {
    cleanupWs();
    return { ok: false, error: 'ComfyUI rejected the image workflow.', retryAfter: 12 };
  }
  if (queued.node_errors && Object.keys(queued.node_errors).length > 0) {
    cleanupWs();
    const first = Object.values(queued.node_errors)[0];
    const detail = first?.errors?.[0]?.message || first?.class_type || 'workflow error';
    return { ok: false, error: `ComfyUI workflow error: ${detail}`, retryAfter: 15 };
  }

  promptIdRef.current = queued.prompt_id;
  const startedAt = Date.now();
  try {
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
          if (!keepWarm) await freeComfyModels();
          return { ok: false, error: `Generated image could not be loaded (HTTP ${res.status}).`, retryAfter: 10 };
        }
        const blob = await res.blob();
        if (!keepWarm) await freeComfyModels();
        return { ok: true, url, localUrl: URL.createObjectURL(blob), blob, elapsedMs: Date.now() - startedAt };
      } catch (err) {
        await freeComfyModels();
        return serviceError(err);
      }
    }

    await freeComfyModels();
    return { ok: false, error: 'ComfyUI timed out while rendering.', retryAfter: 20 };
  } finally {
    cleanupWs();
  }
}

export const requestIdeogramImage = requestComfyImage;
