import { armorClassWithEquipment } from '../equipment.js';

export function combatReducer(state, action) {
  switch (action.type) {
    case 'SET_COMBAT':
      return { ...state, combat: action.payload, sceneType: action.payload?.active ? 'combat' : state.sceneType };

    case 'UPDATE_COMBAT':
      if (!state.combat) return state;
      return { ...state, combat: { ...state.combat, ...action.payload } };

    case 'END_COMBAT':
      return { ...state, combat: null, sceneType: state.sceneType === 'combat' ? 'exploration' : state.sceneType };

    case 'ADD_BUFF': {
      const payload = action.payload || {};
      const buff = {
        id: payload.id || payload.name || `buff_${Date.now().toString(36)}`,
        name: payload.name || 'Spell effect',
        ac: payload.ac || 0,
        acMode: payload.acMode || 'add',
        base: payload.base || null,
        rounds: payload.rounds || 10,
        duration: payload.duration || null,
        concentration: !!payload.concentration,
        resistance: payload.resistance || null,
        note: payload.note || '',
      };
      const buffs = [...(state.buffs || []).filter(b => b.id !== buff.id), buff];
      return { ...state, buffs, armorClass: armorClassWithEquipment(state, state.equipment, state.curses, state.attunedItems, buffs) };
    }

    case 'TICK_BUFFS': {
      const buffs = (state.buffs || [])
        .map(b => ({ ...b, rounds: typeof b.rounds === 'number' ? b.rounds - 1 : b.rounds }))
        .filter(b => b.rounds === null || b.rounds === undefined || b.rounds > 0);
      return { ...state, buffs, armorClass: armorClassWithEquipment(state, state.equipment, state.curses, state.attunedItems, buffs) };
    }

    case 'CLEAR_BUFFS':
      return { ...state, buffs: [], armorClass: armorClassWithEquipment(state, state.equipment, state.curses, state.attunedItems, []) };

    case 'ADD_QUEST': {
      const quest = { ...action.payload, title: String(action.payload?.title || '').trim() };
      if (!quest.title) return state;
      const titleKey = (title) => String(title || '').trim().toLowerCase();
      const key = titleKey(quest.title);
      const mergeObjectives = (prev = [], next = []) => {
        const merged = Array.isArray(prev) ? prev.map(o => ({ ...o })) : [];
        for (const obj of (Array.isArray(next) ? next : [])) {
          const text = String(obj?.text || '').trim();
          if (!text) continue;
          const idx = merged.findIndex(m => String(m.text || '').trim().toLowerCase() === text.toLowerCase());
          if (idx >= 0) merged[idx] = { ...merged[idx], done: Boolean(merged[idx].done || obj.done) };
          else merged.push({ text, done: Boolean(obj.done) });
        }
        return merged;
      };
      const existing = [...state.quests.active, ...state.quests.completed, ...state.quests.failed]
        .find(q => titleKey(q.title) === key);
      if (existing) {
        const mergedQuest = {
          ...existing,
          ...quest,
          description: quest.description || existing.description || '',
          objectives: mergeObjectives(existing.objectives, quest.objectives),
        };
        if (quest.status === 'completed' && state.quests.active.find(q => titleKey(q.title) === key)) {
          const importance = existing.importance || quest.importance;
          return {
            ...state,
            quests: {
              ...state.quests,
              active: state.quests.active.filter(q => titleKey(q.title) !== key),
              completed: [...state.quests.completed, { ...mergedQuest, importance }],
            },
          };
        }
        if (quest.status === 'failed' && state.quests.active.find(q => titleKey(q.title) === key)) {
          return {
            ...state,
            quests: {
              ...state.quests,
              active: state.quests.active.filter(q => titleKey(q.title) !== key),
              failed: [...state.quests.failed, mergedQuest],
            },
          };
        }
        return {
          ...state,
          quests: {
            ...state.quests,
            active: state.quests.active.map(q =>
              titleKey(q.title) === key ? mergedQuest : q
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

    case 'REMOVE_QUEST': {
      const target = String(action.payload?.title || action.payload || '').trim().toLowerCase();
      if (!target) return state;
      const keep = (list = []) => list.filter(q => String(q.title || '').trim().toLowerCase() !== target);
      return {
        ...state,
        quests: {
          active: keep(state.quests?.active),
          completed: keep(state.quests?.completed),
          failed: keep(state.quests?.failed),
        },
      };
    }

    // --- Progress Tracks (#16) ---

    case 'ADD_PROGRESS_TRACK': {
      const payload = action.payload || {};
      if (!payload.id) return state;
      const exists = state.progressTracks.find(t => t.id === payload.id);
      if (exists) return state;
      return { ...state, progressTracks: [...state.progressTracks, { name: payload.id, ...payload, max: Math.max(1, Number(payload.max) || 100), progress: 0 }] };
    }

    case 'UPDATE_PROGRESS_TRACK': {
      const { id, progress } = action.payload;
      return {
        ...state,
        progressTracks: state.progressTracks.map(t =>
          t.id === id ? { ...t, progress: Math.min(t.max, Math.max(0, progress)) } : t
        ),
      };
    }

    case 'COMPLETE_PROGRESS_TRACK': {
      return {
        ...state,
        progressTracks: state.progressTracks.filter(t => t.id !== action.payload),
      };
    }

    // --- Achievements (#26) ---

    case 'UNLOCK_ACHIEVEMENT': {
      const exists = state.achievements.find(a => a.id === action.payload.id);
      if (exists) return state;
      return {
        ...state,
        achievements: [...state.achievements, { ...action.payload, unlockedAt: state.turn }],
        toast: `Achievement: ${action.payload.name}`,
      };
    }

    // --- Factions (#19) ---

    case 'SET_FACTION_STANDING': {
      const { name, standing, description } = action.payload;
      const exists = state.factions.find(f => f.name === name);
      if (exists) {
        return {
          ...state,
          factions: state.factions.map(f =>
            f.name === name ? { ...f, standing: Math.max(-10, Math.min(10, f.standing + (standing || 0))) } : f
          ),
        };
      }
      return { ...state, factions: [...state.factions, { name, standing: standing || 0, description: description || '' }] };
    }

    // --- Social Combat (#10) ---
    case 'START_SOCIAL_COMBAT': {
      return { ...state, socialCombat: { opponent: action.payload.opponent, stakes: action.payload.stakes || '', progress: 0, target: action.payload.target || 5, phase: 'opening' } };
    }

    case 'UPDATE_SOCIAL_COMBAT': {
      if (!state.socialCombat) return state;
      const sc = { ...state.socialCombat, progress: Math.max(0, Math.min(state.socialCombat.target, state.socialCombat.progress + (action.payload.delta || 0))) };
      if (sc.progress >= sc.target) sc.phase = 'victory';
      else if (sc.progress <= -sc.target) sc.phase = 'defeat';
      else if (Math.abs(sc.progress) >= sc.target * 0.5) sc.phase = 'intense';
      return { ...state, socialCombat: sc };
    }

    case 'END_SOCIAL_COMBAT': {
      return { ...state, socialCombat: null };
    }

    // --- Hazard/Trap System (#12) ---
    case 'ADD_TRAP': {
      if (state.activeTraps.find(t => t.id === action.payload.id)) return state;
      return { ...state, activeTraps: [...state.activeTraps, { id: action.payload.id, name: action.payload.name, type: action.payload.type || 'mechanical', dc: action.payload.dc || 12, detected: false, disarmed: false, clues: action.payload.clues || [] }] };
    }

    case 'DETECT_TRAP': {
      return { ...state, activeTraps: state.activeTraps.map(t => t.id === action.payload ? { ...t, detected: true } : t) };
    }

    case 'DISARM_TRAP': {
      return { ...state, activeTraps: state.activeTraps.map(t => t.id === action.payload ? { ...t, disarmed: true } : t) };
    }

    case 'REMOVE_TRAP': {
      return { ...state, activeTraps: state.activeTraps.filter(t => t.id !== action.payload) };
    }

    default:
      return undefined;
  }
}
