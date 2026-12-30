import { AGENT_SPECS, AGENT_IDS, COUNCIL_PRESETS, ALL_ON, BALANCED_ON, ECONOMY_ON, LIGHT_ON } from './specs.js';

export { AGENT_SPECS, AGENT_IDS, COUNCIL_PRESETS };

const COUNCIL_PREFS_KEY = 'at_agent_council';
const AGENT_TRACES_KEY = 'at_agent_traces';
const WORLD_PULSE_KEY = 'at_agent_world_pulse';
const QUALITY_CUE_KEY = 'at_agent_quality_cue';
const ATMOSPHERE_KEY = 'at_agent_atmosphere';
const FACT_CHECK_KEY = 'at_agent_fact_check';
const HOSTILITY_WATCH_KEY = 'at_agent_hostility_watch';
const VISUAL_CONTINUITY_KEY = 'at_agent_visual_continuity';
const MAX_TRACES = 160;

function defaultPrefs() {
  return { enabled: true, preset: 'bundled', agents: { ...ALL_ON } };
}

export function getAgentCouncilPrefs() {
  const defaults = defaultPrefs();
  try {
    const raw = JSON.parse(localStorage.getItem(COUNCIL_PREFS_KEY) || '{}');
    if (!raw || typeof raw !== 'object') return defaults;
    const preset = COUNCIL_PRESETS[raw.preset] ? raw.preset : defaults.preset;
    const agents = { ...ALL_ON };
    if (raw.agents && typeof raw.agents === 'object') {
      for (const id of AGENT_IDS) {
        if (typeof raw.agents[id] === 'boolean') agents[id] = raw.agents[id];
      }
    }
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : preset !== 'classic',
      preset,
      agents,
    };
  } catch {
    return defaults;
  }
}

export function setAgentCouncilPrefs(patch = {}) {
  const prev = getAgentCouncilPrefs();
  const next = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : prev.enabled,
    preset: prev.preset,
    agents: { ...prev.agents },
  };
  if (patch.preset && COUNCIL_PRESETS[patch.preset]) {
    next.preset = patch.preset;
    if (patch.preset === 'full' || patch.preset === 'bundled') { next.enabled = true; next.agents = { ...ALL_ON }; }
    else if (patch.preset === 'balanced') { next.enabled = true; next.agents = { ...BALANCED_ON }; }
    else if (patch.preset === 'economy') { next.enabled = true; next.agents = { ...ECONOMY_ON }; }
    else if (patch.preset === 'light') { next.enabled = true; next.agents = { ...LIGHT_ON }; }
    else if (patch.preset === 'classic') { next.enabled = false; }
  }
  if (patch.agents && typeof patch.agents === 'object') {
    for (const id of AGENT_IDS) {
      if (typeof patch.agents[id] === 'boolean') next.agents[id] = patch.agents[id];
    }
    next.preset = AGENT_IDS.every(id => next.agents[id]) && next.enabled
      ? 'full'
      : !next.enabled ? 'classic' : 'custom';
  }
  try { localStorage.setItem(COUNCIL_PREFS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function isAgentEnabled(agentId, prefs = getAgentCouncilPrefs()) {
  if (!AGENT_SPECS[agentId]) return false;
  if (!prefs?.enabled) return false;
  return prefs.agents?.[agentId] !== false;
}

export function recordAgentTrace(entry = {}) {
  try {
    const prev = getAgentTraces();
    const record = {
      id: `${entry.agentId || 'agent'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      agentId: entry.agentId || 'unknown',
      phase: entry.phase || AGENT_SPECS[entry.agentId]?.phase || 'pre',
      turn: Number(entry.turn) || 0,
      entity: entry.entity ? String(entry.entity).slice(0, 48) : '',
      status: entry.status || 'ok',
      provider: entry.provider || '',
      model: entry.model || '',
      durationMs: Math.round(Number(entry.durationMs) || 0),
      tokens: Number(entry.tokens) || 0,
      brief: String(entry.brief || '').slice(0, 280),
      error: entry.error ? String(entry.error).slice(0, 140) : '',
      at: Date.now(),
    };
    const next = [...prev.slice(-(MAX_TRACES - 1)), record];
    sessionStorage.setItem(AGENT_TRACES_KEY, JSON.stringify(next));
  } catch { /* telemetry must never block gameplay */ }
}

export function getAgentTraces() {
  try {
    const data = JSON.parse(sessionStorage.getItem(AGENT_TRACES_KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

export function clearAgentTraces() {
  try { sessionStorage.removeItem(AGENT_TRACES_KEY); } catch { /* ignore */ }
}

export function getAgentMetrics() {
  const traces = getAgentTraces();
  const out = {};
  for (const id of AGENT_IDS) {
    out[id] = { calls: 0, ok: 0, fallbacks: 0, totalMs: 0, avgMs: 0, tokens: 0 };
  }
  for (const t of traces) {
    const slot = out[t.agentId] || (out[t.agentId] = { calls: 0, ok: 0, fallbacks: 0, totalMs: 0, avgMs: 0, tokens: 0 });
    slot.calls += 1;
    if (t.status === 'ok') slot.ok += 1;
    else slot.fallbacks += 1;
    slot.totalMs += Number(t.durationMs) || 0;
    slot.tokens += Number(t.tokens) || 0;
  }
  for (const slot of Object.values(out)) {
    slot.avgMs = slot.calls > 0 ? Math.round(slot.totalMs / slot.calls) : 0;
  }
  return out;
}

function writeSessionJson(key, value) {
  try {
    if (!value) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify({ ...value, at: Date.now() }));
  } catch { /* ignore */ }
}

function readSessionJson(key) {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || 'null');
    return data && typeof data === 'object' ? data : null;
  } catch { return null; }
}

export const setWorldPulse = (pulse) => writeSessionJson(WORLD_PULSE_KEY, pulse);
export const getWorldPulse = () => readSessionJson(WORLD_PULSE_KEY);
export const setLastQualityCue = (cue) => writeSessionJson(QUALITY_CUE_KEY, cue);
export const getLastQualityCue = () => readSessionJson(QUALITY_CUE_KEY);
export const setAtmosphereAnchor = (anchor) => writeSessionJson(ATMOSPHERE_KEY, anchor);
export const getAtmosphereAnchor = () => readSessionJson(ATMOSPHERE_KEY);
export const setLastFactCheck = (report) => writeSessionJson(FACT_CHECK_KEY, report);
export const getLastFactCheck = () => readSessionJson(FACT_CHECK_KEY);
export const setHostilityWatch = (watch) => writeSessionJson(HOSTILITY_WATCH_KEY, watch);
export const getHostilityWatch = () => readSessionJson(HOSTILITY_WATCH_KEY);
export const setVisualContinuity = (notes) => writeSessionJson(VISUAL_CONTINUITY_KEY, notes);
export const getVisualContinuity = () => readSessionJson(VISUAL_CONTINUITY_KEY);

export function clearCampaignCouncilCues() {
  for (const key of [
    WORLD_PULSE_KEY,
    QUALITY_CUE_KEY,
    ATMOSPHERE_KEY,
    FACT_CHECK_KEY,
    HOSTILITY_WATCH_KEY,
    VISUAL_CONTINUITY_KEY,
  ]) {
    writeSessionJson(key, null);
  }
}

export function emitAgentActivity({ phase = 'idle', activeAgents = [], label = '' } = {}) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent('arcane-agent-activity', {
      detail: { phase, activeAgents, label, at: Date.now() },
    }));
  } catch { /* ignore */ }
}
