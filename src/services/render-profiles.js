import { CANONICAL_RESOLUTIONS, DEFAULT_NOVA_CHECKPOINT } from './comfyui';
import { DEFAULT_UPSCALE_MODEL, ANIME_UPSCALE_MODEL } from '../infrastructure/comfy/presets.js';

export function resolveUpscalerForStyle(styleId = '', configured = undefined) {
  if (configured === null || configured === 'none') return null;
  if (configured && configured !== DEFAULT_UPSCALE_MODEL) return configured;
  if (styleId === 'anime' || styleId === 'comic') return ANIME_UPSCALE_MODEL;
  return configured !== undefined ? configured : DEFAULT_UPSCALE_MODEL;
}

const MODE_PROFILES_KEY = 'at_comfy_mode_profiles';

export const RESOLUTION_LOCKS = {
  by_slot: {
    id: 'by_slot',
    label: 'Fixed per Slot (832×1216 / 1152×896)',
    desc: 'Portraits stay exact 832×1216 (all stages), scenes stay exact 1152×896 (or chosen aspect), maps stay 1216×832.',
  },
  square: {
    id: 'square',
    label: 'Unified Square (1024×1024)',
    desc: 'Locks every portrait and scene (including feral & duo) to exact 1024×1024.',
  },
  landscape: {
    id: 'landscape',
    label: 'Unified Landscape (1152×896)',
    desc: 'Locks every portrait and scene to exact 1152×896.',
  },
};

export function resolveFixedDimensions({ kind = 'scene', resolutionLock = 'by_slot', fallbackWidth = null, fallbackHeight = null } = {}) {
  if (kind === 'world_map') return { width: CANONICAL_RESOLUTIONS.world_map.width, height: CANONICAL_RESOLUTIONS.world_map.height };
  if (resolutionLock === 'square') return { width: CANONICAL_RESOLUTIONS.square.width, height: CANONICAL_RESOLUTIONS.square.height };
  if (resolutionLock === 'landscape') return { width: CANONICAL_RESOLUTIONS.scene.width, height: CANONICAL_RESOLUTIONS.scene.height };
  if (kind === 'portrait') return { width: CANONICAL_RESOLUTIONS.portrait.width, height: CANONICAL_RESOLUTIONS.portrait.height };
  return {
    width: Number(fallbackWidth) || CANONICAL_RESOLUTIONS.scene.width,
    height: Number(fallbackHeight) || CANONICAL_RESOLUTIONS.scene.height,
  };
}

export const PROMPT_FAMILIES = {
  illustrious: {
    id: 'illustrious',
    label: 'Illustrious / Nova',
    qualityPrefix: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, newest',
    clipSkip: -2,
    defaultCfg: 4.8,
    defaultSteps: 26,
    defaultPag: 1.5,
  },
  pony: {
    id: 'pony',
    label: 'Pony V6 XL',
    qualityPrefix: 'score_9, score_8_up, score_7_up, score_6_up, source_furry',
    clipSkip: -2,
    defaultCfg: 6.0,
    defaultSteps: 28,
    defaultPag: 1.2,
  },
  sdxl: {
    id: 'sdxl',
    label: 'Generic SDXL',
    qualityPrefix: 'masterpiece, best quality, highly detailed fantasy RPG illustration',
    clipSkip: -1,
    defaultCfg: 5.5,
    defaultSteps: 26,
    defaultPag: 1.0,
  },
};

