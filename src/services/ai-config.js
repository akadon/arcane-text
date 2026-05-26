const DEFAULT_KEY = 'sk-60177e26f851484fbd60ff6a106a83a7';
const DEFAULT_BASE_URL = 'https://api.deepseek.com/v1/chat/completions';
const DEFAULT_MODEL = 'deepseek-chat';

export function getConfig() {
  return {
    apiKey: localStorage.getItem('at_ai_key') || DEFAULT_KEY,
    baseUrl: localStorage.getItem('at_ai_baseUrl') || DEFAULT_BASE_URL,
    model: localStorage.getItem('at_ai_model') || DEFAULT_MODEL,
  };
}

export function getApiKey() { return getConfig().apiKey; }
export function setApiKey(key) { localStorage.setItem('at_ai_key', key); }
export function setModelConfig({ apiKey, baseUrl, model }) {
  if (apiKey) localStorage.setItem('at_ai_key', apiKey);
  if (baseUrl) localStorage.setItem('at_ai_baseUrl', baseUrl);
  if (model) localStorage.setItem('at_ai_model', model);
}
export function hasApiKey() { return !!getConfig().apiKey; }

export const PROVIDERS = {
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1/chat/completions', model: 'openai/gpt-4o' },
  ollama: { name: 'Ollama (Local)', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1:8b', apiKey: 'ollama' },
  lmstudio: { name: 'LM Studio (Local)', baseUrl: 'http://localhost:1234/v1', model: 'local-model', apiKey: 'lmstudio' },
};

export function getAvailableProviders() {
  return Object.entries(PROVIDERS).map(([id, cfg]) => ({
    id,
    name: cfg.label || cfg.name,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    apiKey: cfg.apiKey || null,
  }));
}

export async function detectLocalProvider() {
  const endpoints = [
    { id: 'ollama', url: 'http://localhost:11434/v1/models' },
    { id: 'lmstudio', url: 'http://localhost:1234/v1/models' },
  ];
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return ep.id;
    } catch { /* endpoint not reachable */ }
  }
  return null;
}

export function setProvider(providerId) {
  const provider = PROVIDERS[providerId];
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);
  localStorage.setItem('at_ai_provider', providerId);
  localStorage.setItem('at_ai_baseUrl', provider.baseUrl);
  localStorage.setItem('at_ai_model', provider.model);
  if (provider.apiKey) {
    localStorage.setItem('at_ai_key', provider.apiKey);
  }
}

export function getCurrentProvider() {
  return localStorage.getItem('at_ai_provider') || 'deepseek';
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
    const isLocal = model && (model.includes('llama') || model.includes('local') || model.includes('mistral') || model.includes('phi'));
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
  const { apiKey, baseUrl, model } = getConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature, max_tokens }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) { const err = await res.text(); throw new Error(`API error ${res.status}: ${err}`); }
    const data = await res.json();
    const usage = data.usage;
    if (usage) {
      trackUsage(usage.prompt_tokens || 0, usage.completion_tokens || 0, model);
    }
    return data.choices?.[0]?.message?.content || '';
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') throw new Error('Request timed out after 60s');
    throw err;
  }
}
