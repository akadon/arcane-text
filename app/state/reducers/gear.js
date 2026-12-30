import { armorClassWithEquipment, curseFromItem } from '../equipment.js';

function findBindingCurse(state, item) {
  if (!item) return null;
  const fromState = (state.curses || []).find(c => c.itemId === item.id && !c.removed && c.effect?.kind === 'binding');
  if (fromState) return fromState;
  if (item.curse && !item.curse.removed && item.curse.effect?.kind === 'binding') return item.curse;
  return null;
}

function revealBindingOnSlot(state, slot, item, bindingCurse) {
  const hasStateCurse = (state.curses || []).some(c => c.itemId === item.id && !c.removed && c.effect?.kind === 'binding');
  const alreadyRevealed = hasStateCurse
    ? Boolean((state.curses || []).find(c => c.itemId === item.id && !c.removed && c.effect?.kind === 'binding')?.revealed)
    : Boolean(item.curse?.revealed);
  if (alreadyRevealed && hasStateCurse) return state;
  const revealedItem = item.curse ? { ...item, curse: { ...item.curse, revealed: true } } : item;
  const curses = hasStateCurse
    ? (state.curses || []).map(c => (c.itemId === item.id && !c.removed && c.effect?.kind === 'binding' ? { ...c, revealed: true } : c))
    : [...(state.curses || []), curseFromItem({ ...revealedItem, curse: { ...bindingCurse, revealed: true } })];
  return {
    ...state,
    curses,
    equipment: { ...state.equipment, [slot]: revealedItem },
  };
}

