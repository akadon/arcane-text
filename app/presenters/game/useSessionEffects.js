import { useEffect, useRef } from 'react';
import { setAmbient, resolveAutoAmbient, playCharacterLeitmotif } from '../../../media/audio/ambient';
import { speakWithLocalOrBrowserTts } from '../../../media/audio/tts-local.js';
import { Store, subscribeSaveSync } from '../../../media/saves/storage';
import { checkHoliday } from '../../../engine/world/systems';

function useSessionEffects({
  state, dispatch, stream, setBargainArmed, bargainArmedRef,
  setTurnNotice, regeneratingRef, streamRef, activeDraftRef, turnGenerationRef,
  inFlightRef, saveGenerationRef, saveErrorRef, locationsDiscoveredRef, prevDayRef,
  stateRef, images, checkAchievement,
}) {
  useEffect(() => {
    const mode = state.ambientSound || 'none';
    if (mode === 'auto') {
      const env = state.combat?.active ? 'battlefield' : (state.locationEnvironment || 'town');
      setAmbient(resolveAutoAmbient(env, state.weather || 'clear'));
    } else {
      setAmbient(mode);
    }
  }, [state.ambientSound, state.combat?.active, state.locationEnvironment, state.weather]);

  useEffect(() => {
    const valid = new Set(['rain', 'forest', 'campfire', 'dungeon', 'tavern', 'scifi', 'harbor', 'coast', 'cave', 'desert', 'swamp', 'arctic', 'city', 'market', 'battlefield', 'temple']);
    const onHint = (e) => {
      if (stateRef.current?.ambientSound !== 'auto') return;
      const track = String(e.detail?.track || '').toLowerCase();
      if (valid.has(track)) setAmbient(track);
    };
    window.addEventListener('arcane-ambient-hint', onHint);
    return () => window.removeEventListener('arcane-ambient-hint', onHint);
  }, [stateRef]);

  const lastAudioTurnRef = useRef(-1);
  useEffect(() => {
    if (state.loading || state.screen !== 'game') return;
    const lastNarr = [...(state.history || [])].reverse().find(e => e?.type === 'narration' && e.text);
    if (!lastNarr) return;
    const turnKey = Number(lastNarr.turn ?? state.turn ?? 0);
    if (turnKey === lastAudioTurnRef.current) return;
    lastAudioTurnRef.current = turnKey;
    if (state.ambientSound === 'auto') {
      const lower = String(lastNarr.text).toLowerCase();
      const spokenNpc = Object.entries(state.npcMemory || {}).find(([name]) => name && lower.includes(name.toLowerCase()));
      if (spokenNpc) {
        playCharacterLeitmotif(spokenNpc[0], { betrayed: (spokenNpc[1]?.relationship || 0) <= -3 });
      }
    }
    if (state.voiceMode?.handsFree) {
      speakWithLocalOrBrowserTts(lastNarr.text, { speechPlan: lastNarr.speechPlan || null });
    }
  }, [state.loading, state.screen, state.history, state.turn, state.ambientSound, state.npcMemory, state.voiceMode?.handsFree]);

  const lastSavedRevRef = useRef(Number(state.saveRevision) || 0);
  const skipNextSaveRevRef = useRef(0);

  useEffect(() => {
    const rev = Number(state.saveRevision) || 0;
    if (rev > lastSavedRevRef.current) lastSavedRevRef.current = rev;
  }, [state.saveRevision]);

  // Debounced autosave + unload flush (reads committed state ONLY — never in-flight drafts)
  useEffect(() => {
    if (skipNextSaveRevRef.current && state.saveRevision === skipNextSaveRevRef.current) {
      skipNextSaveRevRef.current = 0;
      return;
    }
    if (regeneratingRef.current || state.loading || state.screen !== 'game' || state.history.length === 0) return;
    const timer = setTimeout(() => {
      try {
        const res = Store.save(state.username, 'auto', state, lastSavedRevRef.current ? { expectedRevision: lastSavedRevRef.current } : undefined);
        if (res?.saveRevision) {
          lastSavedRevRef.current = res.saveRevision;
          skipNextSaveRevRef.current = res.saveRevision;
          dispatch('SET_SAVE_REVISION', res.saveRevision);
        }
        saveErrorRef.current = false;
      } catch (err) {
        if (!saveErrorRef.current) {
          saveErrorRef.current = true;
          dispatch('SET_TOAST', `Autosave failed: ${err?.message || 'storage unavailable'}`);
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [state, dispatch, regeneratingRef, saveErrorRef]);

  useEffect(() => {
    const flush = () => {
      const current = stateRef.current;
      if (current?.screen === 'game' && current.history?.length > 0 && !current.loading) {
        try {
          const res = Store.save(current.username, 'auto', current, lastSavedRevRef.current ? { expectedRevision: lastSavedRevRef.current } : undefined);
          if (res?.saveRevision) {
            lastSavedRevRef.current = res.saveRevision;
            skipNextSaveRevRef.current = res.saveRevision;
            dispatch('SET_SAVE_REVISION', res.saveRevision);
          }
        } catch { /* ignore */ }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dispatch, stateRef]);

  // Discovery achievements & holiday check
  useEffect(() => {
    for (const node of Object.values(state.worldGraph?.nodes || {})) {
      if (node?.name && node.status === 'charted') locationsDiscoveredRef.current.add(node.name);
    }
    for (const loc of (state.codex?.locations || [])) {
      const node = state.worldGraph?.nodes?.[loc?.name];
      if (loc?.name && (!node || node.status === 'charted')) locationsDiscoveredRef.current.add(loc.name);
    }
    if (state.currentLocation && state.currentLocation !== 'Unknown') {
      locationsDiscoveredRef.current.add(state.currentLocation);
      if (locationsDiscoveredRef.current.size >= 5) checkAchievement('wanderer');
      if (locationsDiscoveredRef.current.size >= 10) checkAchievement('explorer');
    }
  }, [state.currentLocation, state.worldGraph?.nodes, state.codex?.locations, checkAchievement, locationsDiscoveredRef]);

  useEffect(() => {
    const day = state.day || 1;
    if (day <= 1) {
      prevDayRef.current = day;
      return;
    }
    if (day > prevDayRef.current) {
      prevDayRef.current = day;
      if (state.flags?.factions_ticked_day !== day) {
        dispatch('ADVANCE_FACTIONS_DAY');
      }
    } else if (day < prevDayRef.current) {
      prevDayRef.current = day;
    }
    const holiday = checkHoliday(state.calendar?.month, state.calendar?.day);
    if (holiday && state.calendar?.holiday !== holiday) {
      dispatch('SET_CALENDAR_HOLIDAY', holiday);
      dispatch('ADD_SYSTEM', { text: `Festival day: ${holiday}` });
    }
  }, [dispatch, state.day, state.flags?.factions_ticked_day, state.calendar?.month, state.calendar?.day, state.calendar?.holiday, prevDayRef]);

  useEffect(() => {
    const onTabSave = (e) => {
      const cur = stateRef.current;
      const rev = Number(e.detail?.saveRevision) || 0;
      if (!cur || e.detail?.slot !== 'auto' || e.detail?.username !== (cur.username || 'default')) return;
      if (rev > lastSavedRevRef.current) {
        lastSavedRevRef.current = rev;
        skipNextSaveRevRef.current = rev;
        dispatch('SET_SAVE_REVISION', rev);
      }
    };
    window.addEventListener('arcane-save-revision', onTabSave);
    return () => window.removeEventListener('arcane-save-revision', onTabSave);
  }, [dispatch, stateRef]);

  useEffect(() => {
    return subscribeSaveSync((msg) => {
      const cur = stateRef.current;
      if (!cur || msg.username !== cur.username) return;
      if ((Number(msg.saveRevision) || 0) > (Number(cur.saveRevision) || 0)) {
        dispatch('SET_TOAST', 'Newer progress saved in another tab — open Save/Load to sync.');
        setTimeout(() => dispatch('SET_TOAST', null), 5000);
      }
    });
  }, [dispatch, stateRef]);

  useEffect(() => {
    const onStateRestored = (e) => {
      turnGenerationRef.current += 1;
      saveGenerationRef.current += 1;
      inFlightRef.current = false;
      activeDraftRef.current = null;
      setTurnNotice(null);
      stream.publish('');
      images.resetForLoad();
      if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
      locationsDiscoveredRef.current = new Set();
      prevDayRef.current = e.detail?.day || 1;
      lastSavedRevRef.current = Number(e.detail?.saveRevision) || 0;
      skipNextSaveRevRef.current = 0;
      bargainArmedRef.current = false;
      setBargainArmed(false);
    };
    window.addEventListener('arcane-state-restored', onStateRestored);
    return () => window.removeEventListener('arcane-state-restored', onStateRestored);
  }, [activeDraftRef, bargainArmedRef, images, inFlightRef, locationsDiscoveredRef, prevDayRef, saveGenerationRef, setBargainArmed, setTurnNotice, stream, streamRef, turnGenerationRef]);

}

export { useSessionEffects };
