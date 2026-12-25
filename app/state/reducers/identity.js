import { findTransformationStage } from '../../../engine/world/transformations';
import { armorClassWithEquipment } from '../equipment.js';

function identityReducer(state, action) {
  switch (action.type) {
    case 'UPDATE_CHARACTER': {
      const character = { ...state.character, ...action.payload };
      const healed = typeof character.hp === 'number' && character.hp > 0;
      const combat = state.combat?.active && typeof character.hp === 'number'
        ? { ...state.combat, playerHp: character.hp }
        : state.combat;
      return {
        ...state,
        character,
        combat,
        deathSaves: healed ? { successes: 0, failures: 0, stable: false } : state.deathSaves,
      };
    }

    case 'UPDATE_CHARACTER_FORM': {
      const nextForm = action.payload.form || '';
      const stageMatch = findTransformationStage(nextForm);
      const isBaseline = !nextForm || /^(human|baseline)$/i.test(nextForm.trim());
      const nextTags = isBaseline
        ? []
        : (action.payload.tags || stageMatch?.tree?.tags || state.character?.formTags || []);
      const nextCharacter = {
        ...state.character,
        form: nextForm,
        formDescription: action.payload.description || '',
        formTags: [...new Set(nextTags)],
      };
      return {
        ...state,
        character: nextCharacter,
        armorClass: armorClassWithEquipment({ ...state, character: nextCharacter }, state.equipment, state.curses, state.attunedItems, state.buffs),
      };
    }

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

    case 'CLEAR_KNOWN_SPELLS':
      return { ...state, knownSpells: [] };

    case 'SET_CHARACTER_PORTRAIT': {
      const portrait = action.payload;
      if (portrait?.skipHistory) {
        const cleanPortrait = { ...portrait };
        delete cleanPortrait.skipHistory;
        return { ...state, characterPortrait: cleanPortrait };
      }
      const formLabel = portrait?.form || state.character?.form || 'Baseline';
      const entry = (portrait?.url || portrait?.mediaHash) ? {
        id: `morph_${Date.now().toString(36)}`,
        form: formLabel,
        stage: portrait.stage ?? 0,
        url: portrait.url,
        mediaHash: portrait.mediaHash || null,
        promptSignature: portrait.promptSignature || '',
        turn: state.turn || 0,
        createdAt: portrait.createdAt || new Date().toISOString(),
      } : null;
      const history = entry
        ? [...(state.portraitHistory || []).filter(p => p.promptSignature !== entry.promptSignature), entry].slice(-12)
        : (state.portraitHistory || []);
      return { ...state, characterPortrait: portrait, portraitHistory: history };
    }

    // --- D&D 5e Core Character ---

    case 'SET_GOAL': {
      const goal = {
        id: 'goal_' + Date.now().toString(36),
        title: action.payload.title,
        description: action.payload.description || '',
        status: 'active',
        createdAt: state.turn,
        resolvedAt: null,
        resolution: '',
      };
      return { ...state, playerGoals: [...state.playerGoals, goal] };
    }

    case 'UPDATE_GOAL_STATUS': {
      return {
        ...state,
        playerGoals: state.playerGoals.map(g =>
          g.id === action.payload.id
            ? { ...g, status: action.payload.status, resolvedAt: state.turn, resolution: action.payload.resolution || '' }
            : g
        ),
      };
    }

    case 'REMOVE_GOAL':
      return { ...state, playerGoals: state.playerGoals.filter(g => g.id !== action.payload) };

    case 'SET_MOOD':
      return { ...state, narrativeMood: action.payload };

    case 'SET_CURRENCY_NAME':
      return { ...state, currencyName: action.payload };

    case 'SET_SESSION_RECAP':
      return { ...state, sessionRecap: action.payload };

    case 'SET_PENDING_DEFENSES':
      return { ...state, pendingDefenses: Array.isArray(action.payload) ? action.payload : [] };

    case 'SET_GUIDED_MODE':
      return { ...state, guidedMode: Boolean(action.payload) };

    default:
      return undefined;
  }
}

export { identityReducer };
