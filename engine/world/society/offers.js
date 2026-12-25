// Pure world-offer lifecycle model: heard -> offered -> accepted -> fulfilled -> paid (plus declined / expired).
// Locked terms and reward amounts cannot be silently rewritten once accepted, and paid offers never regress.

const VALID_STATUSES = new Set(['heard', 'offered', 'accepted', 'fulfilled', 'paid', 'declined', 'expired']);
const LOCKED_STATUSES = new Set(['accepted', 'fulfilled', 'paid']);

export function normalizeOffer(raw = {}, turn = 0) {
  const title = String(raw.title || raw.name || '').trim().slice(0, 90);
  const id = String(raw.id || title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `offer_t${turn}`).slice(0, 64);
  const status = VALID_STATUSES.has(raw.status) ? raw.status : 'offered';
  const rewardGold = Math.max(0, Math.round(Number(raw.rewardGold ?? raw.reward ?? 0) || 0));
  const advanceGold = Math.max(0, Math.round(Number(raw.advanceGold ?? raw.advance ?? 0) || 0));
  return {
    id,
    title: title || id,
    payer: String(raw.payer || '').trim().slice(0, 60),
    terms: String(raw.terms || raw.detail || '').trim().slice(0, 160),
    rewardGold,
    advanceGold,
    status,
    location: String(raw.location || '').trim().slice(0, 60),
    heardTurn: Number.isFinite(Number(raw.heardTurn)) ? Number(raw.heardTurn) : turn,
    updatedTurn: turn,
    ...(status === 'paid' ? { paidTurn: Number.isFinite(Number(raw.paidTurn)) ? Number(raw.paidTurn) : turn } : {}),
  };
}

export function upsertOffer(offers = [], incoming = {}, turn = 0) {
  if (!incoming || typeof incoming !== 'object') return Array.isArray(offers) ? offers : [];
  const list = Array.isArray(offers) ? offers.slice() : [];
  const norm = normalizeOffer(incoming, turn);
  const titleKey = norm.title.toLowerCase();
  const idx = list.findIndex(o => o && (o.id === norm.id || String(o.title || '').toLowerCase() === titleKey));
  if (idx < 0) return [...list.slice(-23), norm];

  const prev = list[idx];
  // Never regress a paid offer back into open/accepted states.
  if (prev.status === 'paid' && norm.status !== 'paid') return list;
  const keepLocked = LOCKED_STATUSES.has(prev.status);
  list[idx] = {
    ...prev,
    payer: norm.payer || prev.payer,
    terms: keepLocked && prev.terms ? prev.terms : (norm.terms || prev.terms),
    rewardGold: keepLocked && prev.rewardGold > 0 ? prev.rewardGold : (norm.rewardGold || prev.rewardGold),
    advanceGold: keepLocked && prev.advanceGold > 0 ? prev.advanceGold : (norm.advanceGold || prev.advanceGold),
    location: norm.location || prev.location,
    status: norm.status,
    updatedTurn: turn,
    ...(norm.status === 'paid' ? { paidTurn: prev.paidTurn ?? turn } : {}),
  };
  return list;
}

export function transitionOffer(offers = [], needle = '', nextStatus = 'accepted', turn = 0) {
  if (!needle || !VALID_STATUSES.has(nextStatus)) return Array.isArray(offers) ? offers : [];
  const key = String(needle).trim().toLowerCase();
  const list = Array.isArray(offers) ? offers.slice() : [];
  const idx = list.findIndex(o => o && (String(o.id || '').toLowerCase() === key || String(o.title || '').toLowerCase() === key));
  if (idx < 0) return list;
  const prev = list[idx];
  if (prev.status === 'paid') return list;
  if (nextStatus === 'accepted' && !['heard', 'offered'].includes(prev.status)) return list;
  list[idx] = {
    ...prev,
    status: nextStatus,
    updatedTurn: turn,
    ...(nextStatus === 'paid' ? { paidTurn: turn } : {}),
  };
  return list;
}

export function summarizeOffersForPrompt(offers = []) {
  const relevant = (Array.isArray(offers) ? offers : [])
    .filter(o => o && ['offered', 'accepted', 'declined'].includes(o.status))
    .slice(-3);
  if (!relevant.length) return '';
  return relevant
    .map(o => `${o.title} [${o.status}${o.rewardGold > 0 ? ` · ${o.rewardGold}gp` : ''}]`)
    .join('; ')
    .slice(0, 180);
}
