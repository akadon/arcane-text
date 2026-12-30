// Live feature state reducer slice (Volume 2 runtime + new gameplay features).
// Strictly acyclic: imports only initialState.js.

import { initialState } from '../initialState.js';

export function featuresReducer(state, action) {
  switch (action.type) {
    case 'SET_ATTITUDE':
      return { ...state, attitude: String(action.payload || 'distanced') };

    case 'TOGGLE_IRONMAN':
      return {
        ...state,
        ironmanLocked: typeof action.payload === 'boolean' ? action.payload : !state.ironmanLocked,
      };

    case 'SET_INTENSITY_DIRECTOR':
      return { ...state, intensityDirector: action.payload || null };

    case 'SET_SESSION_ZERO':
      return {
        ...state,
        sessionZero: { ...(state.sessionZero || initialState.sessionZero), ...(action.payload || {}), completed: true },
      };

    case 'SET_REACTOR':
      return { ...state, reactor: action.payload || null };

    case 'SET_STAMINA_DECK':
      return { ...state, staminaDeck: action.payload || null };

    case 'SET_ACTIVE_CHASE':
      return { ...state, activeChase: action.payload || null };

    case 'SET_ACTIVE_HEIST':
      return { ...state, activeHeist: action.payload || null };

    case 'SET_ACTIVE_SIEGE':
      return { ...state, activeSiege: action.payload || null };

    case 'SET_ACTIVE_PUZZLE':
      return { ...state, activePuzzle: action.payload || null };

    case 'SET_LINGERING_INJURIES':
      return {
        ...state,
        lingeringInjuries: Array.isArray(action.payload) ? action.payload.slice(-12) : [],
      };

    case 'UPDATE_MYSTERY_BOARD': {
      const cur = state.mysteryBoard || initialState.mysteryBoard;
      const patch = action.payload || {};
      return {
        ...state,
        mysteryBoard: {
          ...cur,
          ...patch,
          clues: Array.isArray(patch.clues) ? patch.clues.slice(-30) : cur.clues,
          theories: Array.isArray(patch.theories) ? patch.theories.slice(-12) : cur.theories,
        },
      };
    }

    case 'SET_WORLD_LEGENDS':
      return {
        ...state,
        worldLegends: action.payload?.worldLegends ?? action.payload ?? null,
        ...(Array.isArray(action.payload?.religions) ? { religions: action.payload.religions } : {}),
      };

    case 'UPSERT_NEMESIS': {
      const nem = action.payload;
      if (!nem?.id) return state;
      const cur = Array.isArray(state.nemeses) ? state.nemeses : [];
      const exists = cur.some(n => n.id === nem.id);
      const next = exists ? cur.map(n => (n.id === nem.id ? nem : n)) : [...cur, nem];
      return { ...state, nemeses: next.slice(-16) };
    }

    case 'SET_HERO_HOOKS':
      return { ...state, heroHooks: Array.isArray(action.payload) ? action.payload.slice(0, 6) : [] };

    case 'ADD_BOND': {
      const bond = action.payload;
      if (!bond?.target) return state;
      const cur = Array.isArray(state.bonds) ? state.bonds : [];
      return { ...state, bonds: [...cur.filter(b => b.target !== bond.target), bond].slice(-12) };
    }

    case 'ADD_PHOBIA': {
      const phobia = action.payload;
      if (!phobia?.id) return state;
      const cur = Array.isArray(state.phobias) ? state.phobias : [];
      if (cur.some(p => p.id === phobia.id)) return state;
      return { ...state, phobias: [...cur, phobia].slice(-8) };
    }

    case 'RESOLVE_PHOBIA':
      return { ...state, phobias: (state.phobias || []).filter(p => p.id !== action.payload) };

    case 'ADD_LETTER': {
      const letter = action.payload;
      if (!letter?.id) return state;
      const cur = Array.isArray(state.letters) ? state.letters : [];
      if (cur.some(l => l.id === letter.id)) return state;
      return { ...state, letters: [...cur, letter].slice(-24) };
    }

    case 'MARK_LETTER_READ':
      return {
        ...state,
        letters: (state.letters || []).map(l => (l.id === action.payload ? { ...l, read: true } : l)),
      };

    case 'ADD_FUTURE_LETTER': {
      const fl = action.payload;
      if (!fl?.id) return state;
      return { ...state, futureLetters: [...(state.futureLetters || []), fl].slice(-12) };
    }

    case 'ADD_RUMOR': {
      const rumor = action.payload;
      if (!rumor?.id) return state;
      const cur = Array.isArray(state.rumors) ? state.rumors : [];
      const next = cur.some(r => r.id === rumor.id)
        ? cur.map(r => (r.id === rumor.id ? rumor : r))
        : [...cur, rumor];
      return { ...state, rumors: next.slice(-20) };
    }

    case 'SET_SETTLEMENTS':
      return { ...state, settlements: action.payload && typeof action.payload === 'object' ? action.payload : {} };

    case 'APPEND_JOURNAL': {
      const entry = action.payload;
      if (!entry?.text) return state;
      return { ...state, journalEntries: [...(state.journalEntries || []), entry].slice(-80) };
    }

    case 'SET_CAMPAIGN_MODE':
      return { ...state, campaignMode: String(action.payload || 'standard') };

    case 'UPDATE_TIME_LOOP':
      return { ...state, timeLoop: { ...(state.timeLoop || initialState.timeLoop), ...(action.payload || {}) } };

    case 'ADVANCE_LEGACY_GENERATION': {
      const { nextCharacter, archivedLegend, worldLegends, generation } = action.payload || {};
      return {
        ...state,
        generation: generation ?? (state.generation || 1) + 1,
        character: nextCharacter ? { ...state.character, ...nextCharacter } : state.character,
        legacyLineage: archivedLegend ? [...(state.legacyLineage || []), archivedLegend].slice(-10) : (state.legacyLineage || []),
        ...(worldLegends ? { worldLegends } : {}),
        day: 1,
        timeOfDay: 'morning',
      };
    }

    case 'REGISTER_CARTRIDGE': {
      const pack = action.payload;
      if (!pack?.id) return state;
      const cur = Array.isArray(state.activeCartridges) ? state.activeCartridges : [];
      return { ...state, activeCartridges: [...cur.filter(c => c.id !== pack.id), pack].slice(-12) };
    }

    case 'SET_DATALOG':
      return { ...state, datalog: action.payload?.datoms ? action.payload : { datoms: [] } };

    case 'SET_SCENE_AFFORDANCES':
      return { ...state, sceneAffordances: action.payload || null };

    case 'SET_EPILOGUE':
      return { ...state, epilogue: action.payload || null };

    case 'SET_NARRATOR_PERSONA':
      return { ...state, narratorPersona: { ...(state.narratorPersona || initialState.narratorPersona), ...(action.payload || {}) } };

    case 'SET_VOICE_MODE':
      return { ...state, voiceMode: { ...(state.voiceMode || initialState.voiceMode), ...(action.payload || {}) } };

    case 'SET_READING_PREFS':
      return { ...state, readingPrefs: { ...(state.readingPrefs || initialState.readingPrefs), ...(action.payload || {}) } };

    case 'RECORD_RLVR_SCORE': {
      const score = action.payload;
      if (!score) return state;
      return { ...state, rlvrScores: [...(state.rlvrScores || []), score].slice(-25) };
    }

    default:
      return undefined;
  }
}
