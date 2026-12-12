const baseStats = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

// Unarmored 10 + DEX, plus the armor value of everything equipped. Magic armor
// only counts once attuned; an unrevealed curse does not penalize AC yet.
function armorClassWithEquipment(state, equipment, curses = state.curses || [], attunedItems = state.attunedItems || [], buffs = state.buffs || []) {
  const dexBonus = Object.values(equipment || {}).reduce((sum, item) => {
    if (!item) return sum;
    if (item.magic && item.requiresAttunement && !attunedItems.includes(item.id)) return sum;
    return sum + (item.statBonuses || [])
      .filter(bonus => bonus.stat === 'dex')
      .reduce((inner, bonus) => inner + (bonus.value || 0), 0);
  }, 0);
  const dexMod = Math.floor((((state.character?.stats?.dex || 10) + dexBonus) - 10) / 2);
  const armorBonus = Object.values(equipment || {}).reduce((sum, item) => {
    if (!item) return sum;
    if (item.magic && item.requiresAttunement && !attunedItems.includes(item.id)) return sum;
    return sum + (item.stats?.armor || 0) + (item.acBonus || 0);
  }, 0);
  const cursePenalty = (curses || []).reduce((sum, curse) =>
    sum + (curse.revealed && curse.effect?.kind === 'ac' ? (curse.effect.value || 0) : 0), 0);
  const buffBonus = (buffs || []).reduce((sum, buff) => sum + (buff.ac || 0), 0);
  return 10 + dexMod + armorBonus + cursePenalty + buffBonus;
}

function curseFromItem(item) {
  const effect = item.curse?.effect;
  return {
    ...(item.curse || {}),
    id: item.curse?.id || `curse_${item.id}`,
    itemId: item.id,
    source: item.name,
    // Passive curses become obvious as soon as they affect AC or bind the item.
    revealed: !!item.curse?.revealed || effect?.kind === 'ac' || effect?.kind === 'binding',
  };
}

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

export const initialState = {
  screen: 'setup',
  username: localStorage.getItem('at_username') || '',
  story: null,
  character: { ...initialCharacter },
  history: [],
  turn: 0,
  flags: {},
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
  companions: [],
  reputation: {},
  timeOfDay: 'morning',
  day: 1,
  weather: 'clear',
  craftingMaterials: [],
  ambientSound: 'none',
  gameStarted: false,
  // New fields
  resources: { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 },
  conditions: [],
  deathSaves: { successes: 0, failures: 0, stable: false },
  progressTracks: [],
  achievements: [],
  oracleHistory: [],
  undoStack: [],
  factions: [],
  calendar: { day: 1, month: 1, year: 1, holiday: null },
  // New fields for 15-feature expansion
  npcMemory: {},
  spellSlots: { level1: { max: 2, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 }, level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 }, level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 } },
  knownSpells: [],
  readyAction: null,
  downtimeActivities: [],
  moraleState: {},
  loreFragments: [],
  activeTraps: [],
  legacyWorld: {},
  campaignArc: { tension: 0, milestones: [], antagonistName: '', antagonistLevel: 0, actClimax: false },
  playerChoices: [],
  establishedRules: {},
  npcVoices: {},
  socialCombat: null,
  sceneIllustrations: [],
  playerGoals: [],
  curses: [],
  attunedItems: [],
  diceHistory: [],
  buffs: [],
  // Tone/currency/session
  narrativeMood: 'epic',
  currencyName: 'gold',
  sessionRecap: null,
  // D&D 5e core character fields
  proficiencyBonus: 2,
  skillProficiencies: [],
  saveProficiencies: [],
  skillExpertise: [],
  featList: [],
  classes: {},
  hitDiceCurrent: 1,
  hitDiceMax: 1,
  exhaustion: 0,
  damageResistances: [],
  damageVulnerabilities: [],
  damageImmunities: [],
  languages: ['Common'],
  senses: { darkvision: 0, special: null },
  armorClass: 10,
  armorType: 'none',
  shield: false,
  concentrating: null,
};

