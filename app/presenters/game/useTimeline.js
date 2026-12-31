import { useCallback, useRef } from 'react';
import { requestStory } from '../../../ai/narrator/ai-narrate';
import { stripNarrativeArtifacts } from '../../../ai/index';
import { getLastQualityCue, getLastFactCheck } from '../../../ai/agents/index';
import { applyStatePatch, isPatchCompatibleWithState } from '../../../engine/rules/patch-undo';
import { stopAllTts } from '../../../media/audio/tts-local';
import { clearCampaignCouncilCues } from '../../../ai/agents/registry.js';
import { prepareTurnDraft } from '../../../engine/core/turn-engine';
import { Store } from '../../../media/saves/storage';
import { getStories } from '../../../engine/catalog/gameData';

function useTimeline({
  state, dispatch, stream, lastActionText, setLastActionText,
  setBargainArmed, bargainArmedRef, setTurnNotice, regeneratingRef, streamRef,
  activeDraftRef, turnGenerationRef, inFlightRef, saveGenerationRef, locationsDiscoveredRef,
  prevDayRef, stateRef, images, runDraftTurn, handleCommand,
}) {
  const loadRequestRef = useRef(0);
  const buildRegenBaseState = useCallback((currentState, idx) => {
    const timeline = currentState.patchTimeline || [];
    const lastPatch = timeline[timeline.length - 1];
    if (lastPatch && lastPatch.turn === currentState.turn && isPatchCompatibleWithState(currentState, lastPatch.inverse)) {
      const reverted = applyStatePatch(currentState, lastPatch.inverse);
      return {
        ...reverted,
        patchTimeline: timeline.slice(0, -1),
        undoStack: (currentState.undoStack || []).filter(u => (u?.turn ?? 0) < currentState.turn),
        redoStack: [],
        gameStarted: true,
      };
    }
    if ((currentState.undoStack || []).length > 0) {
      const stack = [...currentState.undoStack];
      const snap = stack.pop();
      if ((snap?.turn ?? currentState.turn) < currentState.turn) {
        return {
          ...currentState,
          ...snap,
          undoStack: stack,
          patchTimeline: timeline.filter(p => (p.turn || 0) <= (snap.turn ?? 0)),
          redoStack: [],
          gameStarted: true,
        };
      }
    }
    return {
      ...currentState,
      history: (currentState.history || []).slice(0, idx),
      turn: Math.max(0, (currentState.turn || 0) - 1),
      patchTimeline: timeline.filter(p => (p.turn || 0) < (currentState.turn || 0)),
      redoStack: [],
      gameStarted: true,
    };
  }, []);

  // Editing changes the action. Plain retry preserves the prior director decision.
  const replayAction = useCallback(async (input, editing) => {
    const command = input?.trim();
    if (!command || state.loading || regeneratingRef.current) return;
    const index = state.history.findLastIndex(entry => entry.type === 'action');
    if (index < 0) {
      if (editing) await handleCommand(command);
      return;
    }
    regeneratingRef.current = true;
    try {
      const prepared = prepareTurnDraft({
        committedState: buildRegenBaseState(state, index),
        command,
        options: { restoreCommand: command, skipDirector: !editing },
      });
      if (!prepared.ok) return;
      if (editing) setLastActionText(command);
      await runDraftTurn(prepared.draft);
    } finally {
      regeneratingRef.current = false;
    }
  }, [state, regeneratingRef, buildRegenBaseState, handleCommand, setLastActionText, runDraftTurn]);

  const handleRewriteProse = useCallback(async () => {
    const lastNarr = [...(state.history || [])].reverse().find(e => e?.type === 'narration');
    if (!lastNarr || state.guidedMode || state.loading || regeneratingRef.current) {
      return replayAction(lastActionText, false);
    }
    const gen = ++turnGenerationRef.current;
    const saveGen = saveGenerationRef.current;
    stopAllTts();
    regeneratingRef.current = true;
    dispatch('SET_LOADING', true);
    try {
      const qualityCue = getLastQualityCue();
      const factCheck = getLastFactCheck();
      const fixNote = factCheck?.severity === 'major' && factCheck.violations?.[0]?.fixHint
        ? ` Continuity fix: ${factCheck.violations[0].fixHint}`
        : qualityCue?.note ? ` Quality note: ${qualityCue.note}` : '';
      const text = await requestStory({
        stream: false,
        max_tokens: 900,
        temperature: 0.75,
        messages: [
          { role: 'system', content: `Rewrite ONLY the wording of this committed RPG scene to be crisper and more vivid. Preserve every fact, speaker, location, dice outcome, and consequence exactly. Plain prose only, no JSON or tags.${fixNote}` },
          { role: 'user', content: lastNarr.text },
        ],
      });
      if (gen !== turnGenerationRef.current || saveGen !== saveGenerationRef.current) return;
      const clean = stripNarrativeArtifacts(text);
      if (clean) dispatch('REPLACE_LAST_NARRATION_TEXT', clean);
      dispatch('SET_TOAST', 'Rewrote prose (no dice or rewards changed)');
    } catch (err) {
      if (gen !== turnGenerationRef.current || saveGen !== saveGenerationRef.current) return;
      dispatch('SET_TOAST', `Rewrite failed: ${err?.message || 'narrator unavailable'}`);
    } finally {
      if (gen === turnGenerationRef.current && saveGen === saveGenerationRef.current) {
        dispatch('SET_LOADING', false);
        setTimeout(() => dispatch('SET_TOAST', null), 2400);
      }
      regeneratingRef.current = false;
    }
  }, [dispatch, lastActionText, regeneratingRef, replayAction, saveGenerationRef, state.guidedMode, state.history, state.loading, turnGenerationRef]);

  const handleRegenerate = useCallback(() => handleRewriteProse(), [handleRewriteProse]);
  const handleEditRegenerate = useCallback(command => replayAction(command, true), [replayAction]);

  const handleUndo = useCallback(() => {
    if ((state.undoStack?.length || 0) === 0 && (state.patchTimeline?.length || 0) === 0) return;
    turnGenerationRef.current += 1;
    inFlightRef.current = false;
    activeDraftRef.current = null;
    if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
    stream.publish('');
    stopAllTts();
    dispatch('POP_UNDO_STATE');
    dispatch('SET_TOAST', 'Undid last turn');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [state.undoStack?.length, state.patchTimeline?.length, activeDraftRef, dispatch, inFlightRef, stream, streamRef, turnGenerationRef]);

  const handleSave = async (slot) => {
    try {
      const saved = await Store.saveAsync(state.username, slot, state, { force: true });
      if (!saved) {
        dispatch('SET_TOAST', 'Save failed: could not write slot.');
        setTimeout(() => dispatch('SET_TOAST', null), 2600);
        return false;
      }
      dispatch('SET_TOAST', `Saved to Slot ${slot}!`);
      setTimeout(() => dispatch('SET_TOAST', null), 2200);
      return true;
    } catch (err) {
      dispatch('SET_TOAST', `Save failed: ${err?.message || 'storage unavailable'}`);
      setTimeout(() => dispatch('SET_TOAST', null), 2800);
      return false;
    }
  };

  const handleLoad = async (slot) => {
    const reqId = ++loadRequestRef.current;
    const generation = saveGenerationRef.current;
    const data = await Store.loadAsync(state.username, slot);
    if (!data || reqId !== loadRequestRef.current || generation !== saveGenerationRef.current || stateRef.current.activeModal !== 'save') return;
    turnGenerationRef.current += 1;
    saveGenerationRef.current += 1;
    inFlightRef.current = false;
    activeDraftRef.current = null;
    stopAllTts();
    clearCampaignCouncilCues();
    setTurnNotice(null);
    stream.publish('');
    images.resetForLoad();
    if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
    const restored = Store.restore(data, getStories());
    locationsDiscoveredRef.current = new Set();
    prevDayRef.current = restored.day || 1;
    bargainArmedRef.current = false;
    setBargainArmed(false);
    restored.gameStarted = true;
    restored.undoStack = [];
    dispatch('RESTORE_STATE', restored);
    dispatch('SET_MODAL', null);
    dispatch('SET_TOAST', 'Loaded!');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };


  return { handleRegenerate, handleEditRegenerate, handleUndo, handleSave, handleLoad };
}

export { useTimeline };