export const RENDER_MODES = {
  default: {
    id: 'default',
    label: 'Default (Portraits & Anthro)',
    desc: 'Standing hero portraits, Stage 1–2 img2img shifts, and standard fantasy scenes.',
    useImg2Img: true,
    useDuoMasks: false,
    feralMode: false,
  },
  feral: {
    id: 'feral',
    label: 'Feral Quadruped',
    desc: 'Four-legged beast / Wild Shape forms — uses quadruped txt2img framing without humanoid clothes.',
    useImg2Img: false,
    useDuoMasks: false,
    feralMode: true,
  },
  duo: {
    id: 'duo',
    label: 'Duo Scenes (2 Characters)',
    desc: 'Zero-bleed left/right regional conditioning for hero + companion scenes.',
    useImg2Img: false,
    useDuoMasks: true,
    feralMode: false,
  },
  scifi: {
    id: 'scifi',
    label: 'Sci-Fi (Helios-9 / Magitek)',
    desc: 'Neon arcology, cyber-magitek, and chrome synth scenes.',
    useImg2Img: false,
    useDuoMasks: true,
    feralMode: false,
  },
  world_map: {
    id: 'world_map',
    label: 'World Map Atlas',
    desc: 'Overhead 2D parchment cartography (PAG off, no Hi-Res, no characters/text).',
    useImg2Img: false,
    useDuoMasks: false,
    feralMode: false,
    worldMap: true,
    preferredWidth: 1216,
    preferredHeight: 832,
  },
};

const FULL_FERAL_RE = /^(red fox|silver wolf|dire lynx|crested wyvern|wyvern)$|\bferal\s+(fox|wolf|lynx|dragon|wyvern|cat|deer|hound|stag)\b/i;
const SCIFI_LOC_RE = /\b(helios|arcology|synth|cyber|neon|conduit|orbital|clinic|chrome|nanite)\b/i;

export function isFullFeralForm(formName = '') {
  const f = String(formName || '').replace(/\s+/g, ' ').trim();
  return Boolean(f && FULL_FERAL_RE.test(f));
}

export function detectPromptFamily(checkpointName = '') {
  const name = String(checkpointName || '').toLowerCase();
  if (/pony|pdxl|autismmix|fluffrock/.test(name)) return 'pony';
  if (/nova|illustrious|noob|wai|hassaku|_il|ilxl|ilv\d/.test(name)) return 'illustrious';
  if (!name) return 'illustrious';
  return 'sdxl';
}

export const PREDICTION_TYPES = {
  epsilon: { id: 'epsilon', label: 'Epsilon (ε-pred)' },
  v_prediction: { id: 'v_prediction', label: 'V-Prediction (v-pred)' },
};

export function detectPredictionType(checkpointName = '') {
  const name = String(checkpointName || '').toLowerCase();
  if (/(?:^|[-_.\s])v[-_]?pred|vpred|noob.*v[-_]?1(?:\.0)?(?!.*eps)/i.test(name)) {
    return 'v_prediction';
  }
  return 'epsilon';
}

/**
 * Warn if a selected LoRA filename explicitly targets a different SDXL base family
 * (e.g., Pony LoRA on Illustrious/NoobAI or vice versa).
 */
export function checkLoraCompatibility(loraName = '', checkpointName = '', promptFamilyOverride = '') {
  const lora = String(loraName || '').trim();
  const ckptFamily = (promptFamilyOverride && PROMPT_FAMILIES[promptFamilyOverride])
    ? promptFamilyOverride
    : detectPromptFamily(checkpointName);
  if (!lora || lora === 'none' || lora === 'inherit') {
    return { compatible: true, warning: null, loraFamily: null, checkpointFamily: ckptFamily };
  }
  const lower = lora.toLowerCase();
  let loraFamily = null;
  if (/pony|pdxl/.test(lower)) loraFamily = 'pony';
  else if (/illustrious|noob|nova|_il|ilxl/.test(lower)) loraFamily = 'illustrious';
  else if (/sdxl_base|juggernaut/.test(lower)) loraFamily = 'sdxl';

  if (loraFamily && loraFamily !== ckptFamily) {
    return {
      compatible: false,
      loraFamily,
      checkpointFamily: ckptFamily,
      warning: `LoRA looks like ${PROMPT_FAMILIES[loraFamily]?.label || loraFamily}, but this mode uses ${PROMPT_FAMILIES[ckptFamily]?.label || ckptFamily} — results may degrade.`,
    };
  }
  return { compatible: true, warning: null, loraFamily, checkpointFamily: ckptFamily };
}

/**
 * Swap the leading quality-tag preamble to match the active checkpoint's prompt family
 * (Illustrious vs Pony score_9 vs generic SDXL) without touching subject/scene content.
 */
