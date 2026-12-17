import { getCachedServerService, getConfig, setCachedServerService } from './ai-config';

const AUTO_UNLOAD_KEY = 'at_auto_unload';

function endpoint(path) {
  const { baseUrl } = getConfig();
  const originBase = (typeof window !== 'undefined' && window.location?.href) || 'http://localhost';
  const url = new URL(baseUrl, originBase);
  const marker = url.pathname.indexOf('/v1/');
  const base = marker >= 0 ? url.pathname.slice(0, marker) : url.pathname.replace(/\/+$/, '');
  return `${url.origin}${base}${path}`;
}

export function supportsModelControl() {
  const { provider } = getConfig();
  return provider === 'qwen';
}

export function isAutoUnloadEnabled() {
  // Default on for the local Qwen server: free the weights while the player reads.
  return localStorage.getItem(AUTO_UNLOAD_KEY) !== '0';
}

export function setAutoUnloadEnabled(enabled) {
  localStorage.setItem(AUTO_UNLOAD_KEY, enabled ? '1' : '0');
}

async function control(path, timeout = 20000) {
  if (!supportsModelControl()) return { ok: false, skipped: true, error: 'model control is only available for the local Qwen provider' };
  try {
    const res = await fetch(endpoint(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(timeout),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, status: data.status || 'ok', httpStatus: res.status };
    return { ok: false, status: data.status || null, httpStatus: res.status, error: data.error?.message || `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'timed out' : (err.message || 'unreachable') };
  }
}

let cachedLoaded = null;

export function getCachedModelLoaded() {
  return cachedLoaded;
}

export async function unloadModel() {
  const result = await control('/unload', 20000);
  if (result.ok) cachedLoaded = false;
  return result;
}

let loadInFlight = null;

export async function loadModel() {
  // A cold load measured about 12 seconds on this machine; allow a slow one.
  const result = await control('/load', 180000);
  if (result.ok) cachedLoaded = true;
  return result;
}

export function preloadModel() {
  if (!loadInFlight) {
    loadInFlight = loadModel().finally(() => {
      loadInFlight = null;
    });
  }
  return loadInFlight;
}

let kvSlotsSupported = null;

export function supportsKvSlotPersistence() {
  return kvSlotsSupported !== false && getCachedServerService() !== 'basalt' && supportsModelControl();
}

export async function saveKvSlot(filename = 'arcane_active.bin') {
  if (!supportsKvSlotPersistence()) return { ok: false, skipped: true };
  try {
    const res = await fetch(endpoint('/slots/0?action=save'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      kvSlotsSupported = false;
      return { ok: false, skipped: true };
    }
    if (!res.ok) return { ok: false, httpStatus: res.status };
    kvSlotsSupported = true;
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function restoreKvSlot(filename = 'arcane_active.bin') {
  if (!supportsKvSlotPersistence()) return { ok: false, skipped: true };
  try {
    const res = await fetch(endpoint('/slots/0?action=restore'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      kvSlotsSupported = false;
      return { ok: false, skipped: true };
    }
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function getModelLoaded() {
  if (!supportsModelControl()) return null;
  try {
    const res = await fetch(endpoint('/health'), { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    if (data.service) setCachedServerService(data.service);
    if (data.service === 'basalt') kvSlotsSupported = false;
    if (typeof data.loaded === 'boolean') {
      if (!loadInFlight || data.loaded) cachedLoaded = data.loaded;
      return data.loaded;
    }
    return null;
  } catch {
    return null;
  }
}
