// Cross-Model Capability Registry, Qwen4-Heretic Sampling Presets & Prose-First Delimited Streaming.

export const STATE_DELIMITER = '<<<ARCANE_STATE_DELTA>>>';

export const QWEN_TUNING_PRESETS = {
  furry_rp: {
    id: 'furry_rp',
    label: 'Uncensored Furry RP (Fast)',
    thinking: false,
    temperature: 0.82,
    top_p: 0.92,
    top_k: 20,
    presence_penalty: 0.65,
    minTokens: 950,
    desc: 'Zero-think Qwen4-Heretic preset tuned for rich sensory prose, dialogues, and zero repetition loops.',
  },
  deep_campaign: {
    id: 'deep_campaign',
    label: 'Deep GM Reasoning (Think)',
    thinking: true,
    reasoning_effort: 'low',
    temperature: 0.92,
    top_p: 0.95,
    top_k: 20,
    presence_penalty: 0.55,
    minTokens: 2200,
    desc: 'Enables low-effort Qwen4 reasoning tokens for intricate multi-NPC plotting, transformations, and long scenes.',
  },
  concise: {
    id: 'concise',
    label: 'Brisk D&D Action',
    thinking: false,
    temperature: 0.68,
    top_p: 0.90,
    top_k: 20,
    presence_penalty: 0.35,
    minTokens: 650,
    desc: 'Sharper temperature and punchy output when exploring fast dungeons or tactical fights.',
  },
};

export const PROVIDER_CAPABILITIES = {
  qwen: {
    supportsKvSlotSave: true,
    supportsGbnf: true,
    supportsJsonSchema: false,
    supportsCacheBreakpoints: false,
    supportsMinP: false,
    supportsTopK: true,
    maxContextBudget: 6400,
    defaults: { temperature: 0.82, top_p: 0.92, top_k: 20, presence_penalty: 0.65 },
  },
  ollama: {
    supportsKvSlotSave: false,
    supportsGbnf: false,
    supportsJsonSchema: true,
    supportsCacheBreakpoints: false,
    supportsMinP: true,
    maxContextBudget: 3800,
    defaults: { temperature: 0.80, min_p: 0.06, presence_penalty: 0.12 },
  },
  lmstudio: {
    supportsKvSlotSave: false,
    supportsGbnf: false,
    supportsJsonSchema: true,
    supportsCacheBreakpoints: false,
    supportsMinP: true,
    maxContextBudget: 4200,
    defaults: { temperature: 0.80, min_p: 0.06, presence_penalty: 0.12 },
  },
  deepseek: {
    supportsKvSlotSave: false,
    supportsGbnf: false,
    supportsJsonSchema: true,
    supportsCacheBreakpoints: true,
    supportsMinP: false,
    maxContextBudget: 6400,
    defaults: { temperature: 0.80 },
  },
  openai: {
    supportsKvSlotSave: false,
    supportsGbnf: false,
    supportsJsonSchema: true,
    supportsCacheBreakpoints: true,
    supportsMinP: false,
    maxContextBudget: 6400,
    defaults: { temperature: 0.80 },
  },
  openrouter: {
    supportsKvSlotSave: false,
    supportsGbnf: false,
    supportsJsonSchema: true,
    supportsCacheBreakpoints: true,
    supportsMinP: false,
    maxContextBudget: 6400,
    defaults: { temperature: 0.80 },
  },
  custom: {
    supportsKvSlotSave: false,
    supportsGbnf: false,
    supportsJsonSchema: false,
    supportsCacheBreakpoints: false,
    supportsMinP: false,
    maxContextBudget: 4200,
    defaults: { temperature: 0.80 },
  },
};

export function getProviderCapabilities(provider = 'qwen') {
  return PROVIDER_CAPABILITIES[provider] || PROVIDER_CAPABILITIES.custom;
}

export function splitDelimitedReply(rawText = '') {
  const source = String(rawText || '');
  const idx = source.indexOf(STATE_DELIMITER);
  if (idx < 0) return { hasDelimiter: false, prose: source, deltaRaw: '' };
  return {
    hasDelimiter: true,
    prose: source.slice(0, idx).trim(),
    deltaRaw: source.slice(idx + STATE_DELIMITER.length).trim(),
  };
}
