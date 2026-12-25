import { useEffect } from 'react';
import { getSpellSlotsForLevel } from '../../../engine/rules/class-spells';
import { startingSpells } from '../../../engine/core/hero';

function useSpellSync({ state, dispatch }) {
  // Reconcile legacy saves and level changes without refilling spent slots.
  useEffect(() => {
    if (!state.gameStarted || !state.character.class) return;
    const slots = getSpellSlotsForLevel(state.character.class, state.level);
    if (Object.keys(slots).some(k => (state.spellSlots?.[k]?.max || 0) !== slots[k].max)) {
      for (const [key, slot] of Object.entries(slots)) {
        slot.used = Math.min(slot.max, state.spellSlots?.[key]?.used || 0);
      }
      dispatch('SET_SPELL_SLOTS', slots);
    }
    if (slots.level1.max && !state.knownSpells.length) {
      startingSpells(state.character.class, state.level).forEach(spell => dispatch('ADD_KNOWN_SPELL', spell));
    }
  }, [dispatch, state.gameStarted, state.character.class, state.level, state.knownSpells.length, state.spellSlots]);

}

export { useSpellSync };
