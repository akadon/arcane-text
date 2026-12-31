import { initialState } from '../initialState.js';
import { armorClassWithEquipment, makeId } from '../equipment.js';
import { seedFromInput } from '../../../engine/rules/prng';
import { buildOpenWorld } from '../../../engine/core/world-genesis';
import { startingAbilities } from '../../../engine/core/hero';
import { createAnatomyGraph } from '../../../engine/world/anatomy-graph';
import { computeRiftExchangeRate } from '../../../engine/world/salvage-forge';
import { discoverArcClue } from '../../../engine/core/seasonal-arcs';
import { emptyWorldGraph } from '../../../engine/world/world-graph';
import { applyAgentEnrichment } from '../../../engine/turn/enrichment.js';

export function coreReducer(state, action) {
  switch (action.type) {
    case 'SET_USERNAME':
      localStorage.setItem('at_username', action.payload);
      return { ...state, username: action.payload };

    case 'START_GAME': {
      const { story: incomingStory, character, startingItems, difficulty, openWorldSeed } = action.payload;
      const numericSeed = seedFromInput(openWorldSeed || 1337);
      const generated = buildOpenWorld(numericSeed);
      const story = incomingStory || generated.story;
      const useOpenWorld = !incomingStory || incomingStory.id?.startsWith('open_world_');
      const itemsWithIds = (startingItems || []).map((item, idx) => ({
        ...item,
        id: `${makeId(item.name)}_${numericSeed.toString(36)}_${idx}`,
        equipped: false,
      }));
      const startLocation = story?.startLocation || generated.startLocation;
      const startingEquipment = {};
      for (const item of itemsWithIds) {
        if (item.slot && item.slot !== 'none' && !startingEquipment[item.slot]) {
          startingEquipment[item.slot] = item;
        }
      }
      const startingInventory = itemsWithIds.filter(item => !Object.values(startingEquipment).includes(item));
      const identityParts = [character?.sex, character?.race, character?.class, character?.background ? `${character.background} attire` : '']
        .filter(Boolean).join(', ');
      const initialCharacter = {
        form: '',
        formDescription: '',
        formTags: [],
        portraitSeed: (numericSeed % 900000000) + 100000,
        portraitIdentity: character?.portraitIdentity || identityParts,
        ...character,
      };
      const initialAc = armorClassWithEquipment({ ...state, character: initialCharacter }, startingEquipment, [], [], []);
      const seed = story?.seed || {};
      const seededFactions = useOpenWorld
        ? generated.factions
        : (seed.faction ? [{ name: seed.faction, standing: 0, archetype: 'story_faction' }] : []);
      const seededLore = seed.artifact
        ? [{ id: `seed_${makeId(seed.artifact)}`, theme: seed.artifact, pieces: 3, found: 0, text: '', discovered: false }]
        : [];
      const initialAtlas = useOpenWorld
        ? generated.worldGraph
        : emptyWorldGraph(startLocation, story?.environment || null);
      const initialClocks = useOpenWorld ? generated.worldClocks : [];
      return {
        ...initialState,
        screen: 'game',
        // initialState was captured when the module loaded, which can predate
        // the login. Keep the live user/theme so saves land in this player's
        // bucket instead of "default".
        username: state.username || initialState.username,
        theme: state.theme,
        fontSize: state.fontSize,
        story,
        campaignId: `camp_${numericSeed.toString(36)}`,
        character: initialCharacter,
        ...startingAbilities(initialCharacter),
        bodyAnatomy: createAnatomyGraph(initialCharacter),
        armorClass: initialAc,
        claimedRewards: {},
        availableRewards: [],
        npcRefusals: {},
        pendingDefenses: [],
        zoneChemistry: null,
        tutorialSeen: true,
        history: [],
        turn: 0,
        flags: {},
        currentLocation: startLocation,
        locationEnvironment: useOpenWorld ? generated.locationEnvironment : (story?.environment || null),
        worldGraph: initialAtlas,
        worldClocks: initialClocks,
        rngSeed: numericSeed,
        simAdventurers: generated.simAdventurers || [],
        zoneStates: generated.zoneStates || {},
        worldExchangeRate: computeRiftExchangeRate({ worldClocks: initialClocks, zoneStates: generated.zoneStates || {} }),
        combat: null,
        inventory: startingInventory,
        equipment: startingEquipment,
        quests: { active: [], completed: [], failed: [] },
        codex: {
          npcs: [],
          locations: startLocation !== 'Unknown'
            ? [{ name: startLocation, description: 'Where your story begins.' }]
            : [],
          factions: [],
          terms: [],
        },
        level: 1,
        xp: 0,
        sceneType: 'exploration',
        act: 1,
        difficulty: difficulty || 'Medium',
        puzzleNodes: {},
        companions: [],
        reputation: {},
        timeOfDay: 'morning',
        day: 1,
        weather: 'clear',
        craftingMaterials: [],
        gameStarted: true,
        roleMode: action.payload.roleMode === 'gm' ? 'gm' : 'player',
        seasonalArc: generated.seasonalArc || null,
        combatStyle: action.payload.combatStyle || 'tactical',
        resources: { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 },
        conditions: [],
        deathSaves: { successes: 0, failures: 0, stable: false },
        progressTracks: [],
        achievements: [],
        oracleHistory: [],
        undoStack: [],
        factions: seededFactions,
        calendar: { day: 1, month: 1, year: 1, holiday: null },
        npcMemory: {},
        readyAction: null,
        downtimeActivities: [],
        moraleState: {},
        loreFragments: seededLore,
        activeTraps: [],
        legacyWorld: {},
        campaignArc: {
          tension: seed.villain ? 1 : 0,
          milestones: [],
          antagonistName: seed.villain || '',
          antagonistLevel: seed.villain ? 3 : 0,
          actClimax: false,
        },
        playerChoices: [],
        establishedRules: {},
        npcVoices: {},
        socialCombat: null,
        sceneIllustrations: [],
        playerGoals: [],
        skillExpertise: [],
        featList: [],
        classes: { [character.class]: 1 },
        hitDiceCurrent: 1,
        hitDiceMax: 1,
        exhaustion: 0,
        damageResistances: [],
        damageVulnerabilities: [],
        damageImmunities: [],
        armorType: 'none',
        shield: false,
        concentrating: null,
      };
    }

    case 'SET_SCENE_TYPE':
      return { ...state, sceneType: action.payload };

    case 'SET_ACT':
      return { ...state, act: action.payload };

    case 'SET_DIFFICULTY':
      return { ...state, difficulty: action.payload };

    case 'SET_SEASONAL_ARC':
      return { ...state, seasonalArc: action.payload || null };

    case 'DISCOVER_ARC_CLUE':
      return { ...state, seasonalArc: discoverArcClue(state.seasonalArc, action.payload) };

    case 'SET_COMBAT_STYLE': {
      if (state.loading) return state;
      const nextStyle = ['story', 'tactical', 'crunch'].includes(action.payload) ? action.payload : 'tactical';
      const story = nextStyle === 'story';
      return {
        ...state, combatStyle: nextStyle,
        ...(story ? { combat: null, sceneType: state.sceneType === 'combat' ? 'exploration' : state.sceneType } : {}),
      };
    }

    case 'SET_NARRATIVE_VERBOSITY':
      return { ...state, narrativeVerbosity: action.payload };

    case 'SET_TUTORIAL_SEEN':
      return { ...state, tutorialSeen: true };

    case 'SET_FLAG':
      return { ...state, flags: { ...state.flags, [action.payload.key]: action.payload.value } };

    case 'ADD_PUZZLE_NODE':
      return { ...state, puzzleNodes: { ...state.puzzleNodes, [action.payload.id]: action.payload } };

    case 'UPDATE_PUZZLE_NODE': {
      const p = state.puzzleNodes[action.payload.id];
      if (!p) return state;
      return { ...state, puzzleNodes: { ...state.puzzleNodes, [action.payload.id]: { ...p, ...action.payload } } };
    }

    case 'ADD_NARRATION': {
      const h = state.history;
      const last = h[h.length - 1];
      if (last && last.type === 'narration' && last.text === action.payload.text) {
        return state;
      }
      return {
        ...state,
        history: [
          ...h,
          {
            type: 'narration',
            text: action.payload.text,
            turn: state.turn,
            sceneMeta: action.payload.sceneMeta || {
              location: state.currentLocation || 'Aurelia Crossing',
              day: state.day || 1,
              timeOfDay: state.timeOfDay || 'morning',
              weather: state.weather || 'clear',
              turn: state.turn || 0,
            },
            ...(action.payload.passiveAside ? { passiveAside: action.payload.passiveAside } : {}),
            ...(action.payload.sceneBlocks ? { sceneBlocks: action.payload.sceneBlocks } : {}),
            ...(action.payload.imageTags ? { imageTags: action.payload.imageTags } : {}),
            ...(action.payload.imageMode ? { imageMode: action.payload.imageMode } : {}),
            ...(action.payload.imageNegTags ? { imageNegTags: action.payload.imageNegTags } : {}),
            ...(action.payload.infoSheet ? { infoSheet: action.payload.infoSheet } : {}),
            ...(action.payload.speaker ? { speaker: action.payload.speaker } : {}),
          },
        ],
      };
    }

    case 'REPLACE_LAST_NARRATION_TEXT': {
      const nextText = String(action.payload || '').trim();
      if (!nextText) return state;
      const h = [...state.history];
      for (let i = h.length - 1; i >= 0; i -= 1) {
        if (h[i]?.type === 'narration') {
          h[i] = { ...h[i], text: nextText };
          return { ...state, history: h };
        }
      }
      return state;
    }

    case 'UPDATE_LAST_NARRATION_IMAGE_TAGS': {
      const h = [...state.history];
      for (let i = h.length - 1; i >= 0; i -= 1) {
        if (h[i]?.type === 'narration') {
          h[i] = {
            ...h[i],
            imageTags: String(action.payload?.imageTags ?? '').slice(0, 280),
            ...(action.payload?.imageMode !== undefined ? { imageMode: action.payload.imageMode || '' } : {}),
            ...(action.payload?.imageNegTags !== undefined ? { imageNegTags: String(action.payload.imageNegTags || '').slice(0, 160) } : {}),
          };
          return { ...state, history: h };
        }
      }
      return state;
    }

    case 'UPDATE_LAST_NARRATION_INFO_SHEET': {
      const patch = action.payload || {};
      const h = [...state.history];
      for (let i = h.length - 1; i >= 0; i -= 1) {
        if (h[i]?.type === 'narration') {
          h[i] = { ...h[i], infoSheet: { ...(h[i].infoSheet || {}), ...patch } };
          return { ...state, history: h };
        }
      }
      return state;
    }

    case 'EDIT_NARRATION': {
      const { index, text } = action.payload || {};
      const nextText = String(text || '').trim();
      if (!nextText) return state;
      const h = [...state.history];
      if (Number.isInteger(index) && index >= 0 && index < h.length && h[index]?.type === 'narration') {
        h[index] = { ...h[index], text: nextText, edited: true };
        return { ...state, history: h };
      }
      return state;
    }

    case 'APPLY_MEMORY_BANK':
      return { ...state, memoryBank: action.payload || state.memoryBank };

    case 'SET_MISSION_ANCHOR': {
      const prev = state.memoryBank || { missionAnchor: '', kv: { hero: {}, npcs: {}, places: {}, quests: {} }, atoms: [], aliases: {}, updatedTurn: state.turn || 0 };
      return { ...state, memoryBank: { ...prev, missionAnchor: String(action.payload || '').trim().slice(0, 260) } };
    }

    case 'DELETE_MEMORY_ATOM': {
      const id = action.payload;
      if (!id || !state.memoryBank?.atoms) return state;
      return {
        ...state,
        memoryBank: {
          ...state.memoryBank,
          atoms: state.memoryBank.atoms.filter(a => a.id !== id),
        },
      };
    }

    case 'ADD_ACTION': {
      const turn = state.turn + 1;
      return {
        ...state,
        turn,
        history: [...state.history, {
          type: 'action',
          text: action.payload.text,
          turn,
          ...(action.payload.speaker ? { speaker: action.payload.speaker } : {}),
          ...(action.payload.intent ? { intent: action.payload.intent } : {}),
          ...(action.payload.suggestedCheck ? { suggestedCheck: action.payload.suggestedCheck } : {}),
        }],
      };
    }

    case 'ADD_SYSTEM': {
      const last = state.history[state.history.length - 1];
      if (last && last.type === 'system' && last.text === action.payload.text) return state;
      return {
        ...state,
        history: [...state.history, { type: 'system', text: action.payload.text, turn: state.turn }],
      };
    }

    case 'ADD_DAY_BREAK_MARKER':
      return {
        ...state,
        history: [...state.history, { type: 'day_break', text: '', day: state.day || 1, turn: state.turn }],
      };

    case 'SET_LOADING':
      return { ...state, loading: action.payload };

    case 'RESTORE_STATE':
      return {
        ...initialState,
        username: action.payload?.username ?? state.username,
        theme: state.theme,
        fontSize: state.fontSize,
        ...action.payload,
        undoStack: Array.isArray(action.payload?.undoStack) ? action.payload.undoStack : [],
        redoStack: [],
        screen: 'game',
        loading: false,
      };

    case 'RESET_TO_SETUP':
      return {
        ...initialState,
        screen: 'setup',
        username: state.username,
        theme: state.theme,
        fontSize: state.fontSize,
      };

    case 'SET_THEME': {
      localStorage.setItem('at_theme', action.payload);
      return { ...state, theme: action.payload };
    }

    case 'SET_FONT_SIZE': {
      localStorage.setItem('at_fontSize', action.payload);
      return { ...state, fontSize: action.payload };
    }

    case 'SET_MODAL':
      return { ...state, activeModal: action.payload };

    case 'SET_TOAST':
      return { ...state, toast: action.payload };

    case 'SET_ACTION_CHOICES': {
      const nextChoices = Array.isArray(action.payload) ? action.payload.slice(0, 3) : [];
      const added = nextChoices
        .map(c => (c?.command || c?.label ? { label: c.label || '', command: c.command || '' } : null))
        .filter(Boolean);
      const history = [...(state.recentChoiceHistory || []), ...added].slice(-12);
      return { ...state, actionChoices: nextChoices, recentChoiceHistory: history };
    }

    // --- Scene Framing (#14) ---
    case 'SET_SCENE_FRAME': {
      return { ...state, flags: { ...state.flags, scene_frame: action.payload } };
    }

    case 'UPDATE_LAST_NARRATION_SPEECH_PLAN': {
      const plan = Array.isArray(action.payload) ? action.payload.slice(0, 8) : [];
      if (!plan.length) return state;
      const h = [...state.history];
      for (let i = h.length - 1; i >= 0; i -= 1) {
        if (h[i]?.type === 'narration') {
          h[i] = { ...h[i], speechPlan: plan };
          return { ...state, history: h };
        }
      }
      return state;
    }

    case 'TOGGLE_MEMORY_RADAR_MUTE': {
      const id = String(action.payload || '');
      if (!id) return state;
      const cur = Array.isArray(state.memoryRadarMuted) ? state.memoryRadarMuted : [];
      const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id].slice(-60);
      return { ...state, memoryRadarMuted: next };
    }

    case 'SET_SAVE_REVISION':
      return { ...state, saveRevision: Number(action.payload) || 0 };

    case 'APPLY_AGENT_ENRICHMENT':
      return applyAgentEnrichment(state, action.payload);

    default:
      return undefined;
  }
}
