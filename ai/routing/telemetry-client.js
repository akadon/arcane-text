// Client-side fire-and-forget telemetry & issue logger -> POST /api/log (local JSONL in logs/).
import { getReputationProfile } from '../../engine/world/reputation.js';

const LOG_ENDPOINT = '/api/log';
let globalErrorHandlersInstalled = false;

export function logTelemetry(channel = 'issues', record = {}) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    const body = JSON.stringify({
      channel,
      record: {
        ts: new Date().toISOString(),
        ...record,
      },
    });
    fetch(LOG_ENDPOINT, {
      method: 'POST',
      headers: { 'X-Arcane-Text': '1', 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch { /* telemetry must never throw or slow down gameplay */ }
}

export function installGlobalErrorLogging() {
  if (typeof window === 'undefined' || globalErrorHandlersInstalled) return;
  globalErrorHandlersInstalled = true;

  window.addEventListener('error', (event) => {
    logTelemetry('issues', {
      kind: 'window_error',
      level: 'error',
      message: String(event?.message || 'Uncaught window error').slice(0, 500),
      source: String(event?.filename || '').slice(0, 200),
      line: event?.lineno || 0,
      col: event?.colno || 0,
      stack: String(event?.error?.stack || '').slice(0, 1800),
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    logTelemetry('issues', {
      kind: 'unhandled_rejection',
      level: 'error',
      message: String(reason?.message || reason || 'Unhandled promise rejection').slice(0, 500),
      stack: String(reason?.stack || '').slice(0, 1800),
    });
  });
}

export function buildTurnLogRecord({ draft, result } = {}) {
  const before = draft?.committedState || {};
  const after = result?.committedState || {};
  const goldBefore = Number(before?.resources?.gold || 0);
  const goldAfter = Number(after?.resources?.gold || 0);

  const beforeInvIds = new Set((before?.inventory || []).map(i => i?.id).filter(Boolean));
  const afterInvIds = new Set((after?.inventory || []).map(i => i?.id).filter(Boolean));
  const addedItems = (after?.inventory || [])
    .filter(i => i?.id && !beforeInvIds.has(i.id))
    .map(i => ({ name: i.name, type: i.type || 'misc', identified: i.identified !== false }));
  const removedItems = (before?.inventory || [])
    .filter(i => i?.id && !afterInvIds.has(i.id))
    .map(i => ({ name: i.name, type: i.type || 'misc' }));

  const rep = getReputationProfile(after, after.currentLocation);
  const c = after.character || {};

  return {
    kind: 'turn',
    turn: after.turn || 0,
    day: after.day || 1,
    timeOfDay: after.timeOfDay || 'morning',
    weather: after.weather || 'clear',
    location: after.currentLocation || '',
    command: String(draft?.command || ''),
    rollDetails: result?.rollDetails || null,
    gold: {
      before: goldBefore,
      after: goldAfter,
      delta: goldAfter - goldBefore,
    },
    inventory: {
      beforeCount: (before?.inventory || []).length,
      afterCount: (after?.inventory || []).length,
      added: addedItems,
      removed: removedItems,
      items: (after?.inventory || []).map(i => ({
        name: i.name,
        type: i.type || 'misc',
        identified: i.identified !== false,
      })),
      equipped: Object.fromEntries(
        Object.entries(after?.equipment || {})
          .filter(([, it]) => Boolean(it?.name))
          .map(([slot, it]) => [slot, it.name]),
      ),
    },
    quests: {
      active: (after?.quests?.active || []).map(q => ({
        title: q.title,
        objectives: (q.objectives || []).map(o => ({ text: o.text, done: Boolean(o.done) })),
      })),
      completed: (after?.quests?.completed || []).map(q => q.title),
      failed: (after?.quests?.failed || []).map(q => q.title),
    },
    character: {
      name: c.name || '',
      level: after.level || 1,
      hp: c.hp ?? 0,
      maxHp: c.maxHp ?? 0,
      ac: after.armorClass ?? 10,
      xp: after.xp || 0,
      form: c.form || '',
      description: String(c.description || '').slice(0, 320),
      conditions: (after.conditions || []).map(cd => cd.name),
      curses: (after.curses || []).filter(cu => !cu.removed).map(cu => cu.name),
    },
    reputation: {
      location: rep.location,
      score: rep.score,
      label: rep.label,
      priceDeltaPct: rep.priceDeltaPct,
      likedNpcs: rep.likedNpcs.map(n => `${n.name}(${n.relationship})`),
      dislikedNpcs: rep.dislikedNpcs.map(n => `${n.name}(${n.relationship})`),
      grudges: rep.grudges.map(g => `${g.name}(${g.affinity})`),
    },
    updates: result?.updates || [],
    slopIssues: after?.slopStats?.lastIssues || [],
    extractionReport: result?.extractionReport || null,
    cleanProse: String(result?.cleanProse || ''),
  };
}
