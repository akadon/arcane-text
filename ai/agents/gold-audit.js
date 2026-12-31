import { requestStory } from '../narrator/ai-narrate.js';
import { logTelemetry } from '../routing/telemetry-client.js';

/**
 * On-demand AI Gold Ledger Audit.
 * Scans recent chronicle turns since `state.flags.gold_scanned_turn` for any confirmed
 * gold gains or payments that automatic detection missed, without double-counting.
 */
export async function scanChatForMissedGold(state, signal = null) {
  const lastScannedTurn = Number(state?.flags?.gold_scanned_turn || 0);
  const currentTurn = Number(state?.turn || 0);
  const recentEntries = (state?.history || [])
    .filter(e => e && (e.type === 'action' || e.type === 'narration' || e.type === 'system'))
    .filter(e => !e.turn || Number(e.turn) > lastScannedTurn)
    .slice(-12);

  if (recentEntries.length === 0) {
    return { ok: true, entries: [], netDelta: 0, latestTurn: currentTurn, summary: 'No new turns since your last gold scan.' };
  }

  const transcript = recentEntries
    .map(e => `[${e.type}${e.turn ? ` T${e.turn}` : ''}] ${String(e.text || '').slice(0, 320)}`)
    .join('\n');

  const currentGold = Number(state?.resources?.gold || 0);
  const raw = await requestStory({
    stream: false,
    max_tokens: 1600,
    temperature: 0.1,
    messages: [
      {
        role: 'system',
        content: 'You are a strict RPG Gold Auditor. Scan the transcript for COMPLETED gold/coin payments or earnings that actually happened to the player AND were NOT already logged in [system] messages (like "Bought", "Sold", "Found: ... gold", or "Gold Audit"). IGNORE quoted prices, unaccepted offers, or hypothetical rewards. Return ONLY valid JSON: {"changes":[{"delta":0,"reason":"short label"}],"summary":"1 short sentence"}. Positive delta = gold gained, negative delta = gold spent. If none, return {"changes":[],"summary":"No missed gold changes found."}.',
      },
      {
        role: 'user',
        content: `Current purse: ${currentGold} gp.\nRecent log:\n${transcript}`,
      },
    ],
  }, signal, null, { logKind: 'audit' });

  const match = String(raw || '').match(/\{[\s\S]*\}/);
  if (!match) return { ok: false, entries: [], netDelta: 0, latestTurn: currentTurn, summary: 'Could not parse AI gold scan.' };
  const parsed = JSON.parse(match[0]);
  const changes = Array.isArray(parsed.changes)
    ? parsed.changes
      .map(c => ({ delta: Math.trunc(Number(c?.delta) || 0), reason: String(c?.reason || 'story transaction').slice(0, 60) }))
      .filter(c => c.delta !== 0 && Math.abs(c.delta) <= 5000)
    : [];
  const netDelta = changes.reduce((sum, c) => sum + c.delta, 0);
  const out = {
    ok: true,
    entries: changes,
    netDelta,
    latestTurn: currentTurn,
    summary: String(parsed.summary || '').trim(),
  };
  logTelemetry('turns', { kind: 'gold_audit', turn: currentTurn, currentGold, netDelta, entries: changes, summary: out.summary });
  if (netDelta !== 0) {
    logTelemetry('issues', { kind: 'auto_detect_miss', level: 'warn', domain: 'gold', turn: currentTurn, netDelta, entries: changes, summary: out.summary });
  }
  return out;
}
