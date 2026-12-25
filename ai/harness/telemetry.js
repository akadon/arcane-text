// Per-model harness telemetry & live scorecard aggregation in sessionStorage.

const TELEMETRY_KEY = 'at_model_harness_telemetry';
const MAX_SAMPLES = 24;

function readRaw() {
  try {
    const obj = JSON.parse(sessionStorage.getItem(TELEMETRY_KEY) || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch { return {}; }
}

function writeRaw(data) {
  try { sessionStorage.setItem(TELEMETRY_KEY, JSON.stringify(data)); } catch { /* ignore */ }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

export function recordModelOutcome({ model = '', provider = '', ok = false, jsonValid = true, healed = false, refusal = false, durationMs = 0 } = {}) {
  if (!model) return;
  const all = readRaw();
  const cur = all[model] || { provider, calls: 0, ok: 0, jsonOk: 0, healed: 0, refusals: 0, latencies: [] };
  cur.provider = provider || cur.provider || '';
  cur.calls += 1;
  if (ok) cur.ok += 1;
  if (jsonValid) cur.jsonOk += 1;
  if (healed) cur.healed += 1;
  if (refusal) cur.refusals += 1;
  cur.latencies = [...(cur.latencies || []), Math.round(Number(durationMs) || 0)].slice(-MAX_SAMPLES);
  all[model] = cur;
  writeRaw(all);
}

export function getModelScorecards() {
  const all = readRaw();
  const out = {};
  for (const [model, s] of Object.entries(all)) {
    const sorted = [...(s.latencies || [])].sort((a, b) => a - b);
    const calls = Math.max(1, s.calls || 0);
    out[model] = {
      model,
      provider: s.provider || '',
      calls: s.calls || 0,
      okRate: Number(((s.ok || 0) / calls).toFixed(2)),
      jsonRate: Number(((s.jsonOk || 0) / calls).toFixed(2)),
      healed: s.healed || 0,
      refusals: s.refusals || 0,
      p50Ms: percentile(sorted, 0.5),
      p95Ms: percentile(sorted, 0.95),
    };
  }
  return out;
}

export function clearModelScorecards() {
  try { sessionStorage.removeItem(TELEMETRY_KEY); } catch { /* ignore */ }
}
