// Local LLM backend adapters (llama-server & KoboldCpp) with DRY->Min-P->Temp->XTC ordering,
// non-zero DRY range protection, XTC-off JSON lanes, llguidance grammar hooks, and quantization guards.

import { buildControlVectorArgs, buildSpeculativeConfig, buildSafeLoraSlotRequest } from './local-control.js';

export const DEFAULT_LOCAL_BANNED_STRINGS = [
  'shiver down your spine',
  'shiver down his spine',
  'shiver down her spine',
  'ozone and copper',
  'What do you do next?',
  'What will you do next?',
  'Here are your options:',
];

export function validateLocalQuantization(modelName = '') {
  const name = String(modelName || '');
  if (/(?:^|[-_.\s])(IQ?[123]|Q[23]_[A-Z0-9]+)/i.test(name)) {
    return {
      ok: false,
      severity: 'warn',
      reason: 'Sub-Q4 quantization detected; refusal reactivation and JSON schema corruption risk is elevated. Prefer Q4_K_M, Q6_K, or Q8_0.',
    };
  }
  return { ok: true, severity: 'none', reason: '' };
}

export function buildLocalSamplerConfig({
  backend = 'llama_server',
  lane = 'narrator',
  temperature = lane === 'narrator' ? 0.72 : 0.2,
  minP = lane === 'narrator' ? 0.05 : 0.02,
  dryMultiplier = lane === 'narrator' ? 0.8 : 0,
  dryRange = 512,
  bannedStrings = [],
  grammar = null,
} = {}) {
  const isNarrator = lane === 'narrator';
  // Enforce non-zero DRY range so llama-server never treats 0 as disabled.
  const safeDryRange = isNarrator ? Math.max(128, Math.round(Number(dryRange) || 512)) : 0;
  const samplers = isNarrator ? ['dry', 'min_p', 'temperature', 'xtc'] : ['min_p', 'temperature'];

  if (backend === 'koboldcpp') {
    return {
      backend: 'koboldcpp',
      lane,
      temperature,
      min_p: Math.max(0.01, Math.min(0.15, Number(minP) || 0.05)),
      sampler_order: samplers,
      dry_multiplier: isNarrator ? dryMultiplier : 0,
      dry_base: 1.75,
      dry_allowed_length: 2,
      dry_penalty_last_n: safeDryRange,
      xtc_probability: isNarrator ? 0.15 : 0,
      xtc_threshold: isNarrator ? 0.1 : 0,
      banned_strings: isNarrator
        ? [...new Set([...DEFAULT_LOCAL_BANNED_STRINGS, ...(bannedStrings || [])])]
        : [],
      ...(grammar ? { grammar } : {}),
    };
  }

  const speculative = buildSpeculativeConfig({ lane, temperature });
  const loraSlot = buildSafeLoraSlotRequest({ backend: 'llama-server', lane });
  const controlVectors = buildControlVectorArgs({ vectors: [], architecture: 'dense' });

  return {
    backend: 'llama_server',
    lane,
    cache_prompt: true,
    ...loraSlot,
    speculative,
    controlVectors,
    temperature,
    min_p: Math.max(0.01, Math.min(0.15, Number(minP) || 0.05)),
    samplers,
    dry_multiplier: isNarrator ? dryMultiplier : 0,
    dry_base: 1.75,
    dry_allowed_length: 2,
    dry_penalty_last_n: safeDryRange,
    // Strictly disable XTC on structured JSON / council lanes so top schema tokens are never pruned.
    xtc_probability: isNarrator ? 0.15 : 0,
    xtc_threshold: isNarrator ? 0.1 : 0,
    ...(grammar && !isNarrator ? { response_format: { type: 'json_schema', json_schema: grammar } } : {}),
  };
}
