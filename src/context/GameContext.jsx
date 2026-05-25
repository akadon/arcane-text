import { createContext, useContext, useReducer, useCallback } from 'react';

/**
 * @typedef {Object} GameState
 * @property {'setup'|'game'} screen
 * @property {string} username
 * @property {Object|null} story - { id, title, author, description, startPrompt, difficulty, genre }
 * @property {Object} character - { name, sex, race, class, background, description, hp, maxHp, stats, status[] }
 * @property {Array<{type:'narration'|'action'|'system', text:string, turn:number}>} history
 * @property {number} turn
 * @property {Object<string,any>} flags
 * @property {Object<string,Object>} npcs
 * @property {Object<string,Object>} locations
 * @property {string} currentLocation
 * @property {Array<Object>} inventory
 * @property {Object<string,Object>} equipment
 * @property {{active:Array, completed:Array, failed:Array}} quests
 * @property {{npcs:Array, locations:Array, factions:Array, terms:Array}} codex
 * @property {number} level
 * @property {number} xp
 * @property {boolean} loading
 * @property {'dark'|'light'} theme
 * @property {'small'|'medium'|'large'} fontSize
 * @property {string|null} activeModal
 * @property {string|null} toast
 * @property {'exploration'|'combat'|'dialogue'|'downtime'} sceneType
 * @property {number} act
 * @property {'Easy'|'Medium'|'Hard'} difficulty
 * @property {'classic'|'enhanced'|'literary'} narrativeVerbosity
 * @property {boolean} tutorialSeen
 * @property {Object<string,Object>} puzzleNodes
 */

const GameContext = createContext(null);

const baseStats = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

const initialCharacter = {
  name: '',
  sex: '',
  race: 'Human',
  class: '',
  background: '',
  description: '',
  hp: 100,
  maxHp: 100,
  stats: { ...baseStats },
  status: [],
};

const initialState = {
  screen: 'setup',
  username: localStorage.getItem('at_username') || '',
  story: null,
  character: { ...initialCharacter },
  history: [],
  turn: 0,
  flags: {},
  npcs: {},
  locations: {},
  currentLocation: 'Unknown',
  inventory: [],
  equipment: {},
  quests: { active: [], completed: [], failed: [] },
  codex: { npcs: [], locations: [], factions: [], terms: [] },
  level: 1,
  xp: 0,
  loading: false,
  theme: localStorage.getItem('at_theme') || 'dark',
  fontSize: localStorage.getItem('at_fontSize') || 'large',
  activeModal: null,
  toast: null,
  sceneType: 'exploration',
  act: 1,
  difficulty: 'Medium',
  narrativeVerbosity: 'enhanced',
  tutorialSeen: false,
  puzzleNodes: {},
};