function makeId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export function reducer(state, action) {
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
      const startLocation = story?.startLocation || 'Unknown';
      const startingEquipment = {};
      for (const item of itemsWithIds) {
        if (item.slot && item.slot !== 'none' && !startingEquipment[item.slot]) {
          startingEquipment[item.slot] = item;
        }
      }
      const startingInventory = itemsWithIds.filter(item => !Object.values(startingEquipment).includes(item));
      const dexMod = Math.floor(((character?.stats?.dex || 10) - 10) / 2);
      const startingArmor = Object.values(startingEquipment).reduce((sum, item) => sum + (item.stats?.armor || 0), 0);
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
        character,
        armorClass: 10 + dexMod + startingArmor,
        history: [],
        turn: 0,
        flags: {},
        currentLocation: startLocation,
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
        resources: { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 },
        conditions: [],
        deathSaves: { successes: 0, failures: 0, stable: false },
        progressTracks: [],
        achievements: [],
        oracleHistory: [],
        undoStack: [],
        factions: [],
        calendar: { day: 1, month: 1, year: 1, holiday: null },
        npcMemory: {},
        spellSlots: { level1: { max: 2, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 }, level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 }, level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 } },
        knownSpells: [],
        readyAction: null,
        downtimeActivities: [],
        moraleState: {},
        loreFragments: [],
        activeTraps: [],
        legacyWorld: {},
        campaignArc: { tension: 0, milestones: [], antagonistName: '', antagonistLevel: 0, actClimax: false },
        playerChoices: [],
        establishedRules: {},
        npcVoices: {},
        socialCombat: null,
        sceneIllustrations: [],
        playerGoals: [],
        proficiencyBonus: 2,
        skillProficiencies: [],
        saveProficiencies: [],
        skillExpertise: [],
        featList: [],
        classes: { [character.class]: 1 },
        hitDiceCurrent: 1,
        hitDiceMax: 1,
        exhaustion: 0,
        damageResistances: [],
        damageVulnerabilities: [],
        damageImmunities: [],
        languages: ['Common'],
        senses: { darkvision: 0, special: null },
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

    case 'ADD_ACTION': {
      const turn = state.turn + 1;
      return {
        ...state,
        turn,
        history: [...state.history, { type: 'action', text: action.payload.text, turn }],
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
        history: [...state.history, { type: 'day_break', text: '', turn: state.turn }],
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

    case 'CLEAR_KNOWN_SPELLS':
      return { ...state, knownSpells: [] };

    case 'SET_LOCATION':
      return { ...state, currentLocation: action.payload };

    case 'ADD_ITEM': {
      const item = action.payload;
      if (state.inventory.find(i => i.id === item.id)) return state;
      return { ...state, inventory: [...state.inventory, item] };
    }

    case 'UPDATE_ITEM': {
      const item = action.payload;
      if (!item?.id) return state;
      const update = (it) => (it?.id === item.id ? { ...it, ...item } : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment || {}).map(([slot, it]) => [slot, update(it)]));
      const inventory = state.inventory.map(update);
      return {
        ...state,
        inventory,
        equipment,
        armorClass: armorClassWithEquipment(state, equipment, state.curses, state.attunedItems, state.buffs),
      };
    }

    case 'USE_ITEM_CHARGE': {
      const { itemId, amount = 1 } = action.payload || {};
      const spend = (it) => {
        if (!it || it.id !== itemId || !it.charges) return it;
        return { ...it, charges: { ...it.charges, used: Math.min(it.charges.max, (it.charges.used || 0) + amount) } };
      };
      return {
        ...state,
        inventory: state.inventory.map(spend),
        equipment: Object.fromEntries(Object.entries(state.equipment || {}).map(([slot, it]) => [slot, spend(it)])),
      };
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
      // Cursed gear binds to the wearer the moment it is equipped.
      const equippedItem = item.curse && !item.curse.removed && !item.requiresAttunement
        ? { ...item, curse: { ...item.curse, revealed: true } }
        : item;
      const oldEquipped = state.equipment[slot];
      const newInv = state.inventory.filter(i => i.id !== itemId);
      if (oldEquipped) newInv.push(oldEquipped);
      const equipment = { ...state.equipment, [slot]: equippedItem };
      const curses = (equippedItem.curse && !equippedItem.curse.removed && !state.curses.some(c => c.itemId === item.id && !c.removed))
        ? [...state.curses, curseFromItem(equippedItem)]
        : state.curses;
      return {
        ...state,
        inventory: newInv,
        equipment,
        curses,
        armorClass: armorClassWithEquipment(state, equipment, curses, state.attunedItems),
      };
    }

    case 'UNEQUIP_ITEM': {
      const slot = action.payload;
      const item = state.equipment[slot];
      if (!item) return state;
      const bound = state.curses.some(c => c.itemId === item.id && !c.removed && c.effect?.kind === 'binding');
      if (bound) return state;
      const newEquip = { ...state.equipment };
      delete newEquip[slot];
      return {
        ...state,
        inventory: [...state.inventory, item],
        equipment: newEquip,
        armorClass: armorClassWithEquipment(state, newEquip, state.curses, state.attunedItems),
      };
    }

    case 'ATTUNE_ITEM': {
      const itemId = action.payload?.itemId || action.payload;
      const item = state.inventory.find(i => i.id === itemId) || Object.values(state.equipment).find(i => i?.id === itemId);
      if (!item || !item.requiresAttunement || state.attunedItems.includes(itemId)) return state;
      if (state.attunedItems.length >= 3) return state;
      const attunedItems = [...state.attunedItems, itemId];
      const curses = (item.curse && !item.curse.removed && !state.curses.some(c => c.itemId === item.id && !c.removed))
        ? [...state.curses, curseFromItem({ ...item, curse: { ...item.curse, revealed: true } })]
        : state.curses;
      return {
        ...state,
        attunedItems,
        curses,
        equipment: Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, it?.id === itemId ? { ...it, attuned: true, identified: true } : it])),
        inventory: state.inventory.map(it => it.id === itemId ? { ...it, attuned: true, identified: true } : it),
        armorClass: armorClassWithEquipment(state, state.equipment, curses, attunedItems),
      };
    }

    case 'UNATTUNE_ITEM': {
      const itemId = action.payload?.itemId || action.payload;
      const bound = state.curses.some(c => c.itemId === itemId && !c.removed && c.effect?.kind === 'binding');
      if (bound) return state;
      if (!state.attunedItems.includes(itemId)) return state;
      const attunedItems = state.attunedItems.filter(id => id !== itemId);
      return {
        ...state,
        attunedItems,
        equipment: Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, it?.id === itemId ? { ...it, attuned: false } : it])),
        inventory: state.inventory.map(it => it.id === itemId ? { ...it, attuned: false } : it),
        armorClass: armorClassWithEquipment(state, state.equipment, state.curses, attunedItems),
      };
    }

    case 'ADD_CURSE': {
      const curse = action.payload;
      if (!curse || state.curses.some(c => c.id === curse.id && c.itemId === curse.itemId && !c.removed)) return state;
      const curses = [...state.curses, {
        revealed: false,
        ...curse,
        id: curse.id || `curse_${Date.now().toString(36)}`,
      }];
      const markItem = (it) => (it?.curse ? { ...it, curse: { ...it.curse } } : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, markItem(it)]));
      const inventory = state.inventory.map(markItem);
      return {
        ...state,
        curses,
        equipment,
        inventory,
        armorClass: armorClassWithEquipment(state, equipment, curses, state.attunedItems),
      };
    }

    case 'REVEAL_CURSE': {
      const curseId = action.payload?.id || action.payload;
      const curses = state.curses.map(c => (c.id === curseId ? { ...c, revealed: true } : c));
      return {
        ...state,
        curses,
        armorClass: armorClassWithEquipment(state, state.equipment, curses, state.attunedItems),
      };
    }

    case 'REMOVE_CURSE': {
      const curseId = action.payload?.id || action.payload;
      const target = state.curses.find(c => c.id === curseId && !c.removed);
      if (!target) return state;
      const curses = state.curses.filter(c => c.id !== curseId);
      const clearItem = (it) => (it?.id === target.itemId
        ? { ...it, curse: { ...it.curse, removed: true }, attuned: false }
        : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, clearItem(it)]));
      const inventory = state.inventory.map(clearItem);
      const attunedItems = state.attunedItems.filter(id => id !== target.itemId);
      return {
        ...state,
        curses,
        equipment,
        inventory,
        attunedItems,
        armorClass: armorClassWithEquipment(state, equipment, curses, attunedItems),
      };
    }

    case 'CLEAR_CURSES': {
      const curses = [];
      const clearItem = (it) => (it?.curse ? { ...it, curse: { ...it.curse, removed: true }, attuned: false } : it);
      const equipment = Object.fromEntries(Object.entries(state.equipment).map(([slot, it]) => [slot, clearItem(it)]));
      const inventory = state.inventory.map(clearItem);
      return {
        ...state,
        curses,
        equipment,
        inventory,
        attunedItems: [],
        armorClass: armorClassWithEquipment(state, equipment, curses, []),
      };
    }

    case 'ADD_DICE_ROLL':
      return { ...state, diceHistory: [...(state.diceHistory || []).slice(-39), action.payload] };

    case 'CLEAR_DICE_HISTORY':
      return { ...state, diceHistory: [] };

    case 'ADD_BUFF': {
      const payload = action.payload || {};
      const buff = {
        id: payload.id || payload.name || `buff_${Date.now().toString(36)}`,
        name: payload.name || 'Spell effect',
        ac: payload.ac || 0,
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
      return { ...state, companions: [...state.companions, { name: action.payload.name, bond: 0, relationship: 0, description: action.payload.description || '' }] };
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

    case 'SET_TIME':
      return { ...state, timeOfDay: action.payload };

    case 'SET_WEATHER':
      return { ...state, weather: action.payload };

    case 'INCREMENT_DAY':
      return { ...state, day: state.day + 1, timeOfDay: 'morning', calendar: { ...state.calendar, day: state.calendar.day + 1 } };

    case 'ADD_CRAFTING_MATERIAL':
      if (state.craftingMaterials.find(m => m.name === action.payload.name)) return state;
      return { ...state, craftingMaterials: [...state.craftingMaterials, { name: action.payload.name, description: action.payload.description || '' }] };

    case 'REMOVE_CRAFTING_MATERIAL':
      return { ...state, craftingMaterials: state.craftingMaterials.filter(m => m.name !== action.payload) };

    case 'SET_AMBIENT_SOUND':
      return { ...state, ambientSound: action.payload };

    case 'DAMAGE_CHARACTER': {
      const { amount, bodyPart } = action.payload;
      const newHp = Math.max(0, state.character.hp - amount);
      const statuses = [...(state.character.status || [])];
      if (bodyPart) statuses.push({ bodyPart: bodyPart.part, effect: bodyPart.effect, turns: 1 });
      return {
        ...state,
        character: { ...state.character, hp: newHp, status: statuses },
      };
    }

    case 'CLEAR_STATUSES':
      return { ...state, character: { ...state.character, status: [] } };

    // --- Resources (#2) ---

    case 'SET_RESOURCE': {
      const { resource, value } = action.payload;
      return { ...state, resources: { ...state.resources, [resource]: Math.max(0, value) } };
    }

    case 'ADJUST_RESOURCE': {
      const { resource, delta } = action.payload;
      return { ...state, resources: { ...state.resources, [resource]: Math.max(0, (state.resources[resource] || 0) + delta) } };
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
        .map(c => ({ ...c, duration: c.duration - 1 }))
        .filter(c => c.duration > 0);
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
        ds.failures = Math.min(3, ds.failures + 1);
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

    // --- Progress Tracks (#16) ---

    case 'ADD_PROGRESS_TRACK': {
      const exists = state.progressTracks.find(t => t.id === action.payload.id);
      if (exists) return state;
      return { ...state, progressTracks: [...state.progressTracks, { ...action.payload, progress: 0 }] };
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

    // --- Oracle (#8) ---

    case 'ADD_ORACLE_ENTRY': {
      return {
        ...state,
        oracleHistory: [...state.oracleHistory.slice(-50), action.payload],
      };
    }

    // --- Multi-turn Undo (#11) ---

    case 'PUSH_UNDO_STATE': {
      const src = action.payload?.state || state;
      const snapshot = {
        history: [...src.history],
        turn: src.turn,
        character: { ...src.character, stats: { ...src.character.stats } },
        currentLocation: src.currentLocation,
        inventory: [...src.inventory],
        equipment: { ...src.equipment },
        quests: { active: [...src.quests.active], completed: [...src.quests.completed], failed: [...src.quests.failed] },
        codex: {
          npcs: [...(src.codex?.npcs || [])],
          locations: [...(src.codex?.locations || [])],
          factions: [...(src.codex?.factions || [])],
          terms: [...(src.codex?.terms || [])],
        },
        level: src.level,
        xp: src.xp,
        sceneType: src.sceneType,
        flags: { ...src.flags },
        reputation: { ...src.reputation },
        companions: [...src.companions],
        resources: { ...src.resources },
        conditions: [...src.conditions],
        deathSaves: { ...src.deathSaves },
        timeOfDay: src.timeOfDay,
        day: src.day,
        weather: src.weather,
        craftingMaterials: [...(src.craftingMaterials || [])],
        progressTracks: [...(src.progressTracks || [])],
        achievements: [...(src.achievements || [])],
        oracleHistory: [...(src.oracleHistory || [])],
        spellSlots: { ...src.spellSlots },
        knownSpells: [...src.knownSpells],
        readyAction: src.readyAction,
        moraleState: { ...src.moraleState },
        activeTraps: [...src.activeTraps],
        socialCombat: src.socialCombat,
        campaignArc: { ...src.campaignArc },
        npcMemory: { ...src.npcMemory },
        playerChoices: [...src.playerChoices],
        establishedRules: { ...src.establishedRules },
        downtimeActivities: [...src.downtimeActivities],
        loreFragments: [...src.loreFragments],
        legacyWorld: { ...src.legacyWorld },
        playerGoals: [...src.playerGoals],
        proficiencyBonus: src.proficiencyBonus,
        skillProficiencies: [...src.skillProficiencies],
        saveProficiencies: [...src.saveProficiencies],
        skillExpertise: [...src.skillExpertise],
        featList: [...src.featList],
        classes: { ...src.classes },
        hitDiceCurrent: src.hitDiceCurrent,
        hitDiceMax: src.hitDiceMax,
        exhaustion: src.exhaustion,
        damageResistances: [...src.damageResistances],
        damageVulnerabilities: [...src.damageVulnerabilities],
        damageImmunities: [...src.damageImmunities],
        languages: [...src.languages],
        senses: { ...src.senses },
        armorClass: src.armorClass,
        armorType: src.armorType,
        shield: src.shield,
        concentrating: src.concentrating,
      };
      return { ...state, undoStack: [...state.undoStack.slice(-20), snapshot] };
    }

    case 'POP_UNDO_STATE': {
      if (state.undoStack.length === 0) return state;
      const stack = [...state.undoStack];
      const snapshot = stack.pop();
      return { ...state, ...snapshot, undoStack: stack };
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

    // --- Scene Framing (#14) ---

    // --- NPC Memory (#1) ---
    case 'NPC_MEMORY': {
      const { name, text, speaker, knowledge } = action.payload;
      const existing = state.npcMemory[name] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      const newHistory = [...existing.conversationHistory, { text, speaker: speaker || name, turn: state.turn }].slice(-30);
      const newKnowledge = knowledge ? [...existing.knowledgeAbout.filter(k => k !== knowledge), knowledge].slice(-20) : existing.knowledgeAbout;
      return { ...state, npcMemory: { ...state.npcMemory, [name]: { ...existing, conversationHistory: newHistory, lastMet: state.turn, knowledgeAbout: newKnowledge } } };
    }

    case 'UPDATE_NPC_RELATIONSHIP': {
      const npc = state.npcMemory[action.payload.name] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      return { ...state, npcMemory: { ...state.npcMemory, [action.payload.name]: { ...npc, relationship: Math.max(-10, Math.min(10, npc.relationship + (action.payload.delta || 0))) } } };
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
      return { ...state, loreFragments: [...state.loreFragments, { id: action.payload.id, theme: action.payload.theme || 'general', text: '', discovered: false, pieces: action.payload.pieces || 3, found: 0 }] };
    }

    case 'REVEAL_LORE_PIECE': {
      return { ...state, loreFragments: state.loreFragments.map(l => {
        if (l.id !== action.payload) return l;
        const found = l.found + 1;
        return { ...l, found, text: l.text || action.payload.text || '', discovered: found >= l.pieces };
      }) };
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

    // --- Legacy / World State (#14) ---
    case 'UPDATE_LEGACY_WORLD': {
      return { ...state, legacyWorld: { ...state.legacyWorld, [action.payload.key]: action.payload.value } };
    }

    // --- Campaign Arc & Narrative Tension (#2) ---
    case 'SET_CAMPAIGN_ARC': {
      return { ...state, campaignArc: { ...state.campaignArc, ...action.payload } };
    }

    case 'ADVANCE_TENSION': {
      const t = Math.min(10, state.campaignArc.tension + (action.payload || 1));
      return { ...state, campaignArc: { ...state.campaignArc, tension: t } };
    }

    case 'ADD_MILESTONE': {
      return { ...state, campaignArc: { ...state.campaignArc, milestones: [...state.campaignArc.milestones, { turn: state.turn, description: action.payload }] } };
    }

    // --- Player Agency / Branch Tracking (#5) ---
    case 'RECORD_CHOICE': {
      return { ...state, playerChoices: [...state.playerChoices, { turn: state.turn, choice: action.payload.choice, consequence: action.payload.consequence || '', resolved: false }] };
    }

    case 'RESOLVE_CHOICE': {
      return { ...state, playerChoices: state.playerChoices.map(c => c.turn === action.payload ? { ...c, resolved: true } : c) };
    }

    // --- Rules Consistency (#4) ---
    case 'SET_RULE': {
      return { ...state, establishedRules: { ...state.establishedRules, [action.payload.key]: { rule: action.payload.rule, establishedTurn: state.turn } } };
    }

    // --- NPC Voices (#8) ---
    case 'SET_NPC_VOICE': {
      return { ...state, npcVoices: { ...state.npcVoices, [action.payload.name]: { tone: action.payload.tone || 'neutral', vocabulary: action.payload.vocabulary || '', mannerisms: action.payload.mannerisms || '', topics: action.payload.topics || [] } } };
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

    // --- Scene Illustrations (#15) ---
    case 'ADD_SCENE_ILLUSTRATION': {
      if (state.sceneIllustrations.find(s => s.prompt === action.payload.prompt)) return state;
      return { ...state, sceneIllustrations: [...state.sceneIllustrations.slice(-20), { description: action.payload.description, prompt: action.payload.prompt }] };
    }

    // --- Scene Framing (#14) ---
    case 'SET_SCENE_FRAME': {
      return { ...state, flags: { ...state.flags, scene_frame: action.payload } };
    }

    // --- D&D 5e Core Character ---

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

    // --- Player Goals ---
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

    default:
      return state;
  }
}
