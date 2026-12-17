import { getProviderCapabilities, QWEN_TUNING_PRESETS } from './ai-adapters';

const DEFAULT_PROVIDER = 'qwen';
const QWEN_TUNING_KEY = 'at_qwen_tuning';

export function getQwenTuning() {
  const fallback = { mode: 'furry_rp', ...QWEN_TUNING_PRESETS.furry_rp };
  try {
    const stored = JSON.parse(localStorage.getItem(QWEN_TUNING_KEY) || '{}');
    const preset = QWEN_TUNING_PRESETS[stored.mode] || QWEN_TUNING_PRESETS.furry_rp;
    return {
      ...preset,
      mode: preset.id,
      ...(typeof stored.temperature === 'number' ? { temperature: stored.temperature } : {}),
      ...(typeof stored.presence_penalty === 'number' ? { presence_penalty: stored.presence_penalty } : {}),
    };
  } catch {
    return fallback;
  }
}

export function setQwenTuning(patch = {}) {
  const prev = getQwenTuning();
  const mode = patch.mode && QWEN_TUNING_PRESETS[patch.mode] ? patch.mode : prev.mode;
  const base = QWEN_TUNING_PRESETS[mode] || QWEN_TUNING_PRESETS.furry_rp;
  const next = {
    mode,
    temperature: typeof patch.temperature === 'number' ? patch.temperature : (patch.mode ? base.temperature : prev.temperature),
    presence_penalty: typeof patch.presence_penalty === 'number' ? patch.presence_penalty : (patch.mode ? base.presence_penalty : prev.presence_penalty),
  };
  try { localStorage.setItem(QWEN_TUNING_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return getQwenTuning();
}

// Every provider speaks the OpenAI chat-completions shape. Local providers get a
// placeholder key because their servers ignore the header. `local` marks an
// endpoint that needs no user-supplied key; `noThinking` turns off the local
// model's reasoning pass (short game turns otherwise spend their whole token
// budget thinking and return empty content).
export const PROVIDERS = {
  qwen: {
    label: 'Qwen (Local AI)',
    baseUrl: '/llm/v1/chat/completions',
    model: 'Qwen4-35B-A3B',
    apiKey: 'local',
    local: true,
    noThinking: true,
    description: 'Local Qwen4-Heretic (Basalt-Ada) on 127.0.0.1:8080 (npm run qwen)',
  },
  ollama: {
    label: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1/chat/completions',
    model: 'llama3.1:8b',
    apiKey: 'ollama',
    local: true,
    description: 'Ollama on 127.0.0.1:11434',
  },
  lmstudio: {
    label: 'LM Studio (Local)',
    baseUrl: 'http://localhost:1234/v1/chat/completions',
    model: 'local-model',
    apiKey: 'lmstudio',
    local: true,
    description: 'LM Studio on 127.0.0.1:1234',
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o',
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'openai/gpt-4o',
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    baseUrl: '',
    model: '',
    apiKey: '',
  },
};

const keyFor = (provider, name) => `at_ai_${name}_${provider}`;

export function getProvider() {
  const id = localStorage.getItem('at_ai_provider') || DEFAULT_PROVIDER;
  return PROVIDERS[id] ? id : DEFAULT_PROVIDER;
}

export function getConfig() {
  const provider = getProvider();
  const p = PROVIDERS[provider];
  const apiKey = localStorage.getItem(keyFor(provider, 'key'));
  const baseUrl = localStorage.getItem(keyFor(provider, 'baseUrl'));
  const model = localStorage.getItem(keyFor(provider, 'model'));
  return {
    provider,
    apiKey: apiKey !== null ? apiKey : (p.apiKey || ''),
    baseUrl: baseUrl || p.baseUrl,
    model: model || p.model,
    local: !!p.local,
    noThinking: !!p.noThinking,
  };
}

export function setProvider(providerId) {
  if (!PROVIDERS[providerId]) throw new Error(`Unknown provider: ${providerId}`);
  localStorage.setItem('at_ai_provider', providerId);
  return getConfig();
}

export function getCurrentProvider() { return getProvider(); }

export function setModelConfig({ apiKey, baseUrl, model }) {
  const { provider } = getConfig();
  if (apiKey !== undefined) localStorage.setItem(keyFor(provider, 'key'), apiKey);
  if (baseUrl !== undefined) localStorage.setItem(keyFor(provider, 'baseUrl'), baseUrl);
  if (model !== undefined) localStorage.setItem(keyFor(provider, 'model'), model);
}

export function isConfigured() {
  const { apiKey, baseUrl, model } = getConfig();
  return !!(baseUrl && model && apiKey);
}

export function hasApiKey() { return isConfigured(); }

export function getAvailableProviders() {
  return Object.entries(PROVIDERS).map(([id, cfg]) => ({
    id,
    name: cfg.label,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    apiKey: cfg.apiKey || null,
    local: !!cfg.local,
    description: cfg.description || '',
  }));
}

// Backwards-compatible single-key helper (targets the active provider).
export function getApiKey() { return getConfig().apiKey; }
export function setApiKey(key) { setModelConfig({ apiKey: key }); }

// `/llm/v1/chat/completions` -> `{ origin: <page origin>, base: '/llm' }`, so a
// probe follows the same proxy prefix the chat request uses.
function splitEndpoint(baseUrl) {
  const fallbackOrigin = (typeof window !== 'undefined' && window.location?.href) || 'http://localhost';
  const u = new URL(baseUrl, fallbackOrigin);
  const marker = u.pathname.indexOf('/v1/');
  const base = marker >= 0 ? u.pathname.slice(0, marker) : u.pathname.replace(/\/+$/, '');
  return { origin: u.origin, base };
}

let cachedServerService = null;

export function getCachedServerService() {
  return cachedServerService;
}

export function setCachedServerService(service) {
  cachedServerService = service ? String(service).toLowerCase() : null;
}

// Probe the local endpoint behind the active config. Qwen/Basalt exposes
// /health; Ollama and LM Studio expose /v1/models. A short timeout keeps the
// settings panel responsive when nothing is running.
export async function checkServerStatus({ baseUrl, url: altUrl, provider, apiKey } = {}) {
  const cfg = getConfig();
  const url = baseUrl || altUrl || cfg.baseUrl;
  const id = provider || cfg.provider;
  const key = apiKey !== undefined ? apiKey : cfg.apiKey;
  if (!url) return { online: false, reason: 'no endpoint configured' };
  const headers = key ? { Authorization: `Bearer ${key}` } : {};
  try {
    const { origin, base } = splitEndpoint(url);
    if (id === 'qwen' || id === 'custom') {
      const health = await fetch(`${origin}${base}/health`, { signal: AbortSignal.timeout(2500) });
      if (health.ok) {
        const data = await health.json().catch(() => ({}));
        if (data.service) setCachedServerService(data.service);
        return { online: true, service: data.service || null, model: data.model, loaded: data.loaded, context: data.max_context ?? data.context ?? null };
      }
    }
    const res = await fetch(`${origin}${base}/v1/models`, { headers, signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { online: false, reason: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return { online: true, models: (data.data || []).map(m => m.id) };
  } catch (err) {
    return { online: false, reason: err.name === 'TimeoutError' ? 'timed out' : 'unreachable' };
  }
}

export async function detectLocalProvider() {
  const probes = [
    { id: 'qwen', url: 'http://127.0.0.1:8080/health' },
    { id: 'ollama', url: 'http://localhost:11434/v1/models' },
    { id: 'lmstudio', url: 'http://localhost:1234/v1/models' },
  ];
  for (const probe of probes) {
    try {
      const res = await fetch(probe.url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return probe.id;
    } catch { /* endpoint not reachable */ }
  }
  return null;
}

// Shared request body: local Qwen models think by default and a short
// max_tokens would be consumed by the reasoning pass, leaving empty content.
export function buildChatBody(config, { messages, temperature = 0.8, max_tokens = 600, stream = false, respectCallerParams = false } = {}) {
  const caps = getProviderCapabilities(config.provider);
  const tuning = config.provider === 'qwen' ? getQwenTuning() : null;
  const finalTemp = (!respectCallerParams && tuning) ? tuning.temperature : temperature;
  const finalMaxTokens = (!respectCallerParams && tuning) ? Math.max(max_tokens, tuning.minTokens || 600) : max_tokens;
  const body = { model: config.model, messages, temperature: finalTemp, max_tokens: finalMaxTokens };
  if (stream) body.stream = true;
  const isBasalt = cachedServerService === 'basalt';
  if (!isBasalt && (config.provider === 'qwen' || caps.supportsKvSlotSave)) {
    body.cache_prompt = true;
    body.id_slot = 0;
  }
  if (caps.supportsMinP && caps.defaults?.min_p !== undefined) {
    body.min_p = caps.defaults.min_p;
  }
  if (caps.supportsTopK && (tuning?.top_k ?? caps.defaults?.top_k) !== undefined) {
    body.top_k = tuning?.top_k ?? caps.defaults.top_k;
  }
  if (!respectCallerParams && (tuning?.top_p ?? caps.defaults?.top_p) !== undefined) {
    body.top_p = tuning?.top_p ?? caps.defaults.top_p;
  }
  if (!respectCallerParams && (tuning?.presence_penalty ?? caps.defaults?.presence_penalty) !== undefined) {
    body.presence_penalty = tuning?.presence_penalty ?? caps.defaults.presence_penalty;
  }
  if (config.provider === 'qwen' && tuning?.thinking && !respectCallerParams) {
    body.reasoning_effort = tuning.reasoning_effort || 'low';
    body.chat_template_kwargs = { enable_thinking: true };
  } else if (config.noThinking || (tuning && tuning.thinking === false) || (config.provider === 'qwen' && respectCallerParams)) {
    body.reasoning_effort = 'none';
    body.chat_template_kwargs = { enable_thinking: false };
  }
  return body;
}

export function buildHeaders(config) {
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  return headers;
}

// --- Cost tracking ---
const PRICING = {
  'deepseek-chat': { input: 0.14, output: 0.28 },
  'gpt-4o': { input: 2.50, output: 10.00 },
  'gpt-4': { input: 30.00, output: 60.00 },
  'gpt-4-turbo': { input: 10.00, output: 30.00 },
  'gpt-3.5-turbo': { input: 0.50, output: 1.50 },
};

function _usageStore() {
  return {
    promptTokens: parseInt(sessionStorage.getItem('at_usage_prompt') || '0', 10),
    completionTokens: parseInt(sessionStorage.getItem('at_usage_completion') || '0', 10),
    requests: parseInt(sessionStorage.getItem('at_usage_requests') || '0', 10),
    modelCosts: JSON.parse(sessionStorage.getItem('at_usage_modelCosts') || '{}'),
  };
}

function _saveUsage({ promptTokens, completionTokens, requests, modelCosts }) {
  sessionStorage.setItem('at_usage_prompt', String(promptTokens));
  sessionStorage.setItem('at_usage_completion', String(completionTokens));
  sessionStorage.setItem('at_usage_requests', String(requests));
  sessionStorage.setItem('at_usage_modelCosts', JSON.stringify(modelCosts));
}

export function estimateCost(model, promptTokens, completionTokens) {
  const modelKey = Object.keys(PRICING).find(k => model && model.includes(k));
  if (!modelKey) {
    const isLocal = model && /llama|local|mistral|phi|qwen/i.test(model);
    if (isLocal) return 0;
    return null;
  }
  const rates = PRICING[modelKey];
  return (promptTokens / 1e6) * rates.input + (completionTokens / 1e6) * rates.output;
}

export function trackUsage(promptTokens, completionTokens, model) {
  const s = _usageStore();
  s.promptTokens += promptTokens;
  s.completionTokens += completionTokens;
  s.requests += 1;
  const cost = estimateCost(model, promptTokens, completionTokens);
  if (cost !== null && cost !== undefined) {
    const modelKey = Object.keys(PRICING).find(k => model && model.includes(k)) || 'other';
    s.modelCosts[modelKey] = (s.modelCosts[modelKey] || 0) + cost;
  }
  _saveUsage(s);
}

export function getUsageStats() {
  const s = _usageStore();
  let totalCost = 0;
  Object.values(s.modelCosts).forEach(v => { totalCost += v; });
  return {
    totalPromptTokens: s.promptTokens,
    totalCompletionTokens: s.completionTokens,
    totalCost,
    requests: s.requests,
    modelCosts: { ...s.modelCosts },
  };
}

export function resetUsageStats() {
  sessionStorage.removeItem('at_usage_prompt');
  sessionStorage.removeItem('at_usage_completion');
  sessionStorage.removeItem('at_usage_requests');
  sessionStorage.removeItem('at_usage_modelCosts');
}

export async function apiCall(messages, { temperature = 0.8, max_tokens = 600 } = {}) {
  const config = getConfig();
  if (!config.apiKey) {
    throw new Error(`No API key configured for ${PROVIDERS[config.provider]?.label || config.provider}. Add one in Settings.`);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);

  try {
    const res = await fetch(config.baseUrl, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(buildChatBody(config, { messages, temperature, max_tokens, respectCallerParams: true })),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`API error ${res.status}: ${err}`);
    }
    const data = await res.json();
    const usage = data.usage;
    if (usage) {
      trackUsage(usage.prompt_tokens || 0, usage.completion_tokens || 0, config.model);
    }
    return data.choices?.[0]?.message?.content || '';
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') throw new Error('Request timed out after 90s', { cause: err });
    throw err;
  }
}
