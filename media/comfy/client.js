import { COMFY_BASE, GENERATION_TIMEOUT_MS, POLL_INTERVAL_MS } from './presets.js';
import { sleep } from './health.js';
import { getConfig, checkServerStatus } from '../../ai/routing/ai-config';
import { buildWorldMapWorkflow, buildIdeogramWorkflow, buildNovaFurryWorkflow } from './workflow.js';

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
  if (body?.node_errors && typeof body.node_errors === 'object') {
    const first = Object.values(body.node_errors)[0];
    if (first) {
      const detail = first?.errors?.[0]?.message || first?.errors?.[0]?.details || 'validation error';
      return `ComfyUI ${first.class_type || 'Node'}: ${detail}`;
    }
  }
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

export async function cancelComfyPrompt(promptId) {
  if (!promptId) return;
  try {
    const qRes = await fetch(`${COMFY_BASE}/queue`, { signal: AbortSignal.timeout(3000) });
    if (!qRes.ok) return;
    const qData = await qRes.json().catch(() => ({}));
    const pending = Array.isArray(qData.queue_pending) ? qData.queue_pending : [];
    const running = Array.isArray(qData.queue_running) ? qData.queue_running : [];
    if (pending.some(entry => entry?.[1] === promptId)) {
      await fetch(`${COMFY_BASE}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delete: [promptId] }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    } else if (running.some(entry => entry?.[1] === promptId)) {
      await fetch(`${COMFY_BASE}/interrupt`, {
        method: 'POST',
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }
  } catch { /* ignore */ }
}

function openComfyProgressSocket(clientId, promptIdRef, onProgress) {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined' || typeof onProgress !== 'function') {
    return null;
  }
  let activePreviewUrl = null;
  const revokePreview = () => {
    if (activePreviewUrl) {
      try { URL.revokeObjectURL(activePreviewUrl); } catch { /* ignore */ }
      activePreviewUrl = null;
    }
  };
  try {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}${COMFY_BASE}/ws?clientId=${encodeURIComponent(clientId)}`);
    ws.binaryType = 'blob';
    ws.onmessage = (event) => {
      if (typeof Blob !== 'undefined' && event.data instanceof Blob && event.data.size > 8) {
        try {
          revokePreview();
          const imgBlob = event.data.slice(8);
          activePreviewUrl = URL.createObjectURL(imgBlob);
          onProgress({ previewUrl: activePreviewUrl, pass: 'Live Preview' });
        } catch { /* ignore preview decode error */ }
        return;
      }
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
    ws.addEventListener('close', revokePreview);
    return { ws, revokePreview };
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
  const wsHandle = openComfyProgressSocket(clientId, promptIdRef, options.onProgress);

  const cleanupWs = () => {
    try { wsHandle?.revokePreview?.(); } catch { /* ignore */ }
    try { wsHandle?.ws?.close(); } catch { /* ignore */ }
  };

  const submit = async (workflow) => {
    const reqSignal = options.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000);
    const res = await fetch(`${COMFY_BASE}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow, client_id: clientId }),
      signal: reqSignal,
    });
    if (!res.ok) return { queued: await res.clone().json().catch(() => null), httpError: await readError(res) };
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
    // Auto-fallback if PerturbedAttentionGuidance / CFGZeroStar / ModelSamplingDiscrete / UpscaleModelLoader node errors
    if ((submission.queued?.node_errors?.['26'] || submission.queued?.node_errors?.['27'] || submission.queued?.node_errors?.['32'] || submission.queued?.node_errors?.['34'] || submission.queued?.node_errors?.['35']) && !useLegacyIdeogram) {
      effectiveOpts = {
        ...effectiveOpts,
        ...(submission.queued.node_errors['26'] ? { pagScale: 0 } : {}),
        ...(submission.queued.node_errors['27'] ? { cfgZeroStar: false } : {}),
        ...(submission.queued.node_errors['32'] ? { predictionType: 'epsilon' } : {}),
        ...((submission.queued.node_errors['34'] || submission.queued.node_errors['35']) ? { upscaleModel: null } : {}),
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
      if (options.signal?.aborted) {
        cancelComfyPrompt(queued.prompt_id);
        return { ok: false, aborted: true, error: 'Render canceled.' };
      }
      await sleep(POLL_INTERVAL_MS);
      if (options.signal?.aborted) {
        cancelComfyPrompt(queued.prompt_id);
        return { ok: false, aborted: true, error: 'Render canceled.' };
      }
      let history;
      try {
        const histSignal = options.signal
          ? AbortSignal.any([options.signal, AbortSignal.timeout(10000)])
          : AbortSignal.timeout(10000);
        const res = await fetch(`${COMFY_BASE}/history/${queued.prompt_id}`, {
          signal: histSignal,
        });
        if (!res.ok) continue;
        history = await res.json();
      } catch {
        if (options.signal?.aborted) return { ok: false, aborted: true, error: 'Render canceled.' };
        continue;
      }

      const item = history?.[queued.prompt_id];
      if (!item) continue;
      if (item.status?.status_str === 'error') {
        await freeComfyModels();
        const messages = (item.status?.messages || []).flatMap((entry) => entry?.[1]?.exception_message || entry?.[1]?.message || []);
        return { ok: false, error: /permission denied/i.test(messages.join(' ')) ? 'ComfyUI cannot save images. Restart it with npm run comfy for a writable output folder.' : messages[0] || 'Image generation failed.' };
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
        const viewSignal = options.signal
          ? AbortSignal.any([options.signal, AbortSignal.timeout(60000)])
          : AbortSignal.timeout(60000);
        const res = await fetch(url, { signal: viewSignal });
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
