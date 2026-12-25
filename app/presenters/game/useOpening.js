import { useEffect } from 'react';
import { beginAtMarket } from '../../../engine/core/dock-clerk-adventure';
import { narrate } from '../../../ai/index';
import { markAiSessionOffline } from '../../../ai/routing/ai-config';

function useOpening({
  state, dispatch, setTurnNotice, gmOpeningStartedRef, runStoryWriterRef,
  autoDraftRef, initialNarrationDoneRef, streamRef, turnGenerationRef, inFlightRef,
  stateRef, finalizeDraft,
}) {
  // Opening narration for a fresh open-world arrival in Aurelia Crossing (or instant Guided Opening / GM auto-draft)
  useEffect(() => {
    if (initialNarrationDoneRef.current || !state.gameStarted || state.history.length > 0) return;
    if (state.roleMode === 'gm') {
      if (gmOpeningStartedRef.current) return;
      gmOpeningStartedRef.current = true;
      initialNarrationDoneRef.current = true;
      setTimeout(() => {
        if (
          autoDraftRef.current
          && stateRef.current?.roleMode === 'gm'
          && (stateRef.current?.history?.length || 0) === 0
        ) {
          runStoryWriterRef.current?.('opening', { targetComposer: true });
        }
      }, 0);
      return;
    }
    initialNarrationDoneRef.current = true;
    const snapshot = stateRef.current;
    const openingGeneration = ++turnGenerationRef.current;
    const openingDraft = {
      draftId: `opening_${Date.now().toString(36)}`,
      campaignId: snapshot.campaignId || snapshot.story?.id || 'default',
      turnNumber: 0,
      rngSeed: snapshot.rngSeed || 1337,
      command: '',
      restoreCommand: '',
      actionSpec: null,
      check: null,
      spellCast: null,
      directorEvent: null,
      preResolvedPlayerHit: null,
      resolvedEnemyTurn: null,
      tookEnemyDamage: false,
      hazardTriggered: false,
      locationChanged: false,
      clockClimax: false,
      skipStateUpdates: false,
      committedState: snapshot,
      draftState: snapshot,
      preEvents: [],
    };

    if (snapshot.guidedMode) {
      const guidedOpening = beginAtMarket(snapshot.character, snapshot.resources?.gold);
      finalizeDraft(openingDraft, guidedOpening, openingGeneration, { isOpening: true });
      return;
    }

    inFlightRef.current = true;
    (async () => {
      dispatch('SET_LOADING', true);
      try {
        if (openingGeneration !== turnGenerationRef.current) return;
        const openingRequest = new AbortController();
        streamRef.current = openingRequest;
        const text = await narrate(
          snapshot,
          'Start in Aurelia Crossing. A room and supplies cost more than the hero can spare for the week. Ground this in their actual purse and trade. Show ordinary life and where work is posted. Offer looking for work, asking locals, or exploring independently. No unsolicited approach, job assignment, delivery, item, combat, change or curse. If they later seek work, contrast ordinary wages with an oddly high fee and a believable reason. Let them investigate, negotiate or decline before any journey, ambush or trap.',
          { signal: openingRequest.signal },
        );
        if (openingGeneration !== turnGenerationRef.current) return;
        markAiSessionOffline(false);
        finalizeDraft(openingDraft, text, openingGeneration, { isOpening: true });
      } catch (error) {
        if (openingGeneration !== turnGenerationRef.current) return;
        markAiSessionOffline(true);
        openingDraft.draftState = { ...openingDraft.draftState, guidedMode: true };
        openingDraft.committedState = openingDraft.draftState;
        const offlineOpening = beginAtMarket(snapshot.character, snapshot.resources?.gold);
        finalizeDraft(openingDraft, offlineOpening, openingGeneration, { isOpening: true });
        setTurnNotice({
          kind: 'info',
          text: `${error.message || 'Narrator unavailable.'} The guided mystery is ready offline.`,
        });
      } finally {
        if (openingGeneration === turnGenerationRef.current) {
          streamRef.current = null;
          inFlightRef.current = false;
          dispatch('SET_LOADING', false);
        }
      }
    })();
  }, [autoDraftRef, dispatch, finalizeDraft, gmOpeningStartedRef, inFlightRef, initialNarrationDoneRef, runStoryWriterRef, setTurnNotice, state.gameStarted, state.history.length, state.roleMode, stateRef, streamRef, turnGenerationRef]);

}

export { useOpening };
