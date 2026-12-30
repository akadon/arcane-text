import { useRef, useState, useCallback, useEffect } from 'react';
import {
  characterPortraitSignature, getComfySettings, getImageSettings, IMAGE_STYLES, IMAGE_ASPECTS,
  buildDuoSubjectConditioning, generateSceneImagePrompt, generateCharacterPortraitPrompt,
} from '../../media/prompts/media';
import { useRenderQueue } from '../presenters/art/useRenderQueue.js';
import { resolveRenderProfile } from '../../media/comfy/render-profiles';
import { interruptComfy, isComfyReachable } from '../../media/comfy/comfyui';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { findTransformationStage } from '../../engine/world/transformations';
import { buildDynamicWorldMapPrompt } from '../../media/prompts/composition.js';
import { scoreSceneVisualDelta } from '../../media/prompts/scene.js';
import { getVisualContinuity } from '../../ai/agents/registry.js';

export function useImageOrchestrator({ state, dispatch, stateRef, turnGenerationRef, saveGenerationRef }) {
  const queueRef = useRef([]);
  const timerRef = useRef(null);
  const busyRef = useRef(false);
  const portraitSigRef = useRef('');
  const activeCheckpointRef = useRef('');
  const activeAbortRef = useRef(null);
  const processFnRef = useRef(null);
  const [artStatus, setArtStatus] = useState(null);

  const portraitSignature = characterPortraitSignature(state.character || {}, state.bodyAnatomy || null);

  const { scheduleNext } = useRenderQueue({
    dispatch, stateRef, turnGenerationRef, saveGenerationRef, queueRef,
    timerRef, busyRef, portraitSigRef, activeCheckpointRef, activeAbortRef, processFnRef,
    setArtStatus,
  });

  const enqueueImage = useCallback((job) => {
    const profile = resolveRenderProfile(job.intent || { kind: job.kind }, getComfySettings());
    const queued = {
      saveGeneration: saveGenerationRef.current,
      branchId: job.baseState?.activeBranchId || stateRef.current?.activeBranchId || 'main',
      campaignId: job.baseState?.campaignId || stateRef.current?.campaignId || '',
      ...job,
      checkpoint: profile.checkpoint,
      mode: profile.mode,
      id: `imgq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      attempts: 0,
    };
    if (job.kind === 'portrait') {
      queueRef.current = queueRef.current.filter(item => item.kind !== 'portrait');
      queueRef.current.unshift(queued);
    } else {
      queueRef.current = queueRef.current.filter(item => item.kind !== 'scene');
      queueRef.current.push(queued);
    }
    scheduleNext(0);
  }, [scheduleNext, saveGenerationRef, stateRef]);

  const resetForLoad = useCallback(() => {
    portraitSigRef.current = '';
    queueRef.current = [];
    if (timerRef.current) clearTimeout(timerRef.current);
    if (activeAbortRef.current) { activeAbortRef.current.abort(); activeAbortRef.current = null; }
    if (busyRef.current) {
      busyRef.current = false;
      setArtStatus(null);
      interruptComfy().catch(() => {});
    }
  }, []);

  const cancelArt = useCallback(async () => {
    queueRef.current = [];
    if (timerRef.current) clearTimeout(timerRef.current);
    if (activeAbortRef.current) { activeAbortRef.current.abort(); activeAbortRef.current = null; }
    busyRef.current = false;
    setArtStatus(null);
    await interruptComfy();
    dispatch('SET_TOAST', 'Canceled local image render');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [dispatch]);

  const autoIllustrate = useCallback((prose, baseState, generation = 0, formOverride = '', milestoneMeta = {}) => {
    const settings = getImageSettings();
    if (!settings.autoIllustrate || !prose?.trim()) return;
    if (settings.sceneCadence === 'manual' && !milestoneMeta.force) return;
    const isOpening = (baseState.turn || 0) <= 1;
    const isMilestone = Boolean(milestoneMeta.locationChanged || milestoneMeta.clockClimax || milestoneMeta.formChanged);
    const delta = scoreSceneVisualDelta({
      isOpening,
      locationChanged: Boolean(milestoneMeta.locationChanged),
      formChanged: Boolean(milestoneMeta.formChanged),
      clockClimax: Boolean(milestoneMeta.clockClimax),
      combatActive: Boolean(baseState.combat?.active),
      specialEncounter: Boolean(baseState.activeChase?.active || baseState.activeHeist?.active || baseState.activeSiege?.active),
      injuryGained: Boolean((baseState.lingeringInjuries || []).length > 0),
      prose,
      imageChanged: milestoneMeta.imageChanged,
    });
    if (milestoneMeta.imageChanged === false && !milestoneMeta.force && !isOpening && !isMilestone) return;
    if (settings.sceneCadence === 'milestones' && !milestoneMeta.force && !delta.shouldPaint) return;
    const style = IMAGE_STYLES.find(s => s.id === settings.style) || IMAGE_STYLES[0];
    const aspect = IMAGE_ASPECTS.find(a => a.id === settings.aspect) || IMAGE_ASPECTS[0];
    const formOrRace = formOverride || baseState.character?.form || baseState.character?.race;
    const lowerProse = String(prose || '').toLowerCase();
    const activeCompanion = (baseState.companions || []).find(c => c?.name && lowerProse.includes(String(c.name).toLowerCase())) || null;
    const duoSubjects = activeCompanion
      ? buildDuoSubjectConditioning({ ...(baseState.character || {}), form: formOverride || baseState.character?.form }, activeCompanion, style.prompt)
      : null;
    const visLock = getVisualContinuity();
    const sceneMode = heroIsFeral(baseState.character) ? 'feral' : milestoneMeta.imageMode;
    const prompt = generateSceneImagePrompt(
      prose,
      baseState.character?.name,
      baseState.currentLocation,
      baseState.weather,
      style.prompt,
      formOrRace,
      milestoneMeta.imageTags || '',
      baseState.character?.portraitIdentity || '',
      baseState.companions || [],
      {
        sex: baseState.character?.sex,
        characterClass: baseState.character?.class,
        timeOfDay: baseState.timeOfDay,
        formDescription: baseState.character?.formDescription || '',
        visualNotes: baseState.character?.visualNotes || '',
        bodyAnatomy: baseState.bodyAnatomy,
        combat: baseState.combat,
        socialDuel: baseState.socialDuel,
        activeChase: baseState.activeChase,
        activeHeist: baseState.activeHeist,
        activeSiege: baseState.activeSiege,
        intensityPhase: baseState.intensityDirector?.phase || '',
        lingeringInjuries: baseState.lingeringInjuries || [],
        cameraShot: milestoneMeta.cameraShot || '',
        expression: milestoneMeta.expression || '',
        lighting: milestoneMeta.lighting || '',
        zoneChemistry: baseState.zoneChemistry,
        imageMode: sceneMode || '',
      },
    );
    const deterministicSeed = Math.abs(((baseState.rngSeed || 1337) + (baseState.turn || 0) * 7919) >>> 0);
    const mergedNeg = [milestoneMeta.imageNegTags, visLock?.correctiveNegTags].filter(Boolean).join(', ');
    enqueueImage({
      kind: 'scene',
      background: true,
      prompt,
      baseState,
      generation,
      style: settings.style,
      aspect: settings.aspect,
      intent: {
        kind: 'scene',
        style: settings.style,
        ...(sceneMode ? { mode: sceneMode } : {}),
        form: formOrRace,
        location: baseState.currentLocation,
        hasDuo: Boolean(duoSubjects),
        width: aspect.width,
        height: aspect.height,
      },
      options: {
        width: aspect.width,
        height: aspect.height,
        seed: deterministicSeed,
        ...(mergedNeg ? { extraNegativePrompt: mergedNeg } : {}),
        ...(visLock?.anatomyMismatch ? { anatomyMismatch: true } : {}),
        ...(duoSubjects ? { duoSubjects } : {}),
      },
    });
  }, [enqueueImage]);

  useEffect(() => {
    if (!state.gameStarted || !state.character?.name) return;
    if (state.characterPortrait?.promptSignature === portraitSignature) {
      portraitSigRef.current = portraitSignature;
      return;
    }
    if (portraitSigRef.current === portraitSignature) return;
    let cancelled = false;
    const queuePortrait = () => {
      if (cancelled || portraitSigRef.current === portraitSignature) return;
      portraitSigRef.current = portraitSignature;
      const lockedSeed = Number(state.character?.portraitSeed) || 424242;
      const stageObj = findTransformationStage(state.character?.form || '');
      const basePortrait = (state.portraitHistory || []).find(p => p.mediaHash && (p.stage || 0) === 0)
        || (state.portraitHistory || []).find(p => p.mediaHash);
      const baseMediaHash = stageObj ? (basePortrait?.mediaHash || null) : null;
      enqueueImage({
        kind: 'portrait',
        background: true,
        prompt: generateCharacterPortraitPrompt(state.character || {}, undefined, state.bodyAnatomy || null),
        signature: portraitSignature,
        saveGeneration: saveGenerationRef.current,
        intent: {
          kind: 'portrait',
          ...(heroIsFeral(state.character) ? { mode: 'feral' } : {}),
          form: state.character?.form || state.character?.race || '',
          location: state.currentLocation || '',
        },
        options: {
          width: 832,
          height: 1216,
          seed: lockedSeed,
          ...(baseMediaHash ? { baseMediaHash, denoise: stageObj.denoise || 0.52 } : {}),
        },
      });
    };
    if (!state.guidedMode) {
      queuePortrait();
    } else {
      isComfyReachable().then((online) => {
        if (online) queuePortrait();
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [state.guidedMode, state.gameStarted, state.character, state.bodyAnatomy, state.portraitHistory, state.characterPortrait?.promptSignature, state.currentLocation, portraitSignature, enqueueImage, saveGenerationRef]);

  const repaintPortrait = useCallback((characterOverrides = null) => {
    const safeOverrides = (
      characterOverrides
      && typeof characterOverrides === 'object'
      && !('nativeEvent' in characterOverrides)
      && !('target' in characterOverrides)
    ) ? characterOverrides : {};
    const { keepSeed = false, ...charPatch } = safeOverrides;
    const char = { ...(stateRef.current?.character || {}), ...charPatch };
    if (!char?.name) return;
    const anatomy = stateRef.current?.bodyAnatomy || null;
    const sig = characterPortraitSignature(char, anatomy);
    portraitSigRef.current = sig;
    const baseSeed = Number(char.portraitSeed) || 424242;
    const lockedSeed = keepSeed ? baseSeed : baseSeed + 1;
    dispatch('UPDATE_CHARACTER', { ...charPatch, portraitSeed: lockedSeed });
    enqueueImage({
      kind: 'portrait',
      prompt: generateCharacterPortraitPrompt(char, undefined, anatomy),
      signature: sig,
      saveGeneration: saveGenerationRef.current,
      intent: {
        kind: 'portrait',
        ...(heroIsFeral(char) ? { mode: 'feral' } : {}),
        form: char.form || char.race || '',
        location: stateRef.current?.currentLocation || '',
      },
      options: { width: 832, height: 1216, seed: lockedSeed },
    });
    dispatch('SET_TOAST', keepSeed ? `Queued portrait repaint (seed #${lockedSeed})…` : `Queued fresh portrait (seed #${lockedSeed})…`);
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
  }, [dispatch, enqueueImage, saveGenerationRef, stateRef]);

  const paintWorldMap = useCallback(() => {
    const current = stateRef.current;
    const seed = Math.abs(((current?.rngSeed || 1337) * 1664525) % 1_000_000_000);
    const prompt = buildDynamicWorldMapPrompt(current?.worldGraph);
    enqueueImage({
      kind: 'world_map',
      prompt,
      baseState: current,
      saveGeneration: saveGenerationRef.current,
      intent: { kind: 'world_map' },
      options: { worldMap: true, width: 1216, height: 832, seed },
    });
    dispatch('SET_TOAST', 'Queued painted realm map (ComfyUI)…');
    setTimeout(() => dispatch('SET_TOAST', null), 2400);
  }, [dispatch, enqueueImage, saveGenerationRef, stateRef]);

  const paintCurrentScene = useCallback((overrideArgs = null) => {
    const current = stateRef.current;
    const lastEntry = [...(current?.history || [])].reverse().find(e => e?.type === 'narration') || null;
    const lastNarration = lastEntry?.text;
    if (!lastNarration) return;
    const safeOverride = (
      overrideArgs
      && typeof overrideArgs === 'object'
      && !('nativeEvent' in overrideArgs)
      && !('target' in overrideArgs)
    ) ? overrideArgs : null;
    const customTags = safeOverride?.imageTags !== undefined ? safeOverride.imageTags : (lastEntry?.imageTags || '');
    const customMode = safeOverride?.imageMode !== undefined ? safeOverride.imageMode : (heroIsFeral(current.character) ? 'feral' : lastEntry?.imageMode || '');
    const customNeg = safeOverride?.imageNegTags !== undefined ? safeOverride.imageNegTags : (lastEntry?.imageNegTags || '');
    const settings = getImageSettings();
    const style = IMAGE_STYLES.find(s => s.id === settings.style) || IMAGE_STYLES[0];
    const aspect = IMAGE_ASPECTS.find(a => a.id === settings.aspect) || IMAGE_ASPECTS[0];
    const lowerProse = String(lastNarration || '').toLowerCase();
    const activeCompanion = (current.companions || []).find(c => c?.name && lowerProse.includes(String(c.name).toLowerCase())) || null;
    const duoSubjects = activeCompanion
      ? buildDuoSubjectConditioning(current.character || {}, activeCompanion, style.prompt)
      : null;
    const formOrRace = current.character?.form || current.character?.race;
    const prompt = generateSceneImagePrompt(
      lastNarration,
      current.character?.name,
      current.currentLocation,
      current.weather,
      style.prompt,
      formOrRace,
      customTags,
      current.character?.portraitIdentity || '',
      current.companions || [],
      {
        sex: current.character?.sex,
        characterClass: current.character?.class,
        timeOfDay: current.timeOfDay,
        formDescription: current.character?.formDescription || '',
        visualNotes: current.character?.visualNotes || '',
        bodyAnatomy: current.bodyAnatomy,
        combat: current.combat,
        zoneChemistry: current.zoneChemistry,
        imageMode: customMode,
      },
    );
    enqueueImage({
      kind: 'scene',
      prompt,
      baseState: current,
      style: settings.style,
      aspect: settings.aspect,
      intent: {
        kind: 'scene',
        style: settings.style,
        ...(customMode ? { mode: customMode } : {}),
        form: formOrRace,
        location: current.currentLocation,
        hasDuo: Boolean(duoSubjects),
        width: aspect.width,
        height: aspect.height,
      },
      options: {
        width: aspect.width,
        height: aspect.height,
        seed: Math.abs(((current.rngSeed || 1337) * 2654435761 + (current.turn || 1) * 97 + (safeOverride ? Date.now() % 997 : 0)) % 1_000_000_000),
        ...(customNeg ? { extraNegativePrompt: customNeg } : {}),
        ...(duoSubjects ? { duoSubjects } : {}),
      },
    });
    dispatch('SET_TOAST', 'Queued scene illustration…');
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
  }, [dispatch, enqueueImage, stateRef]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return {
    artStatus,
    cancelArt,
    resetForLoad,
    autoIllustrate,
    repaintPortrait,
    paintCurrentScene,
    paintWorldMap,
  };
}