export function adaptPromptForFamily(prompt = '', familyId = 'illustrious') {
  const raw = String(prompt || '').trim();
  if (!raw) return raw;
  const fam = PROMPT_FAMILIES[familyId] || PROMPT_FAMILIES.illustrious;
  if (fam.id === 'illustrious') return raw;

  const stripped = raw
    .replace(/^(?:(?:masterpiece|best quality|amazing quality|very aesthetic|high resolution|ultra-detailed|absurdres|newest|score_9|score_8_up|score_7_up|score_6_up|source_furry|source_anime),?\s*)+/i, '')
    .trim();
  return stripped ? `${fam.qualityPrefix}, ${stripped}` : fam.qualityPrefix;
}

export function getModeOverrides() {
  try {
    const parsed = JSON.parse(localStorage.getItem(MODE_PROFILES_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function setModeOverride(modeId, patch = {}) {
  if (!RENDER_MODES[modeId]) return getModeOverrides();
  const current = getModeOverrides();
  const prev = current[modeId] || {};
  const merged = { ...prev, ...patch };
  // Drop empty/inherit markers so defaults stay clean
  for (const k of ['checkpoint', 'loraName', 'promptFamily', 'predictionType']) {
    if (!merged[k] || merged[k] === 'inherit') delete merged[k];
  }
  const next = { ...current, [modeId]: merged };
  try { localStorage.setItem(MODE_PROFILES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function resetModeOverrides() {
  try { localStorage.removeItem(MODE_PROFILES_KEY); } catch { /* ignore */ }
  return {};
}

export function resolveRenderMode({ kind = 'scene', form = '', location = '', hasDuo = false } = {}) {
  if (kind === 'world_map') return 'world_map';
  if (isFullFeralForm(form)) return 'feral';
  if (kind === 'scene' && hasDuo) return 'duo';
  if (kind === 'scene' && SCIFI_LOC_RE.test(String(location || ''))) return 'scifi';
  return 'default';
}

/**
 * Resolve a complete profile (checkpoint, LoRA, prompt family, sampler/CFG/steps,
 * PAG, Hi-Res, img2img & duo-mask policy) from intent + global ComfyUI settings + per-mode overrides.
 */
export function resolveRenderProfile(intent = {}, baseSettings = {}, overridesInput = null) {
  const modeId = intent.mode && RENDER_MODES[intent.mode]
    ? intent.mode
    : resolveRenderMode(intent);
  const modeSpec = RENDER_MODES[modeId] || RENDER_MODES.default;
  const allOverrides = overridesInput || getModeOverrides();
  const modeOv = allOverrides[modeId] || {};

  const checkpoint = modeOv.checkpoint || baseSettings.checkpoint || DEFAULT_NOVA_CHECKPOINT;
  const autoFamily = detectPromptFamily(checkpoint);
  const promptFamily = (modeOv.promptFamily && PROMPT_FAMILIES[modeOv.promptFamily])
    ? modeOv.promptFamily
    : autoFamily;
  const autoPred = detectPredictionType(checkpoint);
  const predictionType = (modeOv.predictionType && PREDICTION_TYPES[modeOv.predictionType])
    ? modeOv.predictionType
    : autoPred;
  const famSpec = PROMPT_FAMILIES[promptFamily] || PROMPT_FAMILIES.illustrious;

  const isCustomCheckpoint = Boolean(modeOv.checkpoint && modeOv.checkpoint !== baseSettings.checkpoint);
  const loraName = modeOv.loraName !== undefined ? modeOv.loraName : (baseSettings.loraName || 'none');
  const loraStrength = Number(modeOv.loraStrength ?? baseSettings.loraStrength ?? 0.75);

  // If the user routes to a Pony/SDXL secondary checkpoint without explicit per-mode CFG/steps,
  // adopt that family's native defaults instead of blindly reusing Illustrious CFG.
  const cfg = modeOv.cfg !== undefined
    ? Number(modeOv.cfg)
    : (isCustomCheckpoint && promptFamily !== 'illustrious'
      ? famSpec.defaultCfg
      : Number(baseSettings.cfg ?? famSpec.defaultCfg));
  const steps = modeOv.steps !== undefined
    ? Number(modeOv.steps)
    : (isCustomCheckpoint && promptFamily !== 'illustrious'
      ? famSpec.defaultSteps
      : Number(baseSettings.steps ?? famSpec.defaultSteps));

  const diagnosticBaseline = Boolean(intent.diagnosticBaseline);
  const worldMap = Boolean(modeSpec.worldMap || intent.kind === 'world_map');
  const hiresFix = diagnosticBaseline || worldMap
    ? false
    : (modeOv.hiresFix !== undefined ? Boolean(modeOv.hiresFix) : baseSettings.hiresFix !== false);
  const pagScale = diagnosticBaseline || worldMap
    ? 0
    : (modeOv.pagScale !== undefined
      ? Number(modeOv.pagScale)
      : (isCustomCheckpoint ? famSpec.defaultPag : Number(baseSettings.pagScale ?? famSpec.defaultPag)));
  const cfgZeroStar = diagnosticBaseline || worldMap
    ? false
    : (modeOv.cfgZeroStar !== undefined ? Boolean(modeOv.cfgZeroStar) : Boolean(baseSettings.cfgZeroStar));
  const baseUpscale = modeOv.upscaleModel !== undefined
    ? modeOv.upscaleModel
    : baseSettings.upscaleModel;
  const upscaleModel = resolveUpscalerForStyle(intent.style || '', baseUpscale);

  const resolutionLock = baseSettings.resolutionLock || 'by_slot';
  const fixedDims = resolveFixedDimensions({
    kind: worldMap ? 'world_map' : (intent.kind || 'scene'),
    resolutionLock,
    fallbackWidth: intent.width || modeSpec.preferredWidth,
    fallbackHeight: intent.height || modeSpec.preferredHeight,
  });

  return {
    mode: modeId,
    modeLabel: modeSpec.label,
    checkpoint,
    promptFamily,
    predictionType,
    clipSkip: famSpec.clipSkip,
    loraName,
    loraStrength,
    sampler: modeOv.sampler || baseSettings.sampler || 'euler_ancestral',
    scheduler: modeOv.scheduler || baseSettings.scheduler || 'karras',
    cfg,
    steps,
    pagScale,
    cfgZeroStar,
    upscaleModel,
    hiresFix,
    hiresMode: modeOv.hiresMode || baseSettings.hiresMode || 'pixel',
    hiresScale: Number(baseSettings.hiresScale ?? 1.25),
    hiresDenoise: Number(baseSettings.hiresDenoise ?? 0.44),
    lockOutputResolution: baseSettings.lockOutputResolution !== false,
    resolutionLock,
    width: fixedDims.width,
    height: fixedDims.height,
    useImg2Img: Boolean(modeSpec.useImg2Img && !modeSpec.feralMode && !worldMap),
    useDuoMasks: Boolean(modeSpec.useDuoMasks && intent.hasDuo),
    feralMode: Boolean(modeSpec.feralMode),
    worldMap,
    keepWarm: baseSettings.keepWarm !== false,
    diagnosticBaseline,
    preferredWidth: fixedDims.width,
    preferredHeight: fixedDims.height,
  };
}

/**
 * Batch queued image jobs by checkpoint so back-to-back renders sharing the currently loaded
 * checkpoint execute before swapping checkpoints in VRAM. Within the same checkpoint,
 * portraits retain priority over background scenes.
 */
export function pickNextBatchedJob(queue = [], activeCheckpoint = '') {
  if (!Array.isArray(queue) || queue.length === 0) return null;
  if (queue.length === 1) return queue[0];
  const active = String(activeCheckpoint || '');
  if (active) {
    const sameCkpt = queue.filter(job => (job.checkpoint || job.options?.checkpoint || DEFAULT_NOVA_CHECKPOINT) === active);
    if (sameCkpt.length > 0) {
      const samePortrait = sameCkpt.find(j => j.kind === 'portrait');
      return samePortrait || sameCkpt[0];
    }
  }
  const anyPortrait = queue.find(j => j.kind === 'portrait');
  return anyPortrait || queue[0];
}
