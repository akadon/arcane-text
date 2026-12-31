import { useCallback, useRef } from 'react';
import { ACHIEVEMENTS } from '../../../engine/world/systems';
import { describeCheck } from '../../../engine/rules/dice-engine';
import { commitTurnDraft } from '../../../engine/core/turn-engine';
import { resolveDockClerkGuidedTurn } from '../../../engine/core/dock-clerk-adventure';
import { narrateStream, stripNarrativeArtifacts } from '../../../ai/index';
import { checkServerStatus, isAiSessionOffline, markAiSessionOffline } from '../../../ai/routing/ai-config';
import { getAgentCouncilPrefs, runPreTurnCouncil } from '../../../ai/agents/index';
import { runMemoryScribe, applyScribeOutput } from '../../../ai/agents/memory-scribe.js';
import { buildCompactStateSheet } from '../../../engine/memory/vector-store.js';
import { logTelemetry, buildTurnLogRecord } from '../../../ai/routing/telemetry-client.js';
import { dispatchPostTurnEnrichment } from './postTurnEnrichment.js';

function useTurnRunner({
  dispatch, stream, setRestoreCommand, setBargainArmed, bargainArmedRef,
  setRollDetails, setTurnNotice, streamRef, activeDraftRef, turnGenerationRef,
  saveGenerationRef, inFlightRef, stateRef, images,
}) {
  const lastPaintedKeyRef = useRef('');
  const checkAchievement = useCallback((id) => {
    const ach = ACHIEVEMENTS[id];
    if (ach) {
      dispatch('UNLOCK_ACHIEVEMENT', ach);
      setTimeout(() => dispatch('SET_TOAST', null), 2400);
    }
  }, [dispatch]);

  const checkCodexMilestone = useCallback((codex) => {
    const c = codex || stateRef.current.codex || {};
    const total = (c.npcs?.length || 0) + (c.locations?.length || 0) + (c.factions?.length || 0) + (c.terms?.length || 0);
    if (total >= 20) checkAchievement('lorekeeper');
  }, [checkAchievement, stateRef]);

  const pushRoll = useCallback((roll, label) => {
    const entry = {
      ...roll,
      label: label || roll.label || roll.kind || 'roll',
      at: new Date().toISOString(),
      detail: roll.detail || describeCheck(roll),
    };
    dispatch('ADD_DICE_ROLL', entry);
    dispatch('ADD_SYSTEM', { text: `🎲 ${entry.detail}` });
    setRollDetails({
      check: entry.label,
      roll: entry.natural ?? entry.total,
      modifier: entry.modifier ?? 0,
      dc: entry.dc,
      result: entry.success === true ? 'success' : entry.success === false ? 'failure' : '',
    });
    setTimeout(() => setRollDetails(null), 8000);
    return entry;
  }, [dispatch, setRollDetails]);

  // Atomically commit a validated reply against its isolated turn draft (§2A)
  const finalizeDraft = useCallback((draft, rawReply, generation, { isOpening = false } = {}) => {
    const result = commitTurnDraft({ draft, rawReply, options: { isOpening } });
    activeDraftRef.current = null;
    inFlightRef.current = false;
    stream.publish('');
    setTurnNotice(null);
    bargainArmedRef.current = false;
    setBargainArmed(false);

    dispatch('COMMIT_TURN_STATE', { state: { ...result.committedState, loading: false } });
    const turnLog = buildTurnLogRecord({ draft, result });
    logTelemetry('turns', turnLog);
    if ((turnLog.slopIssues?.length || 0) >= 2) {
      logTelemetry('issues', { kind: 'prose_slop', level: 'warn', turn: turnLog.turn, issues: turnLog.slopIssues });
    }
    if (result.rollDetails) {
      setRollDetails(result.rollDetails);
      setTimeout(() => setRollDetails(null), 8000);
    }
    if (result.formChanged && result.committedState.character?.form) {
      dispatch('SET_TOAST', `Form shifted: ${result.committedState.character.form} — repainting portrait`);
      setTimeout(() => dispatch('SET_TOAST', null), 4000);
    }
    for (const achId of (result.unlockedAchievements || [])) {
      checkAchievement(achId);
    }
    checkCodexMilestone(result.committedState.codex);

    if (!isOpening && !result.committedState.guidedMode) {
      const saveGen = saveGenerationRef?.current ?? 0;
      const branchId = result.committedState.activeBranchId || 'main';
      const isStillCurrent = () => (
        generation === turnGenerationRef.current
        && saveGen === (saveGenerationRef?.current ?? 0)
        && branchId === (stateRef.current?.activeBranchId || 'main')
      );
      const turnNumber = result.committedState.turn || 0;
      const paintKey = `${turnNumber}:${generation}`;
      const paintWithMeta = (art) => {
        if (!isStillCurrent()) return;
        // Strict 1-render-per-(turn, generation) dedupe so a turn never overwrites itself,
        // while Undo/Regenerate (which bumps generation) always paints cleanly.
        if (lastPaintedKeyRef.current === paintKey) return;
        lastPaintedKeyRef.current = paintKey;
        const imageTags = art?.imageTags || result.imageTags;
        const imageMode = art?.imageMode || result.imageMode;
        const imageNegTags = art?.imageNegTags ?? result.imageNegTags;
        const imageChanged = typeof art?.shouldIllustrate === 'boolean' ? art.shouldIllustrate : result.imageChanged;
        if (art?.imageTags) {
          dispatch('UPDATE_LAST_NARRATION_IMAGE_TAGS', { imageTags, imageMode, imageNegTags });
        }
        try {
          images.autoIllustrate(
            result.cleanProse,
            stateRef.current || result.committedState,
            generation,
            (stateRef.current?.character?.form || result.committedState.character?.form || ''),
            {
              locationChanged: result.locationChanged,
              formChanged: result.formChanged,
              clockClimax: result.clockClimax,
              imageTags,
              imageMode,
              imageChanged,
              imageNegTags,
              cameraShot: art?.cameraShot || '',
              expression: art?.expression || '',
              lighting: art?.lighting || '',
            },
          );
        } catch { /* ignore */ }
      };

      const hasNarratorChoices = (result.committedState.actionChoices?.length || 0) >= 3;
      const hasNarratorImgTags = Boolean(result.imageTags && String(result.imageTags).trim().length >= 8);
      const { recalled } = buildCompactStateSheet(result.committedState, draft.command || '');

      if (hasNarratorImgTags && !getAgentCouncilPrefs().enabled) {
        paintWithMeta(null);
      }

      // Always run the fast Post-Turn AI Memory Scribe asynchronously to keep KV state,
      // Vector DB, 100% AI choices, and clean imageTags in sync with the main text.
      runMemoryScribe(result.committedState, {
        command: draft.command || '',
        prose: result.cleanProse || '',
        needChoices: !hasNarratorChoices,
        needImageTags: !hasNarratorImgTags,
      }).then((scribeRes) => {
        if (!isStillCurrent()) return;
        if (scribeRes) {
          applyScribeOutput(stateRef.current || result.committedState, scribeRes, dispatch, {
            applyChoices: !hasNarratorChoices,
            recalled,
          });
          if (!hasNarratorImgTags) {
            paintWithMeta(scribeRes.imageTags ? { imageTags: scribeRes.imageTags } : null);
          }
        } else if (!hasNarratorImgTags) {
          paintWithMeta(null);
        }
      }).catch(() => {
        if (isStillCurrent() && !hasNarratorImgTags) paintWithMeta(null);
      });

      if (getAgentCouncilPrefs().enabled) {
        dispatchPostTurnEnrichment({
          draft, result, dispatch, setTurnNotice, stateRef, isStillCurrent, paintWithMeta,
        });
      }
    }
    return result;
  }, [activeDraftRef, bargainArmedRef, checkAchievement, checkCodexMilestone, dispatch, images, inFlightRef, saveGenerationRef, setBargainArmed, setRollDetails, setTurnNotice, stateRef, stream, turnGenerationRef]);

  // Run an isolated draft turn against Guided Mode or the hosted GM stream (§2A)
  const runDraftTurn = useCallback(async (draft) => {
    const generation = ++turnGenerationRef.current;
    inFlightRef.current = true;
    activeDraftRef.current = draft;
    setTurnNotice(null);
    stream.publish('');
    dispatch('SET_LOADING', true);

    // Offline-ready Guided Mode resolves cleanly without contacting the LLM.
    // If the player types freeform custom text while an AI narrator IS online, seamlessly upgrade out of Guided Mode.
    if (draft.committedState?.guidedMode) {
      let stayGuided = true;
      if (!draft.fromChoice && !isAiSessionOffline()) {
        const status = await checkServerStatus().catch(() => null);
        if (generation !== turnGenerationRef.current) return;
        if (status?.configured) {
          stayGuided = false;
          draft.draftState = { ...draft.draftState, guidedMode: false };
          draft.committedState = { ...draft.committedState, guidedMode: false };
          dispatch('SET_GUIDED_MODE', false);
          dispatch('SET_TOAST', 'Switched to AI Narrator');
          setTimeout(() => dispatch('SET_TOAST', null), 2200);
        } else {
          markAiSessionOffline(true);
        }
      }
      if (stayGuided) {
        const guidedReply = resolveDockClerkGuidedTurn(draft);
        if (generation !== turnGenerationRef.current) return;
        finalizeDraft(draft, guidedReply, generation);
        return;
      }
    }

    let resolveDone;
    const donePromise = new Promise(resolve => { resolveDone = resolve; });
    let sawFirstChunk = false;
    const slowTimer = setTimeout(() => {
      if (generation !== turnGenerationRef.current || sawFirstChunk) return;
      setTurnNotice({
        kind: 'slow',
        text: 'The narrator is taking a moment… Keep waiting or take a quick local outcome.',
        draft,
      });
    }, 12000);

    const clearSlowTimer = () => {
      clearTimeout(slowTimer);
    };

    const turnAbort = new AbortController();
    streamRef.current = { abort: () => turnAbort.abort() };

    let agentBriefs = null;
    if (getAgentCouncilPrefs().enabled) {
      agentBriefs = await runPreTurnCouncil(draft.draftState, draft.command, {
        signal: turnAbort.signal,
        timeoutMs: 5200,
        spellCast: draft.spellCast,
      }).catch(() => null);
      if (generation !== turnGenerationRef.current) {
        clearSlowTimer();
        return;
      }
      if (turnAbort.signal.aborted) {
        clearSlowTimer();
        streamRef.current = null;
        inFlightRef.current = false;
        activeDraftRef.current = null;
        dispatch('SET_LOADING', false);
        if (draft?.restoreCommand) {
          setRestoreCommand({ text: draft.restoreCommand, nonce: Date.now() });
          setTurnNotice({ kind: 'cancelled', text: 'Generation stopped — no gold, travel, spell slots, or items were spent.' });
        }
        return;
      }
      if (agentBriefs?.results) draft._agentPreResults = agentBriefs.results;
      if (agentBriefs?.results?.intent?.clarificationNeeded && agentBriefs.results.intent.clarificationQuestion && !draft.skipClarification) {
        clearSlowTimer();
        streamRef.current = null;
        inFlightRef.current = false;
        activeDraftRef.current = null;
        dispatch('SET_LOADING', false);
        if (draft.restoreCommand) setRestoreCommand({ text: draft.restoreCommand, nonce: Date.now() });
        setTurnNotice({
          kind: 'clarify',
          text: String(agentBriefs.results.intent.clarificationQuestion).slice(0, 220),
          draft: { ...draft, skipClarification: true },
        });
        return;
      }
    }

    const request = narrateStream(draft.draftState, draft.command, {
      check: draft.check,
      spellCast: draft.spellCast,
      directorEvent: draft.directorEvent,
      actionSpec: draft.actionSpec,
      preResolvedPlayerHit: draft.preResolvedPlayerHit,
      resolvedEnemyTurn: draft.resolvedEnemyTurn,
      agentBriefs,
      onChunk(_chunk, fullText) {
        if (generation !== turnGenerationRef.current) return;
        if (!sawFirstChunk && fullText) {
          sawFirstChunk = true;
          clearSlowTimer();
          setTurnNotice(prev => (prev?.kind === 'slow' ? null : prev));
        }
        stream.publish(stripNarrativeArtifacts(fullText));
      },
      onDone(fullText) {
        clearSlowTimer();
        if (generation !== turnGenerationRef.current) { resolveDone(); return; }
        streamRef.current = null;
        stream.publish('');
        if (!fullText || !fullText.trim()) {
          inFlightRef.current = false;
          activeDraftRef.current = null;
          dispatch('SET_LOADING', false);
          logTelemetry('issues', { kind: 'turn_empty_reply', level: 'error', command: draft?.command || '', turn: draft?.committedState?.turn || 0 });
          setTurnNotice({
            kind: 'error',
            text: 'The Game Master returned an empty reply — no state was changed.',
            draft,
          });
          resolveDone();
          return;
        }
        finalizeDraft(draft, fullText, generation);
        resolveDone();
      },
      onError(err) {
        clearSlowTimer();
        if (generation !== turnGenerationRef.current) { resolveDone(); return; }
        streamRef.current = null;
        stream.publish('');
        inFlightRef.current = false;
        activeDraftRef.current = null;
        dispatch('SET_LOADING', false);
        const code = err?.code || '';
        const msg = err?.message || 'unknown error';
        if (code !== 'aborted') {
          logTelemetry('issues', { kind: 'turn_error', level: 'error', code, message: msg, command: draft?.command || '', turn: draft?.committedState?.turn || 0 });
        }
        if (code === 'aborted' || msg.includes('stopped before any response') || msg.includes('stopped by the player')) {
          if (draft?.restoreCommand) {
            setRestoreCommand({ text: draft.restoreCommand, nonce: Date.now() });
          }
          setTurnNotice({
            kind: 'cancelled',
            text: 'Generation stopped — no gold, travel, spell slots, or items were spent.',
          });
        } else if (code === 'timeout' || code === 'network' || msg.includes('timed out') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
          setTurnNotice({
            kind: 'error',
            text: 'Connection interrupted. Retry with the same dice or choose a quick local outcome.',
            draft,
          });
        } else {
          setTurnNotice({
            kind: 'error',
            text: `Game Master error: ${msg} — your turn was not spent.`,
            draft,
          });
        }
        resolveDone();
      },
    });

    streamRef.current = request;
    return donePromise;
  }, [activeDraftRef, dispatch, finalizeDraft, inFlightRef, setRestoreCommand, setTurnNotice, stream, streamRef, turnGenerationRef]);


  return { checkAchievement, pushRoll, finalizeDraft, runDraftTurn };
}

export { useTurnRunner };
