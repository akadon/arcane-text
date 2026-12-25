import { useCallback } from 'react';
import { ACHIEVEMENTS } from '../../../engine/world/systems';
import { describeCheck } from '../../../engine/rules/dice-engine';
import { commitTurnDraft } from '../../../engine/core/turn-engine';
import { resolveDockClerkGuidedTurn } from '../../../engine/core/dock-clerk-adventure';
import { narrateStream, stripNarrativeArtifacts } from '../../../ai/index';
import { checkServerStatus, isAiSessionOffline, markAiSessionOffline } from '../../../ai/routing/ai-config';
import {
  getAgentCouncilPrefs,
  runPreTurnCouncil,
  runPostTurnCouncil,
  buildContinuityPatch,
  buildRelationshipPatch,
  buildBodyIdentityPatch,
  buildCartographerPatch,
  buildLootAuditPatch,
  buildFactionDiplomatPatch,
  buildQuestDetectivePatch,
  buildAtmospherePatch,
  buildCompanionPatch,
  buildPersonaAgendaPatch,
  buildExtractionVerifierPatch,
  buildVowGoalPatch,
  buildClockTensionPatch,
  buildVisualContinuityPatch,
  buildCodexLorePatch,
  buildOffscreenAgendaPatch,
} from '../../../ai/agents/index';

