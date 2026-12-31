import { useCallback, useEffect } from 'react';
import { isLocalImageProvider, getImageCooldown, getComfySettings, requestImage } from '../../../media/prompts/media';
import { isComfyReachable, uploadComfyImageBlob } from '../../../media/comfy/comfyui';
import { buildConsistencyMetadata } from '../../../media/comfy/workflow.js';
import { pickNextBatchedJob, resolveRenderProfile, adaptPromptForFamily } from '../../../media/comfy/render-profiles';
import { getMediaBlobRecord, storeMediaBlob } from '../../../media/saves/db';
import { findTransformationStage } from '../../../engine/world/transformations';
import { Store } from '../../../media/saves/storage';
import { logTelemetry } from '../../../ai/routing/telemetry-client.js';

function useRenderQueue({
  dispatch, stateRef, turnGenerationRef, saveGenerationRef, queueRef,
  timerRef, busyRef, portraitSigRef, activeCheckpointRef, activeAbortRef, processFnRef,
  setArtStatus,
}) {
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
  }, [processFnRef, timerRef]);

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
      || (job.saveGeneration !== saveGenerationRef.current)
      || (job.branchId && job.branchId !== (stateRef.current?.activeBranchId || 'main'))) {
      queueRef.current = queueRef.current.filter(item => item.id !== job.id);
      scheduleNext(0);
      return;
    }

    busyRef.current = true;
    const abortCtrl = new AbortController();
    if (activeAbortRef) activeAbortRef.current = abortCtrl;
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
        logTelemetry('issues', { kind: 'image_gpu_offline', level: 'warn', imageKind: job.kind, checkpoint: profile.checkpoint, error: gpu.error || 'ComfyUI offline' });
        if (!job.background && !job.warned && gpu.error) {
          job.warned = true;
          dispatch('SET_TOAST', gpu.error);
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
        job.attempts = (job.attempts || 0) + 1;
        if (job.attempts >= 3) queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        scheduleNext(job.attempts >= 3 ? 0 : (gpu.retryAfter || 3) * 1000);
        return null;
      }
      const { duoSubjects: rawDuo, baseMediaHash: rawBaseHash, ...restJobOpts } = job.options || {};
      const comfyCfg = getComfySettings();
      let finalOpts = {
        ...restJobOpts,
        ...(comfyCfg.fastDistilled ? { fastDistilled: true } : {}),
        ...(profile.feralMode ? { extraNegativePrompt: ['anthro, humanoid, biped, standing upright, human hands, clothing, armor', restJobOpts.extraNegativePrompt].filter(Boolean).join(', ') } : {}),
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
        cfgZeroStar: profile.cfgZeroStar,
        upscaleModel: profile.upscaleModel,
        hiresFix: profile.hiresFix,
        hiresMode: profile.hiresMode,
        hiresScale: profile.hiresScale,
        hiresDenoise: profile.hiresDenoise,
        lockOutputResolution: profile.lockOutputResolution,
        keepWarm: profile.keepWarm,
        worldMap: profile.worldMap,
        signal: abortCtrl.signal,
        width: profile.width,
        height: profile.height,
        ...(profile.useDuoMasks && rawDuo ? { duoSubjects: rawDuo } : {}),
        onProgress: (prog) => {
          setArtStatus(prev => ({
            active: true,
            kind: jobLabel,
            pass: prog.pass || prev?.pass || 'Rendering',
            step: prog.step ?? prev?.step ?? 0,
            max: prog.max ?? prev?.max ?? 1,
            pct: prog.pct ?? prev?.pct ?? 0,
            previewUrl: prog.previewUrl || prev?.previewUrl || null,
          }));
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
      const consistencyMeta = buildConsistencyMetadata(adaptedPrompt, finalOpts);
      return requestImage(adaptedPrompt, { ...finalOpts, consistencyMeta });
    })().then(async result => {
      if (activeAbortRef?.current === abortCtrl) activeAbortRef.current = null;
      if (!result || result.aborted) {
        if (result?.aborted) { busyRef.current = false; setArtStatus(null); }
        return;
      }
      busyRef.current = false;
      setArtStatus(null);
      if (result.ok) activeCheckpointRef.current = profile.checkpoint;
      // A completed painting belongs to the page & branch that requested it.
      if (job.saveGeneration !== saveGenerationRef.current
        || (job.branchId && job.branchId !== (stateRef.current?.activeBranchId || 'main'))) {
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        scheduleNext(0);
        return;
      }
      if (result.ok) {
        logTelemetry('prompts', {
          kind: 'image',
          imageKind: job.kind,
          turn: job.baseState?.turn || 0,
          location: job.baseState?.currentLocation || '',
          checkpoint: profile.checkpoint,
          mode: profile.mode,
          elapsedMs: result.elapsedMs || null,
          prompt: job.prompt,
        });
        const mediaHash = result.blob
          ? await storeMediaBlob(result.blob, {
            kind: job.kind,
            maxEdge: 1216,
            quality: 0.9,
          }).catch(() => null)
          : null;
        if (job.saveGeneration !== saveGenerationRef.current
          || (job.branchId && job.branchId !== (stateRef.current?.activeBranchId || 'main'))) return;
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
            sampler: profile.sampler,
            steps: profile.steps,
            cfg: profile.cfg,
            pagScale: profile.pagScale,
            cfgZeroStar: profile.cfgZeroStar,
            elapsedMs: result.elapsedMs || null,
            createdAt: new Date().toISOString(),
          });
          if (!job.background) {
            dispatch('SET_TOAST', `Character portrait updated${secLabel}`);
          }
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
          if (!job.background) {
            dispatch('SET_TOAST', `Painted realm map ready${secLabel}`);
          }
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
            branchId: job.branchId || 'main',
            portraitSignature: portraitSigRef.current || '',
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
          if (!job.background) {
            dispatch('SET_TOAST', `Scene illustration painted${secLabel}`);
          }
        }
        if (!job.background) setTimeout(() => dispatch('SET_TOAST', null), 2400);
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        scheduleNext((getImageCooldown() + 1) * 1000);
      } else if (result.retryAfter && (job.attempts || 0) < 2) {
        job.attempts = (job.attempts || 0) + 1;
        if (!job.background && !job.warned) {
          job.warned = true;
          dispatch('SET_TOAST', result.error || 'Image service unavailable.');
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
        scheduleNext((result.retryAfter + 1) * 1000);
      } else {
        queueRef.current = queueRef.current.filter(item => item.id !== job.id);
        logTelemetry('issues', { kind: 'image_render_error', level: 'error', imageKind: job.kind, checkpoint: profile.checkpoint, mode: profile.mode, error: result.error || 'Image service offline.' });
        setArtStatus({ active: false, failed: true, kind: jobLabel, error: result.error || 'Image service offline.' });
        dispatch('SET_TOAST', result.error || 'Painting failed. Try Paint again.');
        setTimeout(() => dispatch('SET_TOAST', null), 7000);
        scheduleNext(0);
      }
    }).catch(() => {
      if (activeAbortRef?.current === abortCtrl) activeAbortRef.current = null;
      busyRef.current = false;
      setArtStatus({ active: false, failed: true, kind: jobLabel, error: 'Could not finish painting.' });
      queueRef.current = queueRef.current.filter(item => item.id !== job.id);
      dispatch('SET_TOAST', 'Could not finish the painting. Check local art and try Paint again.');
      setTimeout(() => dispatch('SET_TOAST', null), 6000);
      scheduleNext(0);
    });
  }, [activeAbortRef, activeCheckpointRef, busyRef, dispatch, portraitSigRef, prepareImageGpu, queueRef, saveGenerationRef, scheduleNext, setArtStatus, stateRef, timerRef, turnGenerationRef]);

  useEffect(() => {
    processFnRef.current = processQueue;
  }, [processFnRef, processQueue]);

  return { scheduleNext };
}

export { useRenderQueue };
