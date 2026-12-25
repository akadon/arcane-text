import { useEffect } from 'react';
import { setAmbient, resolveAutoAmbient } from '../../../media/audio/ambient';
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
      setAmbient(resolveAutoAmbient(state.locationEnvironment || 'town', state.weather || 'clear'));
    } else {
      setAmbient(mode);
    }
  }, [state.ambientSound, state.locationEnvironment, state.weather]);

  useEffect(() => {
    const valid = new Set(['rain', 'forest', 'campfire', 'dungeon', 'tavern', 'scifi', 'harbor']);
    const onHint = (e) => {
      if (stateRef.current?.ambientSound !== 'auto') return;
      const track = String(e.detail?.track || '').toLowerCase();
      if (valid.has(track)) setAmbient(track);
    };
    window.addEventListener('arcane-ambient-hint', onHint);
    return () => window.removeEventListener('arcane-ambient-hint', onHint);
  }, [stateRef]);

  // Debounced autosave + unload flush (reads committed state ONLY — never in-flight drafts)
  useEffect(() => {
    if (regeneratingRef.current || state.loading || state.screen !== 'game' || state.history.length === 0) return;
    const timer = setTimeout(() => {
      try {
        Store.save(state.username, 'auto', state);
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
        try { Store.save(current.username, 'auto', current); } catch { /* ignore */ }
      }
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [stateRef]);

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
      bargainArmedRef.current = false;
      setBargainArmed(false);
    };
    window.addEventListener('arcane-state-restored', onStateRestored);
    return () => window.removeEventListener('arcane-state-restored', onStateRestored);
  }, [activeDraftRef, bargainArmedRef, images, inFlightRef, locationsDiscoveredRef, prevDayRef, saveGenerationRef, setBargainArmed, setTurnNotice, stream, streamRef, turnGenerationRef]);

}

export { useSessionEffects };
