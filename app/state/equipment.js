import { getTransformationAcBonus } from '../../engine/world/transformations';

export const baseStats = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

export function itemIsActiveForAC(item, attunedItems) {
  if (!item) return false;
  if (item.identified === false) return false;
  if (item.requiresAttunement && !attunedItems.includes(item.id)) return false;
  return true;
}

export function armorCategory(item) {
  const text = `${item.armorType || ''} ${item.key || ''} ${item.name || ''}`.toLowerCase();
  if (/plate|chain.?mail|ring.?mail|splint/.test(text)) return 'heavy';
  if (/hide|chain.?shirt|scale|breastplate|half.?plate/.test(text)) return 'medium';
  if (/padded|leather|studded/.test(text)) return 'light';
  return 'none';
}

// Armor sets the base AC (DEX capped by category); shields add +2; magic
// bonuses, buffs and revealed curses are added on top. Unknown items and
// unattuned magic items contribute nothing.
export function armorClassWithEquipment(state, equipment, curses = state.curses || [], attunedItems = state.attunedItems || [], buffs = state.buffs || []) {
  let base = 10;
  let dexCap = Infinity;
  let misc = 0;
  let hasBodyArmor = false;

  for (const [slot, item] of Object.entries(equipment || {})) {
    if (!itemIsActiveForAC(item, attunedItems)) continue;
    const shield = item.shield || /shield/i.test(item.name || '') || /shield/i.test(item.key || '') || (slot === 'offhand' && item.category === 'shield');
    if (shield) {
      misc += 2;
      continue;
    }
    const statsArmor = Number(item.stats?.armor || 0);
    const explicitBase = Number(item.armorBase || 0);
    const bodyArmor = slot === 'chest' || slot === 'body' || item.armorBase || (item.type === 'armor' && statsArmor >= 10);
    if (bodyArmor) {
      const candidate = explicitBase || (statsArmor >= 10 ? statsArmor : 0);
      if (candidate > base) {
        base = candidate;
        hasBodyArmor = true;
        const category = armorCategory(item);
        dexCap = category === 'heavy' ? 0 : category === 'medium' ? 2 : Infinity;
      } else if (statsArmor > 0 && !explicitBase) {
        misc += statsArmor;
      }
    } else {
      misc += statsArmor;
    }
    misc += Number(item.acBonus || 0);
  }

  const setArmor = (buffs || []).find(buff => buff.acMode === 'set' && buff.base);
  if (setArmor && !hasBodyArmor) {
    base = Math.max(base, Number(setArmor.base) || 0);
    dexCap = Infinity;
  }

  const dexBonus = Object.values(equipment || {}).reduce((sum, item) => {
    if (!itemIsActiveForAC(item, attunedItems)) return sum;
    return sum + (item.statBonuses || [])
      .filter(bonus => bonus.stat === 'dex')
      .reduce((inner, bonus) => inner + (bonus.value || 0), 0);
  }, 0);
  const dexMod = Math.min(dexCap, Math.floor((((state.character?.stats?.dex || 10) + dexBonus) - 10) / 2));
  const cursePenalty = (curses || []).reduce((sum, curse) =>
    sum + (curse.revealed && curse.effect?.kind === 'ac' ? (curse.effect.value || 0) : 0), 0);
  const buffBonus = (buffs || []).reduce((sum, buff) => sum + (buff.acMode === 'set' ? 0 : (buff.ac || 0)), 0);
  const morphBonus = getTransformationAcBonus(state.character);
  return base + dexMod + misc + cursePenalty + buffBonus + morphBonus;
}

export function curseFromItem(item) {
  const effect = item.curse?.effect;
  return {
    ...(item.curse || {}),
    id: item.curse?.id || `curse_${item.id}`,
    itemId: item.id,
    source: item.name,
    // Passive curses become obvious as soon as they affect AC or bind the item.
    revealed: !!item.curse?.revealed || effect?.kind === 'ac' || effect?.kind === 'binding',
  };
}

export function makeId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
