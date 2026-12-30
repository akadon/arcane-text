// Pure world-offer lifecycle model: heard -> offered -> accepted -> fulfilled -> paid (plus declined / expired).
// Locked terms and reward amounts cannot be silently rewritten once accepted, and paid offers never regress.

const VALID_STATUSES = new Set(['heard', 'offered', 'accepted', 'fulfilled', 'paid', 'declined', 'expired']);
const LOCKED_STATUSES = new Set(['accepted', 'fulfilled', 'paid']);
const STATUS_RANK = { heard: 0, offered: 1, accepted: 2, fulfilled: 3, paid: 4 };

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

export function pruneOffers(offers = [], maxTotal = 24) {
  const list = Array.isArray(offers) ? offers.filter(Boolean) : [];
  if (list.length <= maxTotal) return list;
  const activeSet = new Set();
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].status === 'accepted' || list[i].status === 'fulfilled') activeSet.add(i);
  }
  const restBudget = Math.max(0, maxTotal - activeSet.size);
  const restIndices = [];
  for (let i = 0; i < list.length; i += 1) {
    if (!activeSet.has(i)) restIndices.push(i);
  }
  const keepSet = new Set([...activeSet, ...restIndices.slice(-restBudget)]);
  return list.filter((_, i) => keepSet.has(i));
}

export function upsertOffer(offers = [], incoming = {}, turn = 0) {
  if (!incoming || typeof incoming !== 'object') return Array.isArray(offers) ? offers : [];
  const list = Array.isArray(offers) ? offers.slice() : [];
  const hasExplicitId = Boolean(String(incoming.id || '').trim());
  const norm = normalizeOffer(incoming, turn);
  const titleKey = norm.title.toLowerCase();
  let idx = list.findIndex(o => o && o.id === norm.id);
  if (idx < 0 && !hasExplicitId) {
    const matches = list
      .map((o, i) => ({ o, i }))
      .filter(({ o }) => o && String(o.title || '').toLowerCase() === titleKey && (!norm.payer || !o.payer || o.payer.toLowerCase() === norm.payer.toLowerCase()));
    if (matches.length === 1) idx = matches[0].i;
  }
  if (idx < 0) return pruneOffers([...list, norm], 24);

  const prev = list[idx];
  // Never regress a paid offer, expire/decline a locked obligation, or move backward along the monotonic lifecycle.
  if (prev.status === 'paid' && norm.status !== 'paid') return list;
  if (LOCKED_STATUSES.has(prev.status) && (norm.status === 'expired' || norm.status === 'declined')) return list;
  const prevRank = STATUS_RANK[prev.status];
  const nextRank = STATUS_RANK[norm.status];
  if (prevRank !== undefined && nextRank !== undefined && nextRank < prevRank) return list;
  const keepLocked = LOCKED_STATUSES.has(prev.status);
  list[idx] = {
    ...prev,
    payer: keepLocked && prev.payer ? prev.payer : (norm.payer || prev.payer),
    terms: keepLocked && prev.terms ? prev.terms : (norm.terms || prev.terms),
    rewardGold: keepLocked ? prev.rewardGold : (norm.rewardGold || prev.rewardGold),
    advanceGold: keepLocked ? prev.advanceGold : (norm.advanceGold || prev.advanceGold),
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
  const arr = Array.isArray(offers) ? offers.filter(Boolean) : [];
  const active = arr.filter(o => o.status === 'accepted' || o.status === 'fulfilled');
  const others = arr.filter(o => o.status === 'offered' || o.status === 'declined');
  const activeSlice = active.slice(-3);
  const relevant = [...activeSlice, ...others.slice(-Math.max(0, 3 - activeSlice.length))];
  if (!relevant.length) return '';
  return relevant
    .map(o => `${o.title} [${o.status}${o.rewardGold > 0 ? ` · ${o.rewardGold}gp` : ''}]`)
    .join('; ')
    .slice(0, 180);
}