function useTurnRunner({
  dispatch, stream, setRestoreCommand, setBargainArmed, bargainArmedRef,
  setRollDetails, setTurnNotice, streamRef, activeDraftRef, turnGenerationRef,
  saveGenerationRef, inFlightRef, stateRef, images,
}) {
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
      const paintWithMeta = (art) => {
        if (!isStillCurrent()) return;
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
            result.committedState,
            generation,
            result.committedState.character?.form || '',
            {
              locationChanged: result.locationChanged,
              formChanged: result.formChanged,
              clockClimax: result.clockClimax,
              imageTags,
              imageMode,
              imageChanged,
              imageNegTags,
            },
          );
        } catch { /* ignore */ }
      };

      if (getAgentCouncilPrefs().enabled) {
        if (draft._agentPreResults?.companion) {
          const cPatch = buildCompanionPatch(draft._agentPreResults.companion);
          if (cPatch) dispatch('APPLY_AGENT_ENRICHMENT', cPatch);
        }
        if (Array.isArray(draft._agentPreResults?.personas) && draft._agentPreResults.personas.length) {
          const pPatch = buildPersonaAgendaPatch(draft._agentPreResults.personas);
          if (pPatch) dispatch('APPLY_AGENT_ENRICHMENT', pPatch);
        }
        const beforeNpcSet = new Set((draft.committedState?.codex?.npcs || []).map(n => String(n?.name || '').toLowerCase()));
        const turnNpcNamesAdded = (result.committedState.codex?.npcs || [])
          .filter(n => n?.name && !beforeNpcSet.has(String(n.name).toLowerCase()))
          .map(n => n.name);
        const beforeItemIds = new Set((draft.committedState?.inventory || []).map(i => i?.id).filter(Boolean));
        const turnItemsAdded = (result.committedState.inventory || []).filter(i => i?.id && !beforeItemIds.has(i.id));

        runPostTurnCouncil(result.committedState, {
          command: draft.command,
          prose: result.cleanProse,
          locationChanged: result.locationChanged,
          dayChanged: (result.committedState.day || 1) !== (draft.committedState.day || 1),
          formChanged: result.formChanged,
          clockClimax: result.clockClimax,
          turnItemsAdded,
          lowConfidenceSpans: result.extractionReport?.lowConfidenceSpans || [],
          narratorImageTags: result.imageTags,
          narratorImageMode: result.imageMode,
          narratorImageNegTags: result.imageNegTags,
          narratorImageChanged: result.imageChanged,
          baselineChoices: result.committedState.actionChoices,
        }, {
          onArtReady: paintWithMeta,
          onContinuityReady(audit) {
            if (!isStillCurrent()) return;
            const patch = buildContinuityPatch(stateRef.current, audit, { turnNpcNamesAdded });
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onExtractionVerifyReady(verified) {
            if (!isStillCurrent()) return;
            const patch = buildExtractionVerifierPatch(stateRef.current, verified, { turnNpcNamesAdded });
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onRelationshipReady(rel) {
            if (!isStillCurrent()) return;
            const patch = buildRelationshipPatch(stateRef.current, rel);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onBodyReady(body) {
            if (!isStillCurrent()) return;
            const patch = buildBodyIdentityPatch(body);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onCartographerReady(cart) {
            if (!isStillCurrent()) return;
            const patch = buildCartographerPatch(cart);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onLootAuditReady(loot) {
            if (!isStillCurrent()) return;
            const patch = buildLootAuditPatch(stateRef.current, loot, { turnItemsAdded });
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onQuestDetectiveReady(qData) {
            if (!isStillCurrent()) return;
            const patch = buildQuestDetectivePatch(stateRef.current, qData);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onAtmosphereReady(atmo) {
            if (!isStillCurrent()) return;
            const patch = buildAtmospherePatch(atmo);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
            if (atmo?.ambientTrack && typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('arcane-ambient-hint', { detail: { track: atmo.ambientTrack } }));
            }
          },
          onFactionDiplomatReady(fac) {
            if (!isStillCurrent()) return;
            const patch = buildFactionDiplomatPatch(stateRef.current, fac);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onFactCheckReady(report) {
            if (!isStillCurrent()) return;
            if (report?.severity === 'major' && report.violations?.[0]?.detail) {
              setTurnNotice({
                kind: 'continuity',
                text: `Continuity slip: ${String(report.violations[0].detail).slice(0, 120)}`,
              });
            }
          },
          onVisualContinuityReady(vis) {
            if (!isStillCurrent()) return;
            const patch = buildVisualContinuityPatch(vis);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onVowGoalReady(vowData) {
            if (!isStillCurrent()) return;
            const patch = buildVowGoalPatch(stateRef.current, vowData);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onClockTensionReady(clkData) {
            if (!isStillCurrent()) return;
            const patch = buildClockTensionPatch(stateRef.current, clkData, { command: draft.command });
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onCodexLoreReady(loreData) {
            if (!isStillCurrent()) return;
            const patch = buildCodexLorePatch(stateRef.current, loreData);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onNpcAgendaSimReady(simList) {
            if (!isStillCurrent()) return;
            const patch = buildOffscreenAgendaPatch(stateRef.current, simList);
            if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
          },
          onChoicesReady(choiceRes) {
            if (!isStillCurrent()) return;
            if (choiceRes?.upgrade && choiceRes.choices?.length >= 3) {
              dispatch('SET_ACTION_CHOICES', choiceRes.choices);
            }
          },
          onSpeechPlanReady(voiceRes) {
            if (!isStillCurrent()) return;
            if (Array.isArray(voiceRes?.segments) && voiceRes.segments.length > 0) {
              dispatch('UPDATE_LAST_NARRATION_SPEECH_PLAN', voiceRes.segments);
            }
          },
          onWorldSimReady(simRes) {
            if (!isStillCurrent()) return;
            if (simRes?.rumor) {
              dispatch('APPLY_AGENT_ENRICHMENT', {
                worldRumor: { name: simRes.sourceFaction || simRes.location || 'World Rumor', description: simRes.rumor },
              });
            }
          },
          onChroniclerReady(chron) {
            if (!isStillCurrent()) return;
            if (chron?.recap) dispatch('SET_SESSION_RECAP', chron.recap);
          },
        }).catch(() => {});
      } else {
        paintWithMeta(null);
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
      if (generation !== turnGenerationRef.current || turnAbort.signal.aborted) {
        clearSlowTimer();
        streamRef.current = null;
        inFlightRef.current = false;
        activeDraftRef.current = null;
        dispatch('SET_LOADING', false);
        if (turnAbort.signal.aborted && draft?.restoreCommand) {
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
