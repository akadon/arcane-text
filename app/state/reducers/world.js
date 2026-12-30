import { socialMemoryReducer } from './social-memory.js';
import { initialState } from '../initialState.js';
import { createSeededRng } from '../../../engine/rules/prng';
import { advanceAllFactions } from '../../../engine/world/factions';
import { computeRiftExchangeRate } from '../../../engine/world/salvage-forge';

export function worldReducer(state, action) {
  switch (action.type) {
    case 'ADVANCE_WORLD_CLOCK': {
      const { id, delta = 1 } = action.payload || {};
      const nextClocks = (state.worldClocks || []).map(c => {
        if (c.id !== id) return c;
        const next = Math.max(0, Math.min(c.max, (c.progress || 0) + delta));
        return { ...c, progress: next, completed: next >= c.max };
      });
      return {
        ...state,
        worldClocks: nextClocks,
        worldExchangeRate: computeRiftExchangeRate({ ...state, worldClocks: nextClocks }),
      };
    }

    case 'REPLACE_WORLD_CLOCK': {
      const { id, nextClock } = action.payload || {};
      if (!nextClock?.id) return state;
      const nextClocks = (state.worldClocks || []).map(c => (c.id === id ? nextClock : c));
      return {
        ...state,
        worldClocks: nextClocks,
        worldExchangeRate: computeRiftExchangeRate({ ...state, worldClocks: nextClocks }),
      };
    }

    case 'ADD_WORLD_CLOCK': {
      const clock = action.payload;
      if (!clock?.id || (state.worldClocks || []).some(c => c.id === clock.id)) return state;
      return { ...state, worldClocks: [...(state.worldClocks || []), clock].slice(-8) };
    }

    case 'ADVANCE_FACTIONS_DAY': {
      if (!state.factions?.length) return state;
      const rand = createSeededRng((state.rngSeed || 1337) + (state.day || 1) * 97 + (state.turn || 0));
      return { ...state, factions: advanceAllFactions(state.factions, rand) };
    }

    case 'SET_FACTIONS':
      return { ...state, factions: Array.isArray(action.payload) ? action.payload : state.factions };

    case 'ADD_CODEX': {
      const { category, entry } = action.payload;
      const list = state.codex[category] || [];
      if (list.find(e => e.name === entry.name)) {
        return {
          ...state,
          codex: {
            ...state.codex,
            [category]: list.map(e => e.name === entry.name ? { ...e, ...entry } : e),
          },
        };
      }
      return {
        ...state,
        codex: { ...state.codex, [category]: [...list, entry] },
      };
    }

    case 'SET_TIME':
      return { ...state, timeOfDay: action.payload };

    case 'SET_WEATHER':
      return { ...state, weather: action.payload };

    case 'INCREMENT_DAY':
      // The calendar is advanced once, explicitly, via ADVANCE_CALENDAR.
      return { ...state, day: state.day + 1, timeOfDay: 'morning' };

    // --- Oracle (#8) ---

    case 'ADD_ORACLE_ENTRY': {
      return {
        ...state,
        oracleHistory: [...state.oracleHistory.slice(-50), action.payload],
      };
    }

    // --- Calendar (#23) ---

    case 'ADVANCE_CALENDAR': {
      const cal = { ...state.calendar };
      cal.day += action.payload || 1;
      while (cal.day > 30) { cal.day -= 30; cal.month++; }
      while (cal.month > 12) { cal.month -= 12; cal.year++; }
      return { ...state, calendar: cal };
    }

    case 'SET_CALENDAR_HOLIDAY':
      return { ...state, calendar: { ...state.calendar, holiday: action.payload } };

    case 'UPDATE_LEGACY_WORLD': {
      return { ...state, legacyWorld: { ...state.legacyWorld, [action.payload.key]: action.payload.value } };
    }

    // --- Scene Illustrations (#15) ---
    case 'ADD_SCENE_ILLUSTRATION': {
      const payload = action.payload || {};
      const entry = {
        id: payload.id || `image_${Date.now().toString(36)}`,
        description: payload.description || '',
        prompt: payload.prompt || '',
        url: payload.url || '',
        remoteUrl: payload.remoteUrl || '',
        mediaHash: payload.mediaHash || null,
        style: payload.style || '',
        aspect: payload.aspect || '',
        kind: payload.kind || 'scene',
        location: payload.location || '',
        turn: payload.turn ?? state.turn,
        createdAt: payload.createdAt || new Date().toISOString(),
      };
      const duplicate = state.sceneIllustrations.some(s =>
        (entry.mediaHash && s.mediaHash && s.mediaHash === entry.mediaHash)
        || (entry.url && s.url === entry.url),
      );
      if (duplicate) return state;
      return { ...state, sceneIllustrations: [...state.sceneIllustrations.slice(-29), entry] };
    }

    case 'REMOVE_SCENE_ILLUSTRATION': {
      const key = action.payload;
      return {
        ...state,
        sceneIllustrations: state.sceneIllustrations.filter(s => s.id !== key && s.url !== key && s.prompt !== key),
      };
    }

    // --- Fate Tension (Spark / Dread), Strain & Fallout, Transformations & Evolution Systems ---
    case 'SET_RNG_SEED':
      return { ...state, rngSeed: action.payload };

    case 'ADJUST_SPARK': {
      const next = Math.max(0, Math.min(3, (state.fate?.spark ?? 1) + (action.payload || 0)));
      return { ...state, fate: { ...(state.fate || { spark: 1, dread: 0 }), spark: next } };
    }

    case 'ADJUST_DREAD': {
      const next = Math.max(0, Math.min(5, (state.fate?.dread ?? 0) + (action.payload || 0)));
      return { ...state, fate: { ...(state.fate || { spark: 1, dread: 0 }), dread: next } };
    }

    case 'ADJUST_STRAIN': {
      const { track, delta = 1 } = action.payload || {};
      if (!['body', 'mind', 'hex', 'standing'].includes(track)) return state;
      const current = state.strain?.[track] || 0;
      const next = Math.max(0, Math.min(6, current + delta));
      return { ...state, strain: { ...(state.strain || { body: 0, mind: 0, hex: 0, standing: 0 }), [track]: next } };
    }

    case 'ADD_FALLOUT': {
      const f = action.payload;
      if (!f?.name) return state;
      return { ...state, fallout: [...(state.fallout || []).filter(x => x.id !== f.id), f].slice(-8) };
    }

    case 'CLEAR_FALLOUT':
      return { ...state, fallout: (state.fallout || []).filter(f => f.id !== action.payload) };

    case 'SET_RESTS_SINCE_LONG':
      return { ...state, restsSinceLong: Math.max(0, Number(action.payload) || 0) };

    case 'ADD_GUILD_POINTS': {
      const pts = Math.max(0, (state.guildPoints || 0) + (action.payload || 0));
      const rank = pts >= 150 ? 'Adamantite'
        : pts >= 90 ? 'Mithril'
        : pts >= 50 ? 'Gold'
        : pts >= 25 ? 'Silver'
        : pts >= 10 ? 'Iron'
        : 'Copper';
      return { ...state, guildPoints: pts, guildRank: rank };
    }

    case 'ADJUST_SHARDS': {
      const { type = 'iron', delta = 0 } = action.payload || {};
      const next = Math.max(0, (state.shards?.[type] || 0) + delta);
      return { ...state, shards: { ...(state.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 }), [type]: next } };
    }

    case 'ADJUST_CREDITS':
      return { ...state, credits: Math.max(0, Math.round((state.credits || 0) + (action.payload || 0))) };

    case 'UPGRADE_SAFEHOUSE': {
      const cur = state.safehouse || { owned: false, level: 0, upgrades: [] };
      const upgrade = action.payload?.upgrade || null;
      const curUpgrades = cur.upgrades || [];
      if (upgrade && curUpgrades.includes(upgrade)) return state;
      // Only the Aurelia Safehouse purchase grants a private Safe Haven; a Guild Charter or
      // Relic Forge must not hand out free long-rest housing. Legacy payloads with no
      // upgrade id keep the old "buy the safehouse" meaning.
      const grantsHousing = !upgrade || upgrade === 'aurelia_safehouse';
      const owned = Boolean(cur.owned) || grantsHousing;
      return {
        ...state,
        safehouse: {
          owned,
          level: Math.max(cur.level || 0, Number(action.payload?.level) || 0, owned ? 1 : 0),
          upgrades: upgrade ? [...curUpgrades, upgrade] : curUpgrades,
        },
        unlockedSystems: { ...(state.unlockedSystems || {}), safehouse: Boolean(state.unlockedSystems?.safehouse) || owned },
      };
    }

    case 'UNLOCK_SYSTEM':
      return { ...state, unlockedSystems: { ...(state.unlockedSystems || {}), [action.payload]: true } };

    case 'RECORD_CAUSAL_EVENT': {
      const ev = action.payload;
      if (!ev?.subject || !ev?.verb) return state;
      return { ...state, causalEvents: [...(state.causalEvents || []).slice(-119), ev] };
    }

    case 'RECORD_GRUDGE': {
      const { name, scar, counter, delta = 0 } = action.payload || {};
      if (!name) return state;
      const prev = state.grudgeRegistry?.[name] || { name, affinity: 0, scars: [], counters: [] };
      return {
        ...state,
        grudgeRegistry: {
          ...(state.grudgeRegistry || {}),
          [name]: {
            ...prev,
            affinity: Math.max(-10, Math.min(10, prev.affinity + delta)),
            scars: scar ? [...new Set([...(prev.scars || []), scar])].slice(-4) : prev.scars,
            counters: counter ? [...new Set([...(prev.counters || []), counter])].slice(-4) : prev.counters,
            lastTurn: state.turn || 0,
          },
        },
      };
    }

    case 'SET_ZONE_STATE': {
      const { location, zoneState } = action.payload || {};
      if (!location) return state;
      const nextZones = { ...(state.zoneStates || {}), [location]: zoneState };
      return {
        ...state,
        zoneStates: nextZones,
        worldExchangeRate: computeRiftExchangeRate({ ...state, zoneStates: nextZones }),
      };
    }

    case 'SET_WHITE_CHECK': {
      const check = action.payload;
      if (!check?.id) return state;
      return { ...state, whiteChecks: { ...(state.whiteChecks || {}), [check.id]: check } };
    }

    case 'SET_SIM_ADVENTURERS':
      return { ...state, simAdventurers: Array.isArray(action.payload) ? action.payload : state.simAdventurers };

    case 'ADD_VOW': {
      const vow = action.payload;
      if (!vow?.title) return state;
      const max = Math.max(1, Math.min(20, Number(vow.max) || 10));
      const progress = Math.max(0, Math.min(max, Number(vow.progress) || 0));
      const entry = {
        id: vow.id || `vow_${Date.now().toString(36)}`,
        title: vow.title,
        rank: vow.rank || 'Dangerous',
        progress,
        max,
        faction: vow.faction || '',
        completed: progress >= max,
      };
      return { ...state, vows: [...(state.vows || []), entry].slice(-8) };
    }

    case 'ADVANCE_VOW': {
      const { id, boxes = 2 } = action.payload || {};
      return {
        ...state,
        vows: (state.vows || []).map(v => {
          if (v.id !== id) return v;
          const next = Math.min(v.max || 10, (v.progress || 0) + boxes);
          return { ...v, progress: next, completed: next >= (v.max || 10) };
        }),
      };
    }

    case 'ADD_EPIPHANY': {
      const e = action.payload;
      if (!e?.name) return state;
      return { ...state, epiphanies: [...(state.epiphanies || []).filter(x => x.name !== e.name), e].slice(-3) };
    }

    case 'REVEAL_SECRET': {
      const { category = 'npcs', id } = action.payload || {};
      if (!id) return state;
      const prevTags = state.visibilityTags || { curses: {}, npcs: {}, rules: {} };
      return {
        ...state,
        visibilityTags: {
          ...prevTags,
          [category]: { ...(prevTags[category] || {}), [id]: 'player_known' },
        },
      };
    }

    case 'UPDATE_SLOP_STATS':
      return { ...state, slopStats: action.payload };

    case 'ADJUST_CHAOS_FACTOR':
      return { ...state, chaosFactor: Math.max(1, Math.min(9, (state.chaosFactor ?? 5) + (action.payload || 0))) };

    case 'SET_ADAPTATION_FACTOR':
      return { ...state, adaptationFactor: Math.max(0.6, Math.min(1.6, Number(action.payload) || 1.0)) };

    case 'UPDATE_CHARACTER_FORM_TAGS':
      return {
        ...state,
        character: {
          ...state.character,
          formTags: Array.isArray(action.payload) ? [...new Set(action.payload)] : (state.character.formTags || []),
        },
      };

    case 'STORY_SHIFT':
      return {
        ...state,
        story: action.payload.story || state.story,
        narrativeMood: action.payload.narrativeMood || state.narrativeMood,
        storyShift: { ...action.payload, turn: state.turn },
        storyShiftTurn: state.turn,
        storyShiftCount: (state.storyShiftCount || 0) + 1,
      };

    case 'ADJUST_CORRUPTION': {
      const cur = state.corruption || { level: 0, churchNotoriety: 0, scars: [] };
      const level = Math.max(0, Math.min(10, (cur.level || 0) + (Number(action.payload?.delta) || 0)));
      const churchNotoriety = Math.max(0, Math.min(10, (cur.churchNotoriety || 0) + (Number(action.payload?.churchNotorietyDelta) || 0)));
      const scars = action.payload?.scar
        ? [...new Set([...(cur.scars || []), String(action.payload.scar)])].slice(-8)
        : (cur.scars || []);
      return { ...state, corruption: { level, churchNotoriety, scars } };
    }

    case 'SET_WORLD_MAP_ART':
      return { ...state, worldMapArt: action.payload || null };

    case 'SET_SOCIAL_DUEL':
      return { ...state, socialDuel: action.payload || null };

    case 'ADJUST_DRAMA_TOKENS':
      return { ...state, dramaTokens: Math.max(0, Math.min(5, (state.dramaTokens ?? 1) + (Number(action.payload) || 0))) };

    case 'SHIFT_DRAMATIC_TRAIT': {
      const { key, delta } = action.payload || {};
      if (!key) return state;
      const cur = state.dramaticTraits || initialState.dramaticTraits;
      const nextVal = Math.max(0, Math.min(20, (cur[key] ?? 10) + (Number(delta) || 0)));
      return { ...state, dramaticTraits: { ...cur, [key]: nextVal } };
    }

    case 'SET_ZONE_CHEMISTRY':
      return { ...state, zoneChemistry: action.payload || null };

    case 'SET_BODY_ANATOMY':
      return { ...state, bodyAnatomy: action.payload || null };

    case 'REGISTER_REWARD': {
      const rew = action.payload;
      if (!rew?.id) return state;
      if (state.claimedRewards?.[rew.id]) return state;
      if ((state.availableRewards || []).some(r => r.id === rew.id)) return state;
      return { ...state, availableRewards: [...(state.availableRewards || []), rew].slice(-24) };
    }

    case 'CLAIM_REWARD': {
      const { id, source = 'reward', gold = 0, items = [] } = action.payload || {};
      if (!id || state.claimedRewards?.[id]) return state;
      return {
        ...state,
        claimedRewards: {
          ...(state.claimedRewards || {}),
          [id]: { turn: state.turn || 0, source, gold: Number(gold) || 0, itemCount: (items || []).length },
        },
        availableRewards: (state.availableRewards || []).filter(r => r.id !== id),
      };
    }

    case 'SET_BITEMPORAL_FACTS':
      return {
        ...state,
        biTemporalFacts: Array.isArray(action.payload) ? action.payload.slice(-200) : (state.biTemporalFacts || []),
      };

    default:
      return socialMemoryReducer(state, action);
  }
}
