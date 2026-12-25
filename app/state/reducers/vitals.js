import { armorClassWithEquipment } from '../equipment.js';
import { getHPOnLevelUp, getProficiencyBonus } from '../../../engine/rules/character-systems';

function vitalsReducer(state, action) {
  switch (action.type) {
    case 'DAMAGE_CHARACTER': {
      const { amount, bodyPart } = action.payload || {};
      const damage = Math.max(0, Number(amount) || 0);
      const newHp = Math.max(0, state.character.hp - damage);
      const statuses = [...(state.character.status || [])];
      if (bodyPart) statuses.push({ bodyPart: bodyPart.part, effect: bodyPart.effect, turns: 1 });
      const combat = state.combat?.active ? { ...state.combat, playerHp: newHp } : state.combat;
      return {
        ...state,
        character: { ...state.character, hp: newHp, status: statuses },
        combat,
        deathSaves: newHp <= 0 && state.character.hp > 0 ? { successes: 0, failures: 0, stable: false } : state.deathSaves,
      };
    }

    case 'CLEAR_STATUSES':
      return { ...state, character: { ...state.character, status: [] } };

    // --- Resources (#2) ---

    case 'ADD_CONDITION': {
      const exists = state.conditions.find(c => c.name === action.payload.name);
      if (exists) {
        return {
          ...state,
          conditions: state.conditions.map(c =>
            c.name === action.payload.name ? { ...c, duration: Math.max(c.duration, action.payload.duration || 1) } : c
          ),
        };
      }
      return { ...state, conditions: [...state.conditions, { name: action.payload.name, source: action.payload.source || 'unknown', duration: action.payload.duration || 1 }] };
    }

    case 'REMOVE_CONDITION':
      return { ...state, conditions: state.conditions.filter(c => c.name !== action.payload) };

    case 'TICK_CONDITIONS': {
      const ticked = state.conditions
        .map(c => ({ ...c, duration: typeof c.duration === 'number' ? c.duration - 1 : c.duration }))
        .filter(c => typeof c.duration !== 'number' || c.duration > 0);
      return { ...state, conditions: ticked };
    }

    // --- Death Saves (#6) ---

    case 'ADD_DEATH_SAVE': {
      const { success } = action.payload;
      const ds = { ...state.deathSaves };
      if (success) {
        ds.successes = Math.min(3, ds.successes + 1);
        if (ds.successes >= 3) ds.stable = true;
      } else {
        ds.failures = Math.min(3, ds.failures + (action.payload.losses === 2 ? 2 : 1));
      }
      return { ...state, deathSaves: ds };
    }

    case 'RESET_DEATH_SAVES':
      return { ...state, deathSaves: { successes: 0, failures: 0, stable: false } };

    case 'STABILIZE_CHARACTER': {
      const hp = Math.max(1, state.character.hp);
      return {
        ...state,
        character: { ...state.character, hp },
        deathSaves: { successes: 0, failures: 0, stable: true },
        conditions: [...state.conditions, { name: 'unconscious', source: 'stabilized', duration: 1 }],
      };
    }

    // --- Spell Slots & Vancian Magic (#6) ---
    case 'SET_SPELL_SLOTS': {
      const slots = { ...state.spellSlots };
      for (const [level, cfg] of Object.entries(action.payload)) {
        slots[level] = { max: cfg.max, used: cfg.used || 0 };
      }
      return { ...state, spellSlots: slots };
    }

    case 'USE_SPELL_SLOT': {
      const level = `level${action.payload}`;
      const slot = state.spellSlots[level];
      if (!slot || slot.used >= slot.max) return state;
      return { ...state, spellSlots: { ...state.spellSlots, [level]: { ...slot, used: slot.used + 1 } } };
    }

    case 'RESTORE_SPELL_SLOTS': {
      const restored = { ...state.spellSlots };
      for (const key of Object.keys(restored)) {
        if (restored[key].max > 0) restored[key] = { ...restored[key], used: action.payload === 'long' ? 0 : Math.max(0, restored[key].used - Math.ceil(restored[key].max / 2)) };
      }
      return { ...state, spellSlots: restored };
    }

    case 'ADD_KNOWN_SPELL': {
      if (state.knownSpells.find(s => s.name === action.payload.name)) return state;
      return { ...state, knownSpells: [...state.knownSpells, { name: action.payload.name, level: action.payload.level || 0, school: action.payload.school || 'evocation', prepared: action.payload.prepared ?? false }] };
    }

    case 'PREPARE_SPELL': {
      return { ...state, knownSpells: state.knownSpells.map(s => s.name === action.payload ? { ...s, prepared: !s.prepared } : s) };
    }

    // --- Reaction System (#7) ---
    case 'SET_READY_ACTION': {
      return { ...state, readyAction: { action: action.payload.action, trigger: action.payload.trigger, expiresTurn: state.turn + 3 } };
    }

    case 'CLEAR_READY_ACTION':
      return { ...state, readyAction: null };

    // --- Downtime Activities (#9) ---
    case 'SET_PROFICIENCY_BONUS':
      return { ...state, proficiencyBonus: action.payload };

    case 'ADD_SKILL_PROFICIENCY': {
      if (state.skillProficiencies.includes(action.payload)) return state;
      return { ...state, skillProficiencies: [...state.skillProficiencies, action.payload] };
    }

    case 'ADD_SAVE_PROFICIENCY': {
      if (state.saveProficiencies.includes(action.payload)) return state;
      return { ...state, saveProficiencies: [...state.saveProficiencies, action.payload] };
    }

    case 'ADD_SKILL_EXPERTISE': {
      if (state.skillExpertise.includes(action.payload)) return state;
      return { ...state, skillExpertise: [...state.skillExpertise, action.payload] };
    }

    case 'ADD_FEAT': {
      if (state.featList.includes(action.payload)) return state;
      return { ...state, featList: [...state.featList, action.payload] };
    }

    case 'MULTICLASS': {
      const { className, level } = action.payload;
      return { ...state, classes: { ...state.classes, [className]: (state.classes[className] || 0) + (level || 1) } };
    }

    case 'SET_HIT_DICE':
      return { ...state, hitDiceCurrent: action.payload.current ?? state.hitDiceCurrent, hitDiceMax: action.payload.max ?? state.hitDiceMax };

    case 'SPEND_HIT_DICE': {
      const spent = Math.min(state.hitDiceCurrent, action.payload || 1);
      return { ...state, hitDiceCurrent: Math.max(0, state.hitDiceCurrent - spent) };
    }

    case 'RESTORE_HIT_DICE': {
      const restored = Math.min(state.hitDiceMax, state.hitDiceCurrent + Math.max(1, Math.floor(state.hitDiceMax / 2)));
      return { ...state, hitDiceCurrent: restored };
    }

    case 'SET_EXHAUSTION':
      return { ...state, exhaustion: Math.max(0, Math.min(6, action.payload)) };

    case 'ADD_DAMAGE_RESISTANCE': {
      if (state.damageResistances.includes(action.payload)) return state;
      return { ...state, damageResistances: [...state.damageResistances, action.payload] };
    }

    case 'ADD_DAMAGE_VULNERABILITY': {
      if (state.damageVulnerabilities.includes(action.payload)) return state;
      return { ...state, damageVulnerabilities: [...state.damageVulnerabilities, action.payload] };
    }

    case 'ADD_DAMAGE_IMMUNITY': {
      if (state.damageImmunities.includes(action.payload)) return state;
      return { ...state, damageImmunities: [...state.damageImmunities, action.payload] };
    }

    case 'ADD_LANGUAGE': {
      if (state.languages.includes(action.payload)) return state;
      return { ...state, languages: [...state.languages, action.payload] };
    }

    case 'SET_SENSES':
      return { ...state, senses: { ...state.senses, ...action.payload } };

    case 'SET_ARMOR_CLASS':
      return { ...state, armorClass: action.payload };

    case 'SET_ARMOR_TYPE':
      return { ...state, armorType: action.payload };

    case 'SET_SHIELD':
      return { ...state, shield: action.payload };

    case 'SET_CONCENTRATING':
      return { ...state, concentrating: action.payload };

    case 'CLEAR_CONCENTRATION': {
      const buffs = (state.buffs || []).filter(buff => !buff.concentration);
      return {
        ...state,
        concentrating: null,
        buffs,
        armorClass: armorClassWithEquipment(state, state.equipment, state.curses, state.attunedItems, buffs),
      };
    }

    case 'COVER':
      return { ...state, cover: Math.max(0, Math.min(5, Number(action.payload) || 0)) };

    case 'LEVEL_UP': {
      const newLevel = state.level + 1;
      const newProfBonus = action.payload.profBonus || state.proficiencyBonus;
      const hpGain = action.payload.hpGain || 5;
      const newMaxHp = state.character.maxHp + hpGain;
      const classes = { ...state.classes };
      const primaryClass = Object.keys(classes)[0] || state.character.class;
      classes[primaryClass] = (classes[primaryClass] || 0) + 1;
      return {
        ...state,
        level: newLevel,
        proficiencyBonus: newProfBonus,
        hitDiceMax: state.hitDiceMax + 1,
        hitDiceCurrent: state.hitDiceCurrent + 1,
        classes,
        character: {
          ...state.character,
          maxHp: newMaxHp,
          hp: newMaxHp,
        },
      };
    }

    case 'ADD_XP': {
      const amount = Math.floor(Number(action.payload));
      if (!Number.isFinite(amount) || amount <= 0) return state;
      let xp = (state.xp || 0) + amount;
      let level = state.level || 1;
      let bonusHp = 0;
      const className = state.character?.class || 'Adventurer';
      const conMod = Math.floor((((state.character?.stats?.con || 10) - 10) / 2));

      while (xp >= level * 100) {
        xp -= level * 100;
        level++;
        bonusHp += getHPOnLevelUp(className, conMod);
      }

      if (level > state.level) {
        const maxHp = state.character.maxHp + bonusHp;
        return {
          ...state,
          xp,
          level,
          proficiencyBonus: getProficiencyBonus(level),
          hitDiceMax: level,
          hitDiceCurrent: Math.min(level, (state.hitDiceCurrent || 0) + (level - state.level)),
          character: {
            ...state.character,
            maxHp,
            hp: Math.min(maxHp, state.character.hp + bonusHp),
          },
        };
      }
      return { ...state, xp };
    }

    // --- Player Goals ---
    default:
      return undefined;
  }
}

export { vitalsReducer };
