// Only typed game facts may cross the utility boundary. Reapply this projection
// on the server, including for clients with old saves or custom items.
const types = ['weapon', 'armor', 'consumable', 'quest', 'misc'];
const slots = ['mainhand', 'offhand', 'head', 'chest', 'body', 'feet', 'hands', 'neck', 'ring', 'back', 'none'];
const rarities = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];

function bounded(value, max = 9999) {
  return Number.isInteger(value) ? Math.min(max, Math.max(0, value)) : 0;
}

function gearFacts(item) {
  if (item?.identified === false || item?.type === 'unknown') return { type: 'unknown' };
  const entry = {
    type: types.includes(item?.type) ? item.type : 'misc',
    equipped: item?.equipped === true,
  };
  if (slots.includes(item?.slot)) entry.slot = item.slot;
  if (rarities.includes(item?.rarity)) entry.rarity = item.rarity;
  if (item?.requiresAttunement === true) {
    entry.requiresAttunement = true;
    entry.attuned = item.attuned === true;
  }
  if (typeof item?.damageDie === 'string' && /^\d{1,2}d\d{1,2}$/.test(item.damageDie)) {
    entry.damageDie = item.damageDie;
  }
  for (const key of ['damage', 'armor', 'healing']) {
    const value = bounded(item?.stats?.[key], 999);
    if (value) entry.stats = { ...entry.stats, [key]: value };
  }
  return entry;
}

export const MAX_REVIEW_ITEMS = 48;

export function gearSnapshot(input) {
  const maxHp = bounded(input?.maxHp);
  const items = Array.isArray(input?.items) ? input.items.slice(0, MAX_REVIEW_ITEMS) : [];
  return {
    hp: bounded(input?.hp, maxHp), maxHp,
    inCombat: input?.inCombat === true,
    items: items.map(gearFacts),
  };
}

// A number refers only to the current snapshot. Never apply an AI-supplied
// item ID, action or state delta to the game.
export function parseGearReview(content, size) {
  const raw = String(content || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  let result;
  try { result = JSON.parse(raw.slice(first, last + 1)); } catch { return null; }
  if (!Number.isInteger(result?.item) || result.item < 1 || result.item > size ||
      typeof result.advice !== 'string' || !result.advice.trim() || result.advice.length > 420) return null;
  return { index: result.item - 1, advice: result.advice.trim() };
}
