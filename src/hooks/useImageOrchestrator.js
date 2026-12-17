import { useCallback, useEffect, useRef } from 'react';
import {
  IMAGE_ASPECTS,
  IMAGE_STYLES,
  characterPortraitSignature,
  generateCharacterPortraitPrompt,
  generateSceneImagePrompt,
  getImageCooldown,
  getImageSettings,
  isLocalImageProvider,
  requestImage,
} from '../services/media';
import { isComfyReachable, uploadComfyImageBlob } from '../services/comfyui';
import { restoreKvSlot, saveKvSlot, supportsModelControl, unloadModel } from '../services/model-control';
import { getMediaBlobRecord, storeMediaBlob } from '../services/db';
import { findTransformationStage } from '../services/transformations';
import { Store } from '../services/storage';

/**
 * Coordinates automatic portrait & scene illustration rendering with Qwen GPU VRAM handoff.
 * Extracted from GameScreen to keep component lifecycles clean and ESLint-compliant.
 */
export function useImageOrchestrator({ state, dispatch, stateRef, turnGenerationRef, saveGenerationRef, warmModel, clearIdleUnload }) {
  const queueRef = useRef([]);
  const timerRef = useRef(null);
  const busyRef = useRef(false);
  const pausedRef = useRef(false);
  const portraitSigRef = useRef('');
  const processFnRef = useRef(null);

  const portraitSignature = characterPortraitSignature(state.character || {});

  const prepareImageGpu = useCallback(async () => {
    if (!isLocalImageProvider()) return { ok: true };
    if (!(await isComfyReachable())) {
      return { ok: false, retryAfter: 20, error: 'Nova Furry XL (ComfyUI) is offline. Start ComfyUI with "npm run comfy".' };
    }
    if (!supportsModelControl()) return { ok: true };
    clearIdleUnload();
    const slotName = `arcane_${(stateRef.current?.username || 'wanderer').replace(/[^a-z0-9]+/gi, '_')}.bin`;
    await saveKvSlot(slotName).catch(() => {});
    const result = await unloadModel();
    if (result.ok || result.skipped) {
      await new Promise(resolve => setTimeout(resolve, 750));
      return { ok: true };
    }
    if (result.status === 'busy' || result.httpStatus === 409) return { ok: false, retryAfter: 3 };
    return { ok: true };
  }, [clearIdleUnload, stateRef]);

  const scheduleNext = useCallback((delayMs) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { processFnRef.current?.(); }, delayMs);
  }, []);

  const processQueue = useCallback(() => {
    if (busyRef.current || pausedRef.current) return;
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

    const job = queueRef.current[0];
    if ((job.generation && job.generation !== turnGenerationRef.current)
      || (job.saveGeneration && job.saveGeneration !== saveGenerationRef.current)) {
      queueRef.current = queueRef.current.filter(item => item.id !== job.id);
      scheduleNext(0);
      return;
    }

    busyRef.current = true;
    (async () => {
      const gpu = await prepareImageGpu();
      if (!gpu.ok) {
        busyRef.current = false;
        if (!job.warned && gpu.error) {
          job.warned = true;
          dispatch('SET_TOAST', gpu.error);
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
        scheduleNext((gpu.retryAfter || 3) * 1000);
        return null;
      }
      let finalOpts = { ...(job.options || {}) };
      if (job.kind === 'portrait' && finalOpts.baseMediaHash && isLocalImageProvider()) {
        const rec = await getMediaBlobRecord(finalOpts.baseMediaHash).catch(() => null);
        if (rec?.bytes) {
          const uploadedName = await uploadComfyImageBlob(
            new Blob([rec.bytes], { type: rec.mime || 'image/webp' }),
            `base_${finalOpts.baseMediaHash.slice(0, 8)}.webp`,
          );
          if (uploadedName) finalOpts.sourceImageFilename = uploadedName;
        }
      }
      return requestImage(job.prompt, finalOpts);
    })().then(async result => {
      if (!result) return;
      busyRef.current = false;
      if ((job.generation && job.generation !== turnGenerationRef.current)
        || (job.saveGeneration && job.saveGeneration !== saveGenerationRef.current)) {
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        return;
      }
      if (result.ok) {
        const mediaHash = result.blob
          ? await storeMediaBlob(result.blob, {
            kind: job.kind,
            maxEdge: job.kind === 'portrait' ? 768 : 1024,
            quality: 0.82,
          }).catch(() => null)
          : null;
        const displayUrl = result.localUrl || result.url;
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
            createdAt: new Date().toISOString(),
          });
          dispatch('SET_TOAST', 'Character portrait updated');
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
            location: job.baseState?.currentLocation,
            turn: (job.baseState?.turn || 0) + 1,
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
          dispatch('SET_TOAST', 'Scene illustration painted');
        }
        setTimeout(() => dispatch('SET_TOAST', null), 2200);
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        scheduleNext((getImageCooldown() + 1) * 1000);
        if (queueRef.current.length === 0) {
          warmModel().then((loadedOk) => {
            if (loadedOk) {
              const slotName = `arcane_${(stateRef.current?.username || 'wanderer').replace(/[^a-z0-9]+/gi, '_')}.bin`;
              restoreKvSlot(slotName).catch(() => {});
            }
          });
        }
      } else if (result.retryAfter) {
        if (!job.warned) {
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
          scheduleNext(0);
        }
      }
    }).catch(() => {
      busyRef.current = false;
      scheduleNext(15000);
    });
  }, [dispatch, prepareImageGpu, saveGenerationRef, scheduleNext, stateRef, turnGenerationRef, warmModel]);

  useEffect(() => {
    processFnRef.current = processQueue;
  }, [processQueue]);

  const enqueueImage = useCallback((job) => {
    const queued = { ...job, id: `imgq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, attempts: 0 };
    if (job.kind === 'portrait') {
      queueRef.current = queueRef.current.filter(item => item.kind !== 'portrait');
      queueRef.current.unshift(queued);
    } else {
      queueRef.current = queueRef.current.filter(item => item.kind !== 'scene');
      queueRef.current.push(queued);
    }
    scheduleNext(0);
  }, [scheduleNext]);

  const pauseForTurn = useCallback(() => {
    pausedRef.current = true;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resumeAfterTurn = useCallback(() => {
    pausedRef.current = false;
    scheduleNext(200);
  }, [scheduleNext]);

  const waitForGpu = useCallback(async (timeout = 420000) => {
    if (!isLocalImageProvider() || !busyRef.current) return false;
    const startedAt = Date.now();
    while (busyRef.current && Date.now() - startedAt < timeout) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    await new Promise(resolve => setTimeout(resolve, 1200));
    return true;
  }, []);

  const resetForLoad = useCallback(() => {
    portraitSigRef.current = '';
    queueRef.current = [];
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const autoIllustrate = useCallback((prose, baseState, generation = 0, formOverride = '', milestoneMeta = {}) => {
    const settings = getImageSettings();
    if (!settings.autoIllustrate || !prose?.trim()) return;
    if (settings.sceneCadence === 'manual' && !milestoneMeta.force) return;
    if (settings.sceneCadence === 'milestones' && !milestoneMeta.force) {
      const isOpening = (baseState.turn || 0) <= 1;
      const isMilestone = Boolean(milestoneMeta.locationChanged || milestoneMeta.clockClimax || milestoneMeta.formChanged);
      if (!isOpening && !isMilestone) return;
    }
    const style = IMAGE_STYLES.find(s => s.id === settings.style) || IMAGE_STYLES[0];
    const aspect = IMAGE_ASPECTS.find(a => a.id === settings.aspect) || IMAGE_ASPECTS[0];
    const formOrRace = formOverride || baseState.character?.form || baseState.character?.race;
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
    );
    const deterministicSeed = Math.abs(((baseState.rngSeed || 1337) + (baseState.turn || 0) * 7919) >>> 0);
    enqueueImage({
      kind: 'scene',
      prompt,
      baseState,
      generation,
      style: settings.style,
      aspect: settings.aspect,
      options: {
        width: aspect.width,
        height: aspect.height,
        seed: deterministicSeed,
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
    portraitSigRef.current = portraitSignature;
    const lockedSeed = Number(state.character?.portraitSeed) || 424242;
    const stageObj = findTransformationStage(state.character?.form || '');
    const basePortrait = (state.portraitHistory || []).find(p => p.mediaHash && (p.stage || 0) === 0)
      || (state.portraitHistory || []).find(p => p.mediaHash);
    const baseMediaHash = stageObj ? (basePortrait?.mediaHash || null) : null;
    enqueueImage({
      kind: 'portrait',
      prompt: generateCharacterPortraitPrompt(state.character || {}),
      signature: portraitSignature,
      saveGeneration: saveGenerationRef.current,
      options: {
        width: 832,
        height: 1216,
        seed: lockedSeed,
        ...(baseMediaHash ? { baseMediaHash, denoise: stageObj.denoise || 0.52 } : {}),
      },
    });
  }, [state.gameStarted, state.character, state.portraitHistory, state.characterPortrait?.promptSignature, portraitSignature, enqueueImage, saveGenerationRef]);

  const repaintPortrait = useCallback((characterOverrides = null) => {
    const safeOverrides = (
      characterOverrides
      && typeof characterOverrides === 'object'
      && !('nativeEvent' in characterOverrides)
      && !('target' in characterOverrides)
    ) ? characterOverrides : {};
    const char = { ...(stateRef.current?.character || {}), ...safeOverrides };
    if (!char?.name) return;
    const sig = characterPortraitSignature(char);
    portraitSigRef.current = sig;
    const lockedSeed = (Number(char.portraitSeed) || 424242) + 1;
    dispatch('UPDATE_CHARACTER', { ...safeOverrides, portraitSeed: lockedSeed });
    enqueueImage({
      kind: 'portrait',
      prompt: generateCharacterPortraitPrompt(char),
      signature: sig,
      saveGeneration: saveGenerationRef.current,
      options: { width: 832, height: 1216, seed: lockedSeed },
    });
    dispatch('SET_TOAST', 'Queued portrait repaint (locked seed)…');
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
  }, [dispatch, enqueueImage, saveGenerationRef, stateRef]);

  const paintCurrentScene = useCallback(() => {
    const current = stateRef.current;
    const lastNarration = [...(current?.history || [])].reverse().find(e => e?.type === 'narration')?.text;
    if (!lastNarration) return;
    const settings = getImageSettings();
    const style = IMAGE_STYLES.find(s => s.id === settings.style) || IMAGE_STYLES[0];
    const aspect = IMAGE_ASPECTS.find(a => a.id === settings.aspect) || IMAGE_ASPECTS[0];
    const prompt = generateSceneImagePrompt(
      lastNarration,
      current.character?.name,
      current.currentLocation,
      current.weather,
      style.prompt,
      current.character?.form || current.character?.race,
      '',
      current.character?.portraitIdentity || '',
      current.companions || [],
    );
    enqueueImage({
      kind: 'scene',
      prompt,
      baseState: current,
      generation: turnGenerationRef.current,
      style: settings.style,
      aspect: settings.aspect,
      options: {
        width: aspect.width,
        height: aspect.height,
        seed: Math.abs(((current.rngSeed || 1337) * 2654435761 + (current.turn || 1) * 97) % 1_000_000_000),
      },
    });
    dispatch('SET_TOAST', 'Queued scene illustration…');
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
  }, [dispatch, enqueueImage, stateRef, turnGenerationRef]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return {
    pauseForTurn,
    resumeAfterTurn,
    waitForGpu,
    resetForLoad,
    autoIllustrate,
    repaintPortrait,
    paintCurrentScene,
    isBusy: () => busyRef.current,
  };
}
