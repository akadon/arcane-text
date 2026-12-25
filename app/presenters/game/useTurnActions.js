import { useCallback } from 'react';
import { buildSpellPreEvents, prepareTurnDraft } from '../../../engine/core/turn-engine';
import { castSpell, canCastSpell } from '../../../engine/rules/spellbook';
import { rollExpression } from '../../../engine/rules/dice-engine';
import { createSeededRng } from '../../../engine/rules/prng';

function useTurnActions({
  dispatch, stream, setRestoreCommand, setTurnNotice, streamRef,
  activeDraftRef, turnGenerationRef, inFlightRef, stateRef, runDraftTurn,
}) {
  // Stop discards the active draft completely, keeps committed state untouched, and restores the command (§2A)
  const handleStop = useCallback(() => {
    if (!streamRef.current && !inFlightRef.current && !stateRef.current?.loading) return;
    const cancelledDraft = activeDraftRef.current;
    turnGenerationRef.current += 1;
    inFlightRef.current = false;
    activeDraftRef.current = null;
    if (streamRef.current) {
      streamRef.current.abort();
      streamRef.current = null;
    }
    stream.publish('');
    dispatch('SET_LOADING', false);
    if (cancelledDraft?.restoreCommand) {
      setRestoreCommand({ text: cancelledDraft.restoreCommand, nonce: Date.now() });
    }
    setTurnNotice({
      kind: 'cancelled',
      text: 'Generation stopped — no gold, travel, spell slots, or items were spent.',
    });
  }, [activeDraftRef, dispatch, inFlightRef, setRestoreCommand, setTurnNotice, stateRef, stream, streamRef, turnGenerationRef]);

  const handleSpellCast = useCallback(async (spellName, rawCmd, castLevel = null) => {
    const current = stateRef.current;
    const built = buildSpellPreEvents(current, spellName, castLevel, { castSpell, canCastSpell });
    if (!built.ok) {
      setTurnNotice({ kind: 'info', text: built.reason });
      return;
    }
    const prepared = prepareTurnDraft({
      committedState: current,
      command: rawCmd || built.actionCommand,
      options: {
        preEvents: built.preEvents,
        actionDisplay: built.actionDisplay,
        restoreCommand: rawCmd || built.actionCommand,
        spellCast: built.spellCast,
        skipChecks: true,
        skipTravel: true,
        skipStateUpdates: built.skipStateUpdates,
      },
    });
    if (!prepared.ok) {
      setTurnNotice({ kind: 'info', text: prepared.reason || 'Unable to prepare spell turn.' });
      return;
    }
    await runDraftTurn(prepared.draft);
  }, [runDraftTurn, setTurnNotice, stateRef]);

  const handleItemUse = useCallback(async (itemId) => {
    const current = stateRef.current;
    if (current.loading) {
      setTurnNotice({ kind: 'info', text: 'The Game Master is still writing. Wait a moment.' });
      return;
    }
    const item = [...current.inventory, ...Object.values(current.equipment || {})].find(it => it?.id === itemId);
    if (!item) return;
    if (item.requiresAttunement && !current.attunedItems.includes(item.id)) {
      setTurnNotice({ kind: 'info', text: `${item.name} requires attunement first.` });
      return;
    }
    const healEffect = item.effects?.find(e => e.kind === 'healing');
    if (healEffect || item.stats?.healing) {
      const wasDown = (current.character?.hp || 0) <= 0;
      const healing = healEffect
        ? rollExpression(healEffect.dice, createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 127)).total
        : item.stats.healing;
      const hp = Math.min(current.character.maxHp, Math.max(0, current.character.hp) + healing);
      const consumed = item.type === 'consumable' || item.category === 'potion';
      if (wasDown) {
        dispatch('UPDATE_CHARACTER', { hp });
        if (hp > 0) dispatch('REMOVE_CONDITION', 'unconscious');
        if (consumed) dispatch('REMOVE_ITEM', item.id);
        dispatch('ADD_SYSTEM', { text: `Used ${item.name} (+${healing} HP → ${hp}/${current.character.maxHp}).` });
        return;
      }
      const preEvents = [
        { type: 'UPDATE_CHARACTER', payload: { hp } },
        ...(consumed ? [{ type: 'REMOVE_ITEM', payload: item.id }] : []),
        { type: 'ADD_SYSTEM', payload: { text: `Used ${item.name} (+${healing} HP → ${hp}/${current.character.maxHp}).` } },
      ];
      const prepared = prepareTurnDraft({
        committedState: current,
        command: `use ${item.name}`,
        options: {
          preEvents,
          actionDisplay: `Use ${item.name}`,
          restoreCommand: `use ${item.name}`,
          skipChecks: true,
          skipTravel: true,
          skipStateUpdates: true,
        },
      });
      if (prepared.ok) await runDraftTurn(prepared.draft);
      return;
    }
    const prepared = prepareTurnDraft({
      committedState: current,
      command: `use ${item.name}`,
      options: { actionDisplay: `Use ${item.name}`, restoreCommand: `use ${item.name}` },
    });
    if (prepared.ok) await runDraftTurn(prepared.draft);
  }, [dispatch, runDraftTurn, setTurnNotice, stateRef]);


  return { handleStop, handleSpellCast, handleItemUse };
}

export { useTurnActions };
