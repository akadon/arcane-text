/**
 * Cairn / Into the Odd Story-Mode Auto-Hit Combat, STR Overflow Saves,
 * Exact-Zero Scars Table, and Deprivation Fatigue Slots (Volume 2, Frontier 3.1).
 */

export const SCARS_TABLE = Object.freeze([
  { roll: 1, name: 'Lasting Scar', effect: 'Permanent battle scar; roll 1d6 and if higher than Max HP, replace Max HP.' },
  { roll: 2, name: 'Rattling Blow', effect: 'Disoriented until a short breather; gain +1 Max HP after recovery.' },
  { roll: 3, name: 'Walloped', effect: 'Knocked prone and winded; armor strap frayed.' },
  { roll: 4, name: 'Broken Limb', effect: 'Limb unusable until splinted and rested.' },
  { roll: 5, name: 'Reorienting Head Wound', effect: 'Roll 3d6 WIL; if higher than current WIL, replace it.' },
  { roll: 6, name: 'Near-Death Clarity', effect: 'Survive at the brink; gain permanent grit trait.' },
]);

/**
 * Resolve Cairn auto-hit weapon damage against Hit Protection (HP) and STR.
 */
export function resolveCairnAutoHit(target = {}, damageRoll = 4, { strSaveRoll = 10, scarRoll = 1 } = {}) {
  const armor = Math.max(0, Math.min(3, Number(target.armor || 0)));
  const netDamage = Math.max(0, Math.floor(Number(damageRoll)) - armor);
  const startHp = Math.max(0, Number(target.hp ?? 6));
  const startStr = Math.max(0, Number(target.str ?? 10));

  if (netDamage === 0) {
    return {
      ...target,
      netDamage: 0,
      strOverflow: 0,
      criticalDamage: false,
      scar: null,
      dead: false,
    };
  }

  const remainingHp = startHp - netDamage;
  if (remainingHp > 0) {
    return {
      ...target,
      hp: remainingHp,
      netDamage,
      strOverflow: 0,
      criticalDamage: false,
      scar: null,
      dead: false,
    };
  }

  if (remainingHp === 0) {
    const scar = SCARS_TABLE[(Math.max(1, scarRoll) - 1) % SCARS_TABLE.length];
    return {
      ...target,
      hp: 0,
      netDamage,
      strOverflow: 0,
      criticalDamage: false,
      scar,
      dead: false,
    };
  }

  // Overflow strips STR and forces a roll-under STR save against Critical Damage
  const strOverflow = Math.abs(remainingHp);
  const nextStr = Math.max(0, startStr - strOverflow);
  const dead = nextStr === 0;
  const criticalDamage = !dead && strSaveRoll > nextStr;

  return {
    ...target,
    hp: 0,
    str: nextStr,
    netDamage,
    strOverflow,
    criticalDamage,
    scar: null,
    dead,
  };
}

/**
 * Deprivation inserts Fatigue cards that consume inventory slots.
 */
export function applyDeprivationFatigue(inventory = [], maxSlots = 10, count = 1) {
  const next = [...inventory];
  let added = 0;
  for (let i = 0; i < count; i += 1) {
    next.push({ id: `fatigue_${next.length + 1}`, name: 'Fatigue', kind: 'fatigue', slots: 1 });
    added += 1;
  }
  const usedSlots = next.reduce((sum, item) => sum + Number(item.slots || 1), 0);
  return {
    inventory: next,
    added,
    usedSlots,
    encumbered: usedSlots > maxSlots,
  };
}
