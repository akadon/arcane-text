import { DEFAULT_NOVA_CHECKPOINT, DEFAULT_SDXL_VAE, DEFAULT_UPSCALE_MODEL, IDE_GGUF, IDE_TEXT_ENCODER, IDE_VAE } from './presets.js';
import { selectConsistencyAdapter, buildDmd2FastSampler, buildDifferentialEditWorkflow, buildQwenEditWorkflow } from './consistency.js';
import { buildSmartNegativePrompt } from '../prompts/prompt-tuner.js';

export function buildConsistencyMetadata(prompt = '', options = {}) {
  const adapter = selectConsistencyAdapter(prompt);
  const fastSampler = options.fastDistilled ? buildDmd2FastSampler({ seed: options.seed }) : null;
  const editPlan = options.maskImageRef
    ? buildDifferentialEditWorkflow({ baseImageRef: options.sourceImageFilename, maskImageRef: options.maskImageRef, positivePrompt: prompt, characterDescription: prompt })
    : options.editInstruction
      ? buildQwenEditWorkflow({ baseImageRef: options.sourceImageFilename, editInstruction: options.editInstruction })
      : null;
  return { adapter, fastSampler, editPlan };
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
  const fastDmd2 = options.fastDistilled ? buildDmd2FastSampler({ seed }) : null;
  const steps = fastDmd2 ? fastDmd2.steps : Math.max(12, Math.min(48, Math.round(Number(options.steps) || 26)));
  const cfg = fastDmd2 ? fastDmd2.cfg : Math.max(2.5, Math.min(8.5, Number(options.cfg) || 4.8));
  const samplerName = fastDmd2 ? fastDmd2.samplerName : (options.sampler || 'euler_ancestral');
  const scheduler = fastDmd2 ? fastDmd2.scheduler : (options.scheduler || 'karras');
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
  const negPrompt = buildSmartNegativePrompt(
    extraNeg ? `${baseNegPrompt}, ${extraNeg}` : baseNegPrompt,
    {
      feralMode: /\b(feral|quadruped)\b/i.test(String(prompt || '')),
      hasDuo: Boolean(options.duoSubjects),
      anatomyMismatch: Boolean(options.anatomyMismatch),
      correctiveNegTags: options.correctiveNegTags || '',
      worldMap: Boolean(options.worldMap),
    },
  );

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

  // Zero-bleed two-subject regional conditioning using normalized ConditioningSetAreaPercentage (Hi-Res safe)
  if (options.duoSubjects?.left && options.duoSubjects?.right) {
    const areaStrength = Math.max(0.35, Math.min(1.0, Number(options.duoSubjects.strength) || 0.88));

    workflow[14] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.left) } };
    workflow[15] = {
      class_type: 'ConditioningSetAreaPercentage',
      inputs: { conditioning: ['14', 0], width: 0.5, height: 1.0, x: 0.0, y: 0.0, strength: areaStrength },
    };
    workflow[16] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.right) } };
    workflow[17] = {
      class_type: 'ConditioningSetAreaPercentage',
      inputs: { conditioning: ['16', 0], width: 0.5, height: 1.0, x: 0.5, y: 0.0, strength: areaStrength },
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
        class_type: 'ConditioningSetAreaPercentage',
        inputs: { conditioning: ['20', 0], width: 0.5, height: 1.0, x: 0.0, y: 0.0, strength: 0.78 },
      };
      workflow[22] = { class_type: 'CLIPTextEncode', inputs: { clip: clipRef, text: String(options.duoSubjects.rightNeg) } };
      workflow[23] = {
        class_type: 'ConditioningSetAreaPercentage',
        inputs: { conditioning: ['22', 0], width: 0.5, height: 1.0, x: 0.5, y: 0.0, strength: 0.78 },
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
      // Pixel-space neural ESRGAN upscale (when available) + Lanczos down/resize to exact 64px-aligned SDXL dimensions
      const hiW = alignTo64(width * hiresScale);
      const hiH = alignTo64(height * hiresScale);
      const upscaleModel = options.upscaleModel === undefined
        ? DEFAULT_UPSCALE_MODEL
        : (options.upscaleModel && options.upscaleModel !== 'none' ? options.upscaleModel : null);
      workflow[28] = {
        class_type: 'VAEDecode',
        inputs: { samples: ['8', 0], vae: vaeRef },
      };
      let scaleSource = ['28', 0];
      if (upscaleModel) {
        workflow[34] = {
          class_type: 'UpscaleModelLoader',
          inputs: { model_name: upscaleModel },
        };
        workflow[35] = {
          class_type: 'ImageUpscaleWithModel',
          inputs: { upscale_model: ['34', 0], image: ['28', 0] },
        };
        scaleSource = ['35', 0];
      }
      workflow[29] = {
        class_type: 'ImageScale',
        inputs: { image: scaleSource, upscale_method: 'lanczos', width: hiW, height: hiH, crop: 'disabled' },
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
