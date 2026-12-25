import { STOPWORDS, STALLING_PATTERNS, CHECK_ICONS } from './catalog.js';
import { inferCheck } from '../../services/dice-engine';

const normalize = (value, max = 90) => String(value || '')
  .replace(/\s+/g, ' ')
  .replace(/^[\s"'`]+|[\s"'`]+$/g, '')
  .trim()
  .slice(0, max);

const keyFor = (value) => normalize(value, 180).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function stemToken(token) {
  if (token.length <= 4) return token;
  return token
    .replace(/(?:ing|ed|es|ly)$/i, '')
    .replace(/s$/i, '');
}

function contentTokens(text) {
  const words = keyFor(text).split(' ').filter(Boolean);
  const tokens = new Set();
  for (const w of words) {
    if (STOPWORDS.has(w) || w.length < 3) continue;
    tokens.add(stemToken(w));
  }
  return tokens;
}

export function isStallingChoice(text) {
  const clean = normalize(text, 160);
  if (!clean) return true;
  return STALLING_PATTERNS.some(re => re.test(clean));
}

export function isNearDuplicateChoice(a, b) {
  const keyA = keyFor(a);
  const keyB = keyFor(b);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;
  const tokA = contentTokens(keyA);
  const tokB = contentTokens(keyB);
  if (tokA.size === 0 || tokB.size === 0) return false;
  let shared = 0;
  for (const t of tokA) {
    if (tokB.has(t)) shared++;
  }
  const minSize = Math.min(tokA.size, tokB.size);
  const jaccard = shared / (tokA.size + tokB.size - shared);
  // Treat two commands with >= 2 shared core tokens covering >= 65% of the shorter
  // command (or overall Jaccard >= 0.55) as circling the same action.
  return jaccard >= 0.55 || (shared >= 2 && shared / minSize >= 0.65);
}

function normalizeCheck(value, command) {
  const explicit = normalize(value, 32).toLowerCase().replace(/\s+/g, '_');
  if (explicit === 'none' || explicit === 'free') return 'free';
  if (explicit) return explicit;
  return inferCheck(command)?.skill || '';
}

function iconFor(check, fallback = '•') {
  return CHECK_ICONS[check] || fallback;
}

function pushCandidate(target, candidate, seenChecks) {
  if (!candidate?.label || !candidate?.command) return;
  const check = normalizeCheck(candidate.check, candidate.command);
  if (check && seenChecks.has(check)) return;
  target.push({
    icon: candidate.icon || iconFor(check),
    label: normalize(candidate.label, 72),
    command: normalize(candidate.command, 160),
    check,
  });
  if (check) seenChecks.add(check);
}

function textOf(state, narrative) {
  const provided = normalize(narrative, 4000);
  if (provided) return provided;
  const last = [...(state.history || [])].reverse().find(entry => entry?.type === 'narration');
  return normalize(last?.text, 4000);
}

function recentActionStrings(state = {}) {
  return (state.history || [])
    .filter(entry => entry?.type === 'action' && entry?.text)
    .slice(-5)
    .map(entry => String(entry.text).replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim())
    .filter(Boolean);
}

function forbiddenTextPool(state = {}, extra = []) {
  const pool = [];
  for (const choice of (state.actionChoices || [])) {
    if (choice?.command) pool.push(choice.command);
    if (choice?.label) pool.push(choice.label);
  }
  for (const prev of (state.recentChoiceHistory || []).slice(-10)) {
    if (typeof prev === 'string') pool.push(prev);
    else {
      if (prev?.command) pool.push(prev.command);
      if (prev?.label) pool.push(prev.label);
    }
  }
  for (const act of recentActionStrings(state)) {
    pool.push(act);
  }
  for (const item of extra) {
    if (typeof item === 'string') pool.push(item);
    else {
      if (item?.command) pool.push(item.command);
      if (item?.label) pool.push(item.label);
    }
  }
  return pool.filter(Boolean);
}

function matchesForbidden(candidate, pool) {
  const label = candidate?.label || '';
  const command = candidate?.command || '';
  if (!command) return true;
  return pool.some(prev => isNearDuplicateChoice(command, prev) || (label && isNearDuplicateChoice(label, prev)));
}

export {
  recentActionStrings, keyFor, normalize, textOf, pushCandidate,
  forbiddenTextPool, matchesForbidden, normalizeCheck, iconFor,
};