function makeId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function reducer(state, action) {
  switch (action.type) {
    case 'SET_USERNAME':
      localStorage.setItem('at_username', action.payload);
      return { ...state, username: action.payload };

    case 'START_GAME': {
      const { story, character, startingItems, difficulty } = action.payload;
      const itemsWithIds = (startingItems || []).map(item => ({
        ...item,
        id: makeId(item.name) + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        equipped: false,
      }));
      return {
        ...state,
        screen: 'game',
        story,
        character,
        history: [],
        turn: 0,
        flags: {},
        npcs: {},
        locations: {},
        currentLocation: 'Unknown',
        inventory: itemsWithIds,
        equipment: {},
        quests: { active: [], completed: [], failed: [] },
        codex: { npcs: [], locations: [], factions: [], terms: [] },
        level: 1,
        xp: 0,
        sceneType: 'exploration',
        act: 1,
        difficulty: difficulty || 'Medium',
        puzzleNodes: {},
      };
    }

    case 'SET_SCENE_TYPE':
      return { ...state, sceneType: action.payload };

    case 'SET_ACT':
      return { ...state, act: action.payload };

    case 'SET_DIFFICULTY':
      return { ...state, difficulty: action.payload };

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
        history: [...h, { type: 'narration', text: action.payload.text, turn: state.turn }],
      };
    }

    case 'ADD_ACTION':
      return {
        ...state,
        history: [...state.history, { type: 'action', text: action.payload.text, turn: state.turn }],
      };

    case 'ADD_SYSTEM':
      return {
        ...state,
        history: [...state.history, { type: 'system', text: action.payload.text, turn: state.turn }],
      };

    case 'UPDATE_CHARACTER':
      return {
        ...state,
        character: { ...state.character, ...action.payload },
      };

    case 'UPDATE_STAT': {
      const { stat, delta } = action.payload;
      const current = state.character.stats?.[stat] ?? 10;
      return {
        ...state,
        character: {
          ...state.character,
          stats: { ...state.character.stats, [stat]: Math.max(1, current + delta) },
        },
      };
    }

    case 'SET_LOCATION':
      return { ...state, currentLocation: action.payload };

    case 'ADD_ITEM': {
      const item = action.payload;
      if (state.inventory.find(i => i.id === item.id)) return state;
      return { ...state, inventory: [...state.inventory, item] };
    }

    case 'REMOVE_ITEM':
      return {
        ...state,
        inventory: state.inventory.filter(i => i.id !== action.payload),
        equipment: Object.fromEntries(
          Object.entries(state.equipment).filter(([, v]) => v !== action.payload)
        ),
      };

    case 'EQUIP_ITEM': {
      const { slot, itemId } = action.payload;
      const item = state.inventory.find(i => i.id === itemId);
      if (!item) return state;
      const oldEquipped = state.equipment[slot];
      const newInv = state.inventory.filter(i => i.id !== itemId);
      if (oldEquipped) newInv.push(oldEquipped);
      return {
        ...state,
        inventory: newInv,
        equipment: { ...state.equipment, [slot]: item },
      };
    }

    case 'UNEQUIP_ITEM': {
      const slot = action.payload;
      const item = state.equipment[slot];
      if (!item) return state;
      const newEquip = { ...state.equipment };
      delete newEquip[slot];
      return {
        ...state,
        inventory: [...state.inventory, item],
        equipment: newEquip,
      };
    }

    case 'ADD_QUEST': {
      const quest = action.payload;
      const existing = [...state.quests.active, ...state.quests.completed, ...state.quests.failed]
        .find(q => q.title === quest.title);
      if (existing) {
        if (quest.status === 'completed' && state.quests.active.find(q => q.title === quest.title)) {
          const importance = existing.importance || quest.importance;
          return {
            ...state,
            quests: {
              ...state.quests,
              active: state.quests.active.filter(q => q.title !== quest.title),
              completed: [...state.quests.completed, { ...existing, ...quest, importance }],
            },
          };
        }
        if (quest.status === 'failed' && state.quests.active.find(q => q.title === quest.title)) {
          return {
            ...state,
            quests: {
              ...state.quests,
              active: state.quests.active.filter(q => q.title !== quest.title),
              failed: [...state.quests.failed, { ...existing, ...quest }],
            },
          };
        }
        return {
          ...state,
          quests: {
            ...state.quests,
            active: state.quests.active.map(q =>
              q.title === quest.title ? { ...q, ...quest } : q
            ),
          },
        };
      }
      if (quest.status === 'completed') {
        return { ...state, quests: { ...state.quests, completed: [...state.quests.completed, quest] } };
      }
      if (quest.status === 'failed') {
        return { ...state, quests: { ...state.quests, failed: [...state.quests.failed, quest] } };
      }
      return { ...state, quests: { ...state.quests, active: [...state.quests.active, quest] } };
    }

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

    case 'ADD_XP': {
      const amount = action.payload;
      let xp = state.xp + amount;
      let level = state.level;
      let bonusHp = 0;

      while (xp >= level * 100) {
        xp -= level * 100;
        level++;
        bonusHp += 10;
      }

      if (level > state.level) {
        return {
          ...state,
          xp,
          level,
          character: {
            ...state.character,
            maxHp: state.character.maxHp + bonusHp,
            hp: state.character.hp + bonusHp,
          },
        };
      }
      return { ...state, xp };
    }

    case 'SET_LOADING':
      return { ...state, loading: action.payload };

    case 'RESTORE_STATE':
      return { ...state, ...action.payload, screen: 'game', loading: false };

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

    default:
      return state;
  }
}

export function GameProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const act = useCallback((type, payload) => dispatch({ type, payload }), []);

  return (
    <GameContext.Provider value={{ state, dispatch: act }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be inside GameProvider');
  return ctx;
}
