import { recordLocationVisit, revealAtlasNode } from '../../../engine/world/world-graph';

function journeyReducer(state, action) {
  switch (action.type) {
    case 'SET_LOCATION': {
      const payloadObj = action.payload && typeof action.payload === 'object';
      const nextLoc = payloadObj ? (action.payload.name || state.currentLocation) : action.payload;
      const existingNodeEnv = state.worldGraph?.nodes?.[nextLoc]?.environment || null;
      const nextEnv = payloadObj ? (action.payload.environment || existingNodeEnv || state.locationEnvironment) : existingNodeEnv;
      const summary = payloadObj ? (action.payload.summary || '') : '';
      const moved = Boolean(nextLoc && nextLoc !== state.currentLocation);
      return {
        ...state,
        currentLocation: nextLoc,
        locationEnvironment: nextEnv,
        ...(moved ? { zoneChemistry: null } : {}),
        worldGraph: recordLocationVisit(state.worldGraph, state.currentLocation, nextLoc, {
          turn: state.turn || 0,
          environment: nextEnv,
          summary,
        }),
      };
    }

    case 'REVEAL_ATLAS_NODE': {
      const p = typeof action.payload === 'string' ? { name: action.payload } : (action.payload || {});
      return {
        ...state,
        worldGraph: revealAtlasNode(state.worldGraph, p.name, { summary: p.summary, environment: p.environment }),
      };
    }

    case 'ADD_DICE_ROLL':
      return { ...state, diceHistory: [...(state.diceHistory || []).slice(-39), action.payload] };

    case 'CLEAR_DICE_HISTORY':
      return { ...state, diceHistory: [] };

    // --- Companions ---

    case 'ADD_COMPANION': {
      const exists = state.companions.find(c => c.name === action.payload.name);
      if (exists) {
        return {
          ...state,
          companions: state.companions.map(c =>
            c.name === action.payload.name ? { ...c, ...action.payload } : c
          ),
        };
      }
      return {
        ...state,
        companions: [...state.companions, {
          ...action.payload,
          name: action.payload.name,
          bond: action.payload.bond ?? 0,
          relationship: action.payload.relationship ?? 0,
          description: action.payload.description || '',
        }],
      };
    }

    case 'UPDATE_COMPANION': {
      return {
        ...state,
        companions: state.companions.map(c =>
          c.name === action.payload.name ? { ...c, ...action.payload } : c
        ),
      };
    }

    case 'REMOVE_COMPANION':
      return { ...state, companions: state.companions.filter(c => c.name !== action.payload) };

    case 'SET_REPUTATION': {
      const rep = { ...state.reputation };
      rep[action.payload.faction] = (rep[action.payload.faction] || 0) + (action.payload.delta || 0);
      return { ...state, reputation: rep };
    }

    case 'ADD_CRAFTING_MATERIAL':
      if (state.craftingMaterials.find(m => m.name === action.payload.name)) return state;
      return { ...state, craftingMaterials: [...state.craftingMaterials, { name: action.payload.name, description: action.payload.description || '' }] };

    case 'REMOVE_CRAFTING_MATERIAL':
      return { ...state, craftingMaterials: state.craftingMaterials.filter(m => m.name !== action.payload) };

    case 'SET_AMBIENT_SOUND':
      return { ...state, ambientSound: action.payload };

    case 'SET_RESOURCE': {
      const { resource, value } = action.payload;
      return { ...state, resources: { ...state.resources, [resource]: Math.max(0, value) } };
    }

    case 'ADJUST_RESOURCE': {
      const { resource, delta } = action.payload || {};
      const amount = Number(delta);
      if (!resource || !Number.isFinite(amount) || amount === 0) return state;
      const current = Number(state.resources?.[resource]) || 0;
      return { ...state, resources: { ...state.resources, [resource]: Math.max(0, current + amount) } };
    }

    case 'CONSUME_RESOURCES': {
      // Daily resource consumption (rations, torches per day)
      const newResources = { ...state.resources };
      newResources.rations = Math.max(0, newResources.rations - 1);
      if (state.sceneType !== 'exploration' && state.sceneType !== 'downtime') {
        newResources.torches = Math.max(0, newResources.torches - 0.5);
      }
      return { ...state, resources: newResources };
    }

    // --- Conditions (#4) ---

    case 'ADD_DOWNTIME_ACTIVITY': {
      if (state.downtimeActivities.find(d => d.activity === action.payload.activity)) return state;
      return { ...state, downtimeActivities: [...state.downtimeActivities, { activity: action.payload.activity, progress: 0, target: action.payload.target || 5, description: action.payload.description || '' }] };
    }

    case 'UPDATE_DOWNTIME': {
      return { ...state, downtimeActivities: state.downtimeActivities.map(d => d.activity === action.payload.activity ? { ...d, progress: Math.min(d.target, d.progress + (action.payload.progress || 1)) } : d) };
    }

    case 'COMPLETE_DOWNTIME': {
      return { ...state, downtimeActivities: state.downtimeActivities.filter(d => d.activity !== action.payload) };
    }

    // --- Morale & Social Combat (#10) ---
    case 'SET_MORALE': {
      return { ...state, moraleState: { ...state.moraleState, [action.payload.name]: { morale: action.payload.morale || 10, disposition: action.payload.disposition || 'neutral', conditions: action.payload.conditions || [] } } };
    }

    case 'UPDATE_MORALE': {
      const current = state.moraleState[action.payload.name] || { morale: 10, disposition: 'neutral', conditions: [] };
      const newMorale = Math.max(0, Math.min(20, current.morale + (action.payload.delta || 0)));
      let disposition = current.disposition;
      if (newMorale <= 3) disposition = 'fleeing';
      else if (newMorale <= 6) disposition = 'wavering';
      else if (newMorale >= 15) disposition = 'confident';
      return { ...state, moraleState: { ...state.moraleState, [action.payload.name]: { ...current, morale: newMorale, disposition } } };
    }

    // --- Lore Discovery (#11) ---
    case 'ADD_LORE_FRAGMENT': {
      if (state.loreFragments.find(l => l.id === action.payload.id)) return state;
      return { ...state, loreFragments: [...state.loreFragments, { id: action.payload.id, theme: action.payload.theme || 'general', text: action.payload.text || '', discovered: false, pieces: action.payload.pieces || 3, found: 0 }] };
    }

    case 'REVEAL_LORE_PIECE': {
      const payload = typeof action.payload === 'string' ? { id: action.payload } : (action.payload || {});
      return { ...state, loreFragments: state.loreFragments.map(l => {
        if (l.id !== payload.id) return l;
        const found = Math.min(l.pieces, l.found + 1);
        return { ...l, found, text: l.text || payload.text || '', discovered: found >= l.pieces };
      }) };
    }

    // --- Scene Illustrations (#15) ---
    default:
      return undefined;
  }
}

export { journeyReducer };