function gearReducer(state, action) {
  switch (action.type) {
    case 'ADD_ITEM': {
      const item = action.payload;
      if (state.inventory.find(i => i.id === item.id)) return state;
      return { ...state, inventory: [...state.inventory, item] };
    }

    case 'UPDATE_ITEM': {
      const item = action.payload;
      if (!item?.id) return state;
      const update = (it) => (it?.id === item.id ? { ...it, ...item } : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment || {}).map(([slot, it]) => [slot, update(it)]));
      const inventory = state.inventory.map(update);
      return {
        ...state,
        inventory,
        equipment,
        armorClass: armorClassWithEquipment(state, equipment, state.curses, state.attunedItems, state.buffs),
      };
    }

    case 'USE_ITEM_CHARGE': {
      const { itemId, amount = 1 } = action.payload || {};
      const spend = (it) => {
        if (!it || it.id !== itemId || !it.charges) return it;
        return { ...it, charges: { ...it.charges, used: Math.min(it.charges.max, (it.charges.used || 0) + amount) } };
      };
      return {
        ...state,
        inventory: state.inventory.map(spend),
        equipment: Object.fromEntries(Object.entries(state.equipment || {}).map(([slot, it]) => [slot, spend(it)])),
      };
    }

    case 'REMOVE_ITEM': {
      const itemId = action.payload;
      const equippedEntry = Object.entries(state.equipment || {}).find(([, item]) => item?.id === itemId);
      if (equippedEntry) {
        const [eqSlot, eqItem] = equippedEntry;
        const bound = findBindingCurse(state, eqItem);
        if (bound) return revealBindingOnSlot(state, eqSlot, eqItem, bound);
      }
      const removedItem = state.inventory.find(i => i.id === itemId) || equippedEntry?.[1] || null;
      const nextEquipment = Object.fromEntries(
        Object.entries(state.equipment || {}).filter(([, item]) => item?.id !== itemId)
      );
      const nextAttuned = (state.attunedItems || []).filter(id => id !== itemId);
      const nextCurses = (state.curses || [])
        .map(c => {
          if (c.itemId !== itemId) return c;
          if (c.effect?.kind === 'binding') return null;
          return { ...c, itemId: null, originItemName: removedItem?.name || c.originItemName || 'lost item', itemRemoved: true };
        })
        .filter(Boolean);
      return {
        ...state,
        inventory: state.inventory.filter(i => i.id !== itemId),
        equipment: nextEquipment,
        attunedItems: nextAttuned,
        curses: nextCurses,
        armorClass: armorClassWithEquipment(state, nextEquipment, nextCurses, nextAttuned, state.buffs),
      };
    }

    case 'EQUIP_ITEM': {
      const { slot, itemId } = action.payload;
      const item = state.inventory.find(i => i.id === itemId);
      if (!item) return state;
      const oldEquipped = state.equipment[slot];
      const oldBinding = findBindingCurse(state, oldEquipped);
      if (oldBinding) {
        return revealBindingOnSlot(state, slot, oldEquipped, oldBinding);
      }
      // Cursed gear binds to the wearer the moment it is equipped.
      const equippedItem = item.curse && !item.curse.removed && !item.requiresAttunement
        ? { ...item, curse: { ...item.curse, revealed: true } }
        : item;
      const newInv = state.inventory.filter(i => i.id !== itemId);
      if (oldEquipped) newInv.push(oldEquipped);
      const equipment = { ...state.equipment, [slot]: equippedItem };
      const curses = (equippedItem.curse && !equippedItem.curse.removed && !state.curses.some(c => c.itemId === item.id && !c.removed))
        ? [...state.curses, curseFromItem(equippedItem)]
        : state.curses;
      return {
        ...state,
        inventory: newInv,
        equipment,
        curses,
        armorClass: armorClassWithEquipment(state, equipment, curses, state.attunedItems, state.buffs),
      };
    }

    case 'UNEQUIP_ITEM': {
      const slot = action.payload;
      const item = state.equipment[slot];
      if (!item) return state;
      const bound = findBindingCurse(state, item);
      if (bound) return revealBindingOnSlot(state, slot, item, bound);
      const newEquip = { ...state.equipment };
      delete newEquip[slot];
      return {
        ...state,
        inventory: [...state.inventory, item],
        equipment: newEquip,
        armorClass: armorClassWithEquipment(state, newEquip, state.curses, state.attunedItems, state.buffs),
      };
    }

    case 'ATTUNE_ITEM': {
      const itemId = action.payload?.itemId || action.payload;
      const item = state.inventory.find(i => i.id === itemId) || Object.values(state.equipment).find(i => i?.id === itemId);
      if (!item || !item.requiresAttunement || state.attunedItems.includes(itemId)) return state;
      if (state.attunedItems.length >= 3) return state;
      const attunedItems = [...state.attunedItems, itemId];
      const curses = (item.curse && !item.curse.removed && !state.curses.some(c => c.itemId === item.id && !c.removed))
        ? [...state.curses, curseFromItem({ ...item, curse: { ...item.curse, revealed: true } })]
        : state.curses;
      return {
        ...state,
        attunedItems,
        curses,
        equipment: Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, it?.id === itemId ? { ...it, attuned: true, identified: true } : it])),
        inventory: state.inventory.map(it => it.id === itemId ? { ...it, attuned: true, identified: true } : it),
        armorClass: armorClassWithEquipment(state, state.equipment, curses, attunedItems, state.buffs),
      };
    }

    case 'UNATTUNE_ITEM': {
      const itemId = action.payload?.itemId || action.payload;
      const bound = state.curses.some(c => c.itemId === itemId && !c.removed && c.effect?.kind === 'binding');
      if (bound) return state;
      if (!state.attunedItems.includes(itemId)) return state;
      const attunedItems = state.attunedItems.filter(id => id !== itemId);
      return {
        ...state,
        attunedItems,
        equipment: Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, it?.id === itemId ? { ...it, attuned: false } : it])),
        inventory: state.inventory.map(it => it.id === itemId ? { ...it, attuned: false } : it),
        armorClass: armorClassWithEquipment(state, state.equipment, state.curses, attunedItems, state.buffs),
      };
    }

    case 'ADD_CURSE': {
      const curse = action.payload;
      if (!curse || state.curses.some(c => c.id === curse.id && c.itemId === curse.itemId && !c.removed)) return state;
      const curses = [...state.curses, {
        revealed: false,
        ...curse,
        id: curse.id || `curse_${Date.now().toString(36)}`,
      }];
      const markItem = (it) => (it?.curse ? { ...it, curse: { ...it.curse } } : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, markItem(it)]));
      const inventory = state.inventory.map(markItem);
      return {
        ...state,
        curses,
        equipment,
        inventory,
        armorClass: armorClassWithEquipment(state, equipment, curses, state.attunedItems, state.buffs),
      };
    }

    case 'REVEAL_CURSE': {
      const curseId = action.payload?.id || action.payload;
      const curses = state.curses.map(c => (c.id === curseId ? { ...c, revealed: true } : c));
      return {
        ...state,
        curses,
        armorClass: armorClassWithEquipment(state, state.equipment, curses, state.attunedItems, state.buffs),
      };
    }

    case 'REMOVE_CURSE': {
      const curseId = action.payload?.id || action.payload;
      const target = state.curses.find(c => c.id === curseId && !c.removed);
      if (!target) return state;
      const curses = state.curses.filter(c => c.id !== curseId);
      const clearItem = (it) => (it?.id === target.itemId
        ? { ...it, curse: { ...it.curse, removed: true }, attuned: false }
        : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, clearItem(it)]));
      const inventory = state.inventory.map(clearItem);
      const attunedItems = state.attunedItems.filter(id => id !== target.itemId);
      return {
        ...state,
        curses,
        equipment,
        inventory,
        attunedItems,
        armorClass: armorClassWithEquipment(state, equipment, curses, attunedItems, state.buffs),
      };
    }

    case 'CLEAR_CURSES': {
      const curses = [];
      const clearItem = (it) => (it?.curse ? { ...it, curse: { ...it.curse, removed: true }, attuned: false } : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, clearItem(it)]));
      const inventory = state.inventory.map(clearItem);
      return {
        ...state,
        curses,
        equipment,
        inventory,
        attunedItems: [],
        armorClass: armorClassWithEquipment(state, equipment, curses, [], state.buffs),
      };
    }

    default:
      return undefined;
  }
}

export { gearReducer };
