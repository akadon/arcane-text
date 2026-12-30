import { useEffect, useCallback } from 'react';
import { requestStoryWriterStream, buildOfflineStoryWriterDraft, requestAiPlayerStream, parseAiPlayerReply } from '../../../ai/gm/gm-mode';
import { runGmCoachAgent } from '../../../ai/agents/index';
import { rollSkillCheck } from '../../../engine/rules/dice-engine';
import { effectiveCharacter } from '../../../engine/rules/equipment';

function useGamemaster({
  dispatch, stream, setTurnNotice, gmInput, setGmInput,
  setGmDraftSource, autoDraft, setWriterBusy, setWriterStatus, setWriterIdea,
  setWriterIdeaMode, setLastPlayerCheck, gmInputDirtyRef, writerStreamRef, writerGenRef,
  lastGmRollRef, gmRetryRef, runStoryWriterRef, streamRef, turnGenerationRef,
  inFlightRef, stateRef, pushRoll, setGmCoachNote,
}) {
  useEffect(() => () => {
    if (writerStreamRef.current) {
      writerStreamRef.current.abort();
      writerStreamRef.current = null;
    }
  }, [writerStreamRef]);

  const stopStoryWriter = useCallback(() => {
    writerGenRef.current += 1;
    if (writerStreamRef.current) {
      writerStreamRef.current.abort();
      writerStreamRef.current = null;
    }
    setWriterBusy(false);
    setWriterStatus('Stopped');
  }, [setWriterBusy, setWriterStatus, writerGenRef, writerStreamRef]);

  const runStoryWriter = useCallback((mode = 'draft', { targetComposer = false, stateOverride = null, lastPlayerAction = '' } = {}) => {
    const baseState = stateOverride || stateRef.current;
    const gen = ++writerGenRef.current;
    if (writerStreamRef.current) {
      writerStreamRef.current.abort();
      writerStreamRef.current = null;
    }
    let writeToComposer = Boolean(targetComposer && !gmInputDirtyRef.current);
    setWriterBusy(true);
    setWriterStatus(writeToComposer ? 'Drafting…' : 'Writing idea…');
    setWriterIdeaMode(mode);
    if (!writeToComposer) setWriterIdea('');

    const req = requestStoryWriterStream(baseState, {
      mode,
      currentDraft: writeToComposer ? '' : gmInput,
      lastPlayerAction,
      lastRoll: lastGmRollRef.current,
      onChunk(text) {
        if (gen !== writerGenRef.current) return;
        if (writeToComposer && gmInputDirtyRef.current) {
          writeToComposer = false;
          setWriterStatus('Writing idea…');
        }
        if (writeToComposer) {
          setGmInput(text);
          setGmDraftSource('auto');
        } else {
          setWriterIdea(text);
        }
      },
      onDone(finalText) {
        if (gen !== writerGenRef.current) return;
        writerStreamRef.current = null;
        setWriterBusy(false);
        const text = String(finalText || '').trim();
        if (!text) {
          setWriterStatus('Ready');
          return;
        }
        if (writeToComposer && !gmInputDirtyRef.current) {
          setGmInput(text);
          setGmDraftSource('auto');
          setWriterStatus('Draft ready');
        } else {
          setWriterIdea(text);
          setWriterStatus('Idea ready');
        }
      },
      onError(err) {
        if (gen !== writerGenRef.current) return;
        writerStreamRef.current = null;
        setWriterBusy(false);
        if (/stopped/i.test(err?.message || '')) {
          setWriterStatus('Stopped');
          return;
        }
        const fallback = buildOfflineStoryWriterDraft(baseState, {
          mode,
          currentDraft: writeToComposer ? '' : gmInput,
          lastPlayerAction,
          lastRoll: lastGmRollRef.current,
        });
        if (writeToComposer && !gmInputDirtyRef.current) {
          setGmInput(fallback);
          setGmDraftSource('auto');
        } else {
          setWriterIdea(fallback);
        }
        setWriterStatus('Offline draft');
      },
    });
    writerStreamRef.current = req;
  }, [gmInput, gmInputDirtyRef, lastGmRollRef, setGmDraftSource, setGmInput, setWriterBusy, setWriterIdea, setWriterIdeaMode, setWriterStatus, stateRef, writerGenRef, writerStreamRef]);

  useEffect(() => { runStoryWriterRef.current = runStoryWriter; }, [runStoryWriter, runStoryWriterRef]);

  const applyAiPlayerAction = useCallback((nextState, parsed, gmText) => {
    const clean = String(parsed?.text || '').trim();
    const updatedAction = {
      text: clean,
      speaker: 'ai_player',
      intent: parsed?.intent || '',
      suggestedCheck: parsed?.check || null,
    };
    const nextHistory = [
      ...(nextState.history || []),
      {
        type: 'action',
        text: clean,
        turn: (nextState.turn || 0) + 1,
        speaker: 'ai_player',
        ...(updatedAction.intent ? { intent: updatedAction.intent } : {}),
        ...(updatedAction.suggestedCheck ? { suggestedCheck: updatedAction.suggestedCheck } : {}),
      },
    ];
    const nextWithAction = {
      ...nextState,
      turn: (nextState.turn || 0) + 1,
      history: nextHistory,
      loading: false,
    };
    dispatch('ADD_ACTION', updatedAction);
    dispatch('SET_LOADING', false);
    setLastPlayerCheck(parsed?.check || null);
    lastGmRollRef.current = null;
    gmRetryRef.current = null;
    stream.publish('');
    inFlightRef.current = false;
    setTurnNotice(null);
    if (typeof setGmCoachNote === 'function') {
      const coachGen = turnGenerationRef.current;
      runGmCoachAgent(nextWithAction, { aiPlayerAction: clean, aiPlayerIntent: parsed?.intent || '' })
        .then(res => {
          if (coachGen === turnGenerationRef.current && res?.data?.brief) {
            setGmCoachNote(res.data);
          }
        })
        .catch(() => {});
    }
    if (autoDraft && gmText !== null) {
      runStoryWriter('draft', {
        targetComposer: true,
        stateOverride: nextWithAction,
        lastPlayerAction: clean,
      });
    }
  }, [autoDraft, dispatch, gmRetryRef, inFlightRef, lastGmRollRef, runStoryWriter, setGmCoachNote, setLastPlayerCheck, setTurnNotice, stream, turnGenerationRef]);

  const runAiPlayer = useCallback((nextState, gmText) => {
    const generation = ++turnGenerationRef.current;
    inFlightRef.current = true;
    gmRetryRef.current = { nextState, gmText };
    setTurnNotice(null);
    stream.publish('');
    dispatch('SET_LOADING', true);

    const request = requestAiPlayerStream(nextState, gmText, {
      onChunk(previewText) {
        if (generation !== turnGenerationRef.current) return;
        stream.publish(previewText);
      },
      onDone(fullRaw) {
        if (generation !== turnGenerationRef.current) return;
        streamRef.current = null;
        const parsed = parseAiPlayerReply(fullRaw);
        if (!parsed.text) {
          stream.publish('');
          inFlightRef.current = false;
          dispatch('SET_LOADING', false);
          setTurnNotice({
            kind: 'error',
            text: `${nextState.character?.name || 'AI Player'} returned an empty reply.`,
            gmRetry: { nextState, gmText },
          });
          return;
        }
        applyAiPlayerAction(nextState, parsed, gmText);
      },
      onError(err) {
        if (generation !== turnGenerationRef.current) return;
        streamRef.current = null;
        stream.publish('');
        inFlightRef.current = false;
        dispatch('SET_LOADING', false);
        const msg = err?.message || 'AI Player unavailable.';
        if (/stopped/i.test(msg)) {
          setTurnNotice({ kind: 'cancelled', text: 'AI Player reply stopped.' });
        } else {
          setTurnNotice({
            kind: 'error',
            text: `AI Player error: ${msg}`,
            gmRetry: { nextState, gmText },
          });
        }
      },
    });
    streamRef.current = request;
  }, [applyAiPlayerAction, dispatch, gmRetryRef, inFlightRef, setTurnNotice, stream, streamRef, turnGenerationRef]);

  const handleGmSubmit = useCallback((rawText) => {
    const gmText = String(rawText ?? gmInput).trim();
    if (!gmText || stateRef.current.loading) return;
    stopStoryWriter();
    setWriterIdea('');
    setGmInput('');
    gmInputDirtyRef.current = false;
    setGmDraftSource(null);
    setTurnNotice(null);
    setLastPlayerCheck(null);

    const current = stateRef.current;
    const nextHistory = [
      ...(current.history || []),
      {
        type: 'narration',
        text: gmText,
        turn: current.turn || 0,
        speaker: 'gm',
        sceneMeta: {
          location: current.currentLocation || 'Aurelia Crossing',
          day: current.day || 1,
          timeOfDay: current.timeOfDay || 'morning',
          weather: current.weather || 'clear',
          turn: current.turn || 0,
        },
      },
    ];
    const stateWithGmNarration = { ...current, history: nextHistory };
    dispatch('PUSH_UNDO_STATE');
    dispatch('ADD_NARRATION', { text: gmText, speaker: 'gm' });
    runAiPlayer(stateWithGmNarration, gmText);
  }, [dispatch, gmInput, gmInputDirtyRef, runAiPlayer, setGmDraftSource, setGmInput, setLastPlayerCheck, setTurnNotice, setWriterIdea, stateRef, stopStoryWriter]);

  const handleGmRollCheck = useCallback((skill) => {
    if (!skill) return;
    const current = stateRef.current;
    const result = rollSkillCheck({
      character: effectiveCharacter(current),
      skill,
      dc: 12,
      proficiencyBonus: current.proficiencyBonus,
      skillProficiencies: current.skillProficiencies,
      skillExpertise: current.skillExpertise,
    });
    const entry = pushRoll(result, `${current.character?.name || 'Hero'} · ${skill}`);
    lastGmRollRef.current = entry;
    setLastPlayerCheck(null);
  }, [lastGmRollRef, pushRoll, setLastPlayerCheck, stateRef]);


  return { stopStoryWriter, runStoryWriter, applyAiPlayerAction, runAiPlayer, handleGmSubmit, handleGmRollCheck };
}

export { useGamemaster };
