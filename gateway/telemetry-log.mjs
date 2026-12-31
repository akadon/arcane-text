// Non-blocking local JSONL telemetry & issue logger (writes to gitignored logs/).
import { mkdir, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const LOGS_DIR = path.join(REPO_ROOT, 'logs');
const VALID_CHANNELS = new Set(['prompts', 'turns', 'issues']);
const MAX_STRING_LEN = 120000;

let dirReadyPromise = null;

function ensureLogsDir() {
  if (!dirReadyPromise) {
    dirReadyPromise = mkdir(LOGS_DIR, { recursive: true }).catch(() => {
      dirReadyPromise = null;
    });
  }
  return dirReadyPromise;
}

function sanitizeValue(val, depth = 0) {
  if (val == null || typeof val === 'number' || typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    return val.length > MAX_STRING_LEN ? `${val.slice(0, MAX_STRING_LEN)}…[truncated ${val.length - MAX_STRING_LEN} chars]` : val;
  }
  if (depth > 6) return '[depth_limit]';
  if (Array.isArray(val)) {
    return val.slice(0, 120).map(item => sanitizeValue(item, depth + 1));
  }
  if (typeof val === 'object') {
    const out = {};
    const keys = Object.keys(val).slice(0, 80);
    for (const k of keys) {
      if (k === 'apiKey' || k === 'authorization' || k === 'Authorization' || k === 'key') continue;
      out[k] = sanitizeValue(val[k], depth + 1);
    }
    return out;
  }
  return String(val).slice(0, 500);
}

/**
 * Append one structured JSONL record to logs/<channel>-YYYY-MM-DD.jsonl.
 * Always fire-and-forget safe: never throws or blocks gameplay.
 */
export function writeTelemetryLog(channel = 'issues', record = {}) {
  const safeChannel = VALID_CHANNELS.has(channel) ? channel : 'issues';
  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const filePath = path.join(LOGS_DIR, `${safeChannel}-${dateStamp}.jsonl`);
  const payload = sanitizeValue({
    ts: record?.ts || now.toISOString(),
    ...record,
  });

  let line;
  try {
    line = `${JSON.stringify(payload)}\n`;
  } catch {
    return Promise.resolve(false);
  }

  return ensureLogsDir()
    .then(() => appendFile(filePath, line, 'utf8'))
    .then(() => true)
    .catch(() => false);
}
