import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IMAGE_ASPECTS,
  IMAGE_STYLES,
  buildDuoSubjectConditioning,
  characterPortraitSignature,
  generateCharacterPortraitPrompt,
  generateSceneImagePrompt,
  getComfySettings,
  getImageCooldown,
  getImageSettings,
  isLocalImageProvider,
  requestImage,
} from '../services/media';
import { interruptComfy, isComfyReachable, uploadComfyImageBlob } from '../services/comfyui';
import {
  adaptPromptForFamily,
  pickNextBatchedJob,
  resolveRenderProfile,
} from '../services/render-profiles';
import { getMediaBlobRecord, storeMediaBlob } from '../services/db';
import { findTransformationStage } from '../services/transformations';
import { Store } from '../services/storage';

/**
 * Coordinates automatic portrait & scene illustration rendering independently of hosted text.
 * Extracted from GameScreen to keep component lifecycles clean and ESLint-compliant.
 */
export function useImageOrchestrator({ state, dispatch, stateRef, turnGenerationRef, saveGenerationRef }) {
  const queueRef = useRef([]);
  const timerRef = useRef(null);
  const busyRef = useRef(false);
  const portraitSigRef = useRef('');
  const activeCheckpointRef = useRef('');
  const processFnRef = useRef(null);
  const [artStatus, setArtStatus] = useState(null);

  const portraitSignature = characterPortraitSignature(state.character || {}, state.bodyAnatomy || null);

  const prepareImageGpu = useCallback(async () => {
    if (!isLocalImageProvider()) return { ok: true };
    if (!(await isComfyReachable())) {
      return { ok: false, retryAfter: 20, error: 'Nova Furry XL (ComfyUI) is offline. Start ComfyUI with "npm run comfy".' };
    }
    return { ok: true };
  }, []);

  const scheduleNext = useCallback((delayMs) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { processFnRef.current?.(); }, delayMs);
  }, []);

  const processQueue = useCallback(() => {
    if (busyRef.current) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (queueRef.current.length === 0) return;

    const wait = getImageCooldown();
    if (wait > 0) {
      scheduleNext((wait + 1) * 1000);
      return;
    }

    const job = pickNextBatchedJob(queueRef.current, activeCheckpointRef.current);
    if (!job) return;
    if ((job.generation && job.generation !== turnGenerationRef.current)
      || (job.saveGeneration !== saveGenerationRef.current)) {
      queueRef.current = queueRef.current.filter(item => item.id !== job.id);
      scheduleNext(0);
      return;
    }

    busyRef.current = true;
    const profile = resolveRenderProfile(job.intent || { kind: job.kind }, getComfySettings());
    const jobLabel = job.kind === 'portrait'
      ? (profile.feralMode ? 'feral form' : 'portrait')
      : job.kind === 'world_map'
        ? 'realm map'
        : profile.mode === 'duo'
          ? 'duo scene'
          : 'scene';
    setArtStatus({ active: true, kind: jobLabel, pass: 'Queued…', step: 0, max: 1, pct: 4 });
    (async () => {
      const gpu = await prepareImageGpu();
      if (job.saveGeneration !== saveGenerationRef.current) {
        busyRef.current = false;
        setArtStatus(null);
        scheduleNext(0);
        return null;
      }
      if (!gpu.ok) {
        busyRef.current = false;
        setArtStatus(null);
        if (!job.background && !job.warned && gpu.error) {
          job.warned = true;
          dispatch('SET_TOAST', gpu.error);
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
        scheduleNext((gpu.retryAfter || 3) * 1000);
        return null;
      }
      const { duoSubjects: rawDuo, baseMediaHash: rawBaseHash, ...restJobOpts } = job.options || {};
      let finalOpts = {
        ...restJobOpts,
        checkpoint: profile.checkpoint,
        loraName: profile.loraName,
        loraStrength: profile.loraStrength,
        sampler: profile.sampler,
        scheduler: profile.scheduler,
        cfg: profile.cfg,
        steps: profile.steps,
        clipSkip: profile.clipSkip,
        predictionType: profile.predictionType,
        pagScale: profile.pagScale,
        hiresFix: profile.hiresFix,
        hiresMode: profile.hiresMode,
        hiresScale: profile.hiresScale,
        hiresDenoise: profile.hiresDenoise,
        lockOutputResolution: profile.lockOutputResolution,
        keepWarm: profile.keepWarm,
        worldMap: profile.worldMap,
        width: profile.width,
        height: profile.height,
        ...(profile.useDuoMasks && rawDuo ? { duoSubjects: rawDuo } : {}),
        onProgress: (prog) => {
          setArtStatus({
            active: true,
            kind: jobLabel,
            pass: prog.pass || 'Rendering',
            step: prog.step || 0,
            max: prog.max || 1,
            pct: prog.pct || 0,
          });
        },
      };
      if (job.kind === 'portrait' && profile.useImg2Img && rawBaseHash && isLocalImageProvider()) {
        const rec = await getMediaBlobRecord(rawBaseHash).catch(() => null);
        if (rec?.bytes) {
          const uploadedName = await uploadComfyImageBlob(
            new Blob([rec.bytes], { type: rec.mime || 'image/webp' }),
            `base_${rawBaseHash.slice(0, 8)}.webp`,
          );
          if (uploadedName) finalOpts.sourceImageFilename = uploadedName;
        }
      }
      const adaptedPrompt = adaptPromptForFamily(job.prompt, profile.promptFamily);
      return requestImage(adaptedPrompt, finalOpts);
    })().then(async result => {
      if (!result) return;
      busyRef.current = false;
      setArtStatus(null);
      if (result.ok) activeCheckpointRef.current = profile.checkpoint;
      // A completed painting belongs to the page that requested it, even
      // when the player has already started another turn in the same save.
      if (job.saveGeneration !== saveGenerationRef.current) {
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        scheduleNext(0);
        return;
      }
      if (result.ok) {
        const mediaHash = result.blob
          ? await storeMediaBlob(result.blob, {
            kind: job.kind,
            maxEdge: 1216,
            quality: 0.9,
          }).catch(() => null)
          : null;
        if (job.saveGeneration !== saveGenerationRef.current) return;
        const displayUrl = result.localUrl || result.url;
        const secLabel = result.elapsedMs ? ` (${(result.elapsedMs / 1000).toFixed(1)}s)` : '';
        if (job.kind === 'portrait') {
          if (job.signature && job.signature !== portraitSigRef.current) {
            queueRef.current = queueRef.current.filter(item => item.id !== job.id);
            scheduleNext(0);
            return;
          }
          dispatch('SET_CHARACTER_PORTRAIT', {
            url: displayUrl,
            remoteUrl: result.url,
            mediaHash,
            form: stateRef.current?.character?.form || 'Baseline',
            stage: findTransformationStage(stateRef.current?.character?.form || '')?.stage || stateRef.current?.combat?.threatStage || 0,
            prompt: job.prompt,
            promptSignature: job.signature,
            width: profile.width,
            height: profile.height,
            seed: job.options?.seed,
            mode: profile.mode,
            checkpoint: profile.checkpoint,
            elapsedMs: result.elapsedMs || null,
            createdAt: new Date().toISOString(),
          });
          dispatch('SET_TOAST', `Character portrait updated${secLabel}`);
        } else if (job.kind === 'world_map') {
          dispatch('SET_WORLD_MAP_ART', {
            url: displayUrl,
            remoteUrl: result.url,
            mediaHash,
            prompt: job.prompt,
            width: profile.width,
            height: profile.height,
            seed: job.options?.seed,
            elapsedMs: result.elapsedMs || null,
            createdAt: new Date().toISOString(),
          });
          dispatch('SET_TOAST', `Painted realm map ready${secLabel}`);
        } else {
          const entry = {
            id: `image_${Date.now().toString(36)}`,
            url: displayUrl,
            remoteUrl: result.url,
            mediaHash,
            prompt: job.prompt,
            description: `Scene at ${job.baseState?.currentLocation || 'Aurelia'}`,
            style: job.style,
            aspect: job.aspect,
            kind: 'scene',
            mode: profile.mode,
            width: profile.width,
            height: profile.height,
            seed: job.options?.seed,
            checkpoint: profile.checkpoint,
            elapsedMs: result.elapsedMs || null,
            location: job.baseState?.currentLocation,
            turn: job.baseState?.turn || 0,
            createdAt: new Date().toISOString(),
          };
          dispatch('ADD_SCENE_ILLUSTRATION', entry);
          try {
            const current = stateRef.current;
            const images = [...(current.sceneIllustrations || []).filter(s => s.id !== entry.id).slice(-29), entry];
            Store.save(current.username, 'auto', { ...current, sceneIllustrations: images });
          } catch (err) {
            console.warn('[image] gallery save failed:', err?.message || err);
          }
          dispatch('SET_TOAST', `Scene illustration painted${secLabel}`);
        }
        setTimeout(() => dispatch('SET_TOAST', null), 2400);
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        scheduleNext((getImageCooldown() + 1) * 1000);
      } else if (result.retryAfter) {
        if (!job.background && !job.warned) {
          job.warned = true;
          dispatch('SET_TOAST', result.error || 'Image service unavailable.');
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
        scheduleNext((result.retryAfter + 1) * 1000);
      } else {
        job.attempts = (job.attempts || 0) + 1;
        if (job.attempts < 2) {
          scheduleNext(12000);
        } else {
          queueRef.current = queueRef.current.filter(item => item.id !== job.id);
          // Let a later state change retry the portrait instead of leaving a stale image forever.
          if (job.kind === 'portrait' && job.signature === portraitSigRef.current) portraitSigRef.current = '';
          scheduleNext(0);
        }
      }
    }).catch(() => {
      busyRef.current = false;
      setArtStatus(null);
      if (job.kind === 'portrait' && job.signature === portraitSigRef.current) portraitSigRef.current = '';
      scheduleNext(15000);
    });
  }, [dispatch, prepareImageGpu, saveGenerationRef, scheduleNext, stateRef, turnGenerationRef]);

  useEffect(() => {
    processFnRef.current = processQueue;
  }, [processQueue]);

  const enqueueImage = useCallback((job) => {
    const profile = resolveRenderProfile(job.intent || { kind: job.kind }, getComfySettings());
    const queued = {
      saveGeneration: saveGenerationRef.current,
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
  }, [scheduleNext, saveGenerationRef]);

  const resetForLoad = useCallback(() => {
    portraitSigRef.current = '';
    queueRef.current = [];
    if (timerRef.current) clearTimeout(timerRef.current);
    if (busyRef.current) {
      busyRef.current = false;
      setArtStatus(null);
      interruptComfy().catch(() => {});
    }
  }, []);

  const cancelArt = useCallback(async () => {
    queueRef.current = [];
    if (timerRef.current) clearTimeout(timerRef.current);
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
    // Respect GM's imageChanged: false on pure dialogue turns so we preserve visual continuity without redundant renders
    if (milestoneMeta.imageChanged === false && !milestoneMeta.force && !isOpening && !isMilestone) return;
    if (settings.sceneCadence === 'milestones' && !milestoneMeta.force) {
      if (!isOpening && !isMilestone) return;
    }
    const style = IMAGE_STYLES.find(s => s.id === settings.style) || IMAGE_STYLES[0];
    const aspect = IMAGE_ASPECTS.find(a => a.id === settings.aspect) || IMAGE_ASPECTS[0];
    const formOrRace = formOverride || baseState.character?.form || baseState.character?.race;
    const lowerProse = String(prose || '').toLowerCase();
    const activeCompanion = (baseState.companions || []).find(c => c?.name && lowerProse.includes(String(c.name).toLowerCase())) || null;
    const duoSubjects = activeCompanion
      ? buildDuoSubjectConditioning({ ...(baseState.character || {}), form: formOverride || baseState.character?.form }, activeCompanion, style.prompt)
      : null;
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
        bodyAnatomy: baseState.bodyAnatomy,
        combat: baseState.combat,
        zoneChemistry: baseState.zoneChemistry,
        imageMode: milestoneMeta.imageMode || '',
      },
    );
    const deterministicSeed = Math.abs(((baseState.rngSeed || 1337) + (baseState.turn || 0) * 7919) >>> 0);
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
        ...(milestoneMeta.imageMode ? { mode: milestoneMeta.imageMode } : {}),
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
        ...(milestoneMeta.imageNegTags ? { extraNegativePrompt: milestoneMeta.imageNegTags } : {}),
        ...(duoSubjects ? { duoSubjects } : {}),
      },
    });
  }, [enqueueImage]);

  useEffect(() => {
    if (state.guidedMode || !state.gameStarted || !state.character?.name) return;
    if (state.characterPortrait?.promptSignature === portraitSignature) {
      portraitSigRef.current = portraitSignature;
      return;
    }
    if (portraitSigRef.current === portraitSignature) return;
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
    const prompt = 'no humans, empty map, (parchment map:1.4), (fantasy world map:1.3), overhead cartography, aged sepia parchment paper, inked coastlines, central walled guild town icon, western pine forests, northern mountain ridge, southern coastal bay, eastern glowing crystal canyon, watercolor terrain illustration, tabletop RPG atlas';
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
    const customMode = safeOverride?.imageMode !== undefined ? safeOverride.imageMode : (lastEntry?.imageMode || '');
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
