// Optional local CPU semantic-router bridge (all-MiniLM-L6-v2 / SetFit sidecar on 127.0.0.1:8788/route)
// with transparent sub-1ms fallback to pure-JS classifyThreeLaneIntent.

import { classifyThreeLaneIntent } from '../engine/turn/intent-router.js';

export async function routeIntentWithOptionalSidecar(rawInput, state = {}, {
  laneOverride = 'auto',
  sidecarUrl = process.env.ARCANE_ROUTER_URL || '',
  request = fetch,
  confidenceThreshold = 0.85,
} = {}) {
  const local = classifyThreeLaneIntent(rawInput, state, { laneOverride });
  if (local.confidence >= 0.92 || !sidecarUrl) return { ...local, source: 'local_fast_path' };

  try {
    const res = await request(sidecarUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: String(rawInput || '').slice(0, 400), inCombat: Boolean(state?.combat?.active) }),
      signal: AbortSignal.timeout(120),
    });
    if (!res.ok) return { ...local, source: 'local_fallback' };
    const data = await res.json();
    if (data?.lane && Number(data.confidence) >= confidenceThreshold) {
      return {
        lane: data.lane,
        subRoute: data.subRoute || local.subRoute,
        confidence: Number(data.confidence),
        targetNpc: local.targetNpc,
        escalation: local.escalation,
        reason: 'sidecar_semantic',
        source: 'sidecar',
      };
    }
  } catch { /* sidecar optional; never block turn */ }
  return { ...local, source: 'local_fallback' };
}
