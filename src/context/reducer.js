import { startingAbilities } from '../engine/hero';
import { getHPOnLevelUp, getProficiencyBonus } from '../services/character-systems';
import { emptyWorldGraph, recordLocationVisit, revealAtlasNode } from '../services/world-graph';
import { buildOpenWorld } from '../engine/world-genesis';
import { advanceAllFactions } from '../services/factions';
import { createSeededRng, seedFromInput } from '../services/prng';
import { applyStatePatch, computeStatePatch, createPatchTimelineEntry, snapshotGameState } from '../services/patch-undo';
import { findTransformationStage, getTransformationAcBonus } from '../services/transformations';
import { computeRiftExchangeRate } from '../services/salvage-forge';
import { createAnatomyGraph } from '../services/anatomy-graph';

const baseStats = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

function itemIsActiveForAC(item, attunedItems) {
  if (!item) return false;
  if (item.identified === false) return false;
  if (item.requiresAttunement && !attunedItems.includes(item.id)) return false;
  return true;
}

function armorCategory(item) {
  const text = `${item.armorType || ''} ${item.key || ''} ${item.name || ''}`.toLowerCase();
  if (/plate|chain.?mail|ring.?mail|splint/.test(text)) return 'heavy';
  if (/hide|chain.?shirt|scale|breastplate|half.?plate/.test(text)) return 'medium';
  if (/padded|leather|studded/.test(text)) return 'light';
  return 'none';
}

// Armor sets the base AC (DEX capped by category); shields add +2; magic
// bonuses, buffs and revealed curses are added on top. Unknown items and
// unattuned magic items contribute nothing.
function armorClassWithEquipment(state, equipment, curses = state.curses || [], attunedItems = state.attunedItems || [], buffs = state.buffs || []) {
  let base = 10;
  let dexCap = Infinity;
  let misc = 0;
  let hasBodyArmor = false;

  for (const [slot, item] of Object.entries(equipment || {})) {
    if (!itemIsActiveForAC(item, attunedItems)) continue;
    const shield = item.shield || /shield/i.test(item.name || '') || /shield/i.test(item.key || '') || (slot === 'offhand' && item.category === 'shield');
    if (shield) {
      misc += 2;
      continue;
    }
    const statsArmor = Number(item.stats?.armor || 0);
    const explicitBase = Number(item.armorBase || 0);
    const bodyArmor = slot === 'chest' || slot === 'body' || item.armorBase || (item.type === 'armor' && statsArmor >= 10);
    if (bodyArmor) {
      const candidate = explicitBase || (statsArmor >= 10 ? statsArmor : 0);
      if (candidate > base) {
        base = candidate;
        hasBodyArmor = true;
        const category = armorCategory(item);
        dexCap = category === 'heavy' ? 0 : category === 'medium' ? 2 : Infinity;
      } else if (statsArmor > 0 && !explicitBase) {
        misc += statsArmor;
      }
    } else {
      misc += statsArmor;
    }
    misc += Number(item.acBonus || 0);
  }

  const setArmor = (buffs || []).find(buff => buff.acMode === 'set' && buff.base);
  if (setArmor && !hasBodyArmor) {
    base = Math.max(base, Number(setArmor.base) || 0);
    dexCap = Infinity;
  }

  const dexBonus = Object.values(equipment || {}).reduce((sum, item) => {
    if (!itemIsActiveForAC(item, attunedItems)) return sum;
    return sum + (item.statBonuses || [])
      .filter(bonus => bonus.stat === 'dex')
      .reduce((inner, bonus) => inner + (bonus.value || 0), 0);
  }, 0);
  const dexMod = Math.min(dexCap, Math.floor((((state.character?.stats?.dex || 10) + dexBonus) - 10) / 2));
  const cursePenalty = (curses || []).reduce((sum, curse) =>
    sum + (curse.revealed && curse.effect?.kind === 'ac' ? (curse.effect.value || 0) : 0), 0);
  const buffBonus = (buffs || []).reduce((sum, buff) => sum + (buff.acMode === 'set' ? 0 : (buff.ac || 0)), 0);
  const morphBonus = getTransformationAcBonus(state.character);
  return base + dexMod + misc + cursePenalty + buffBonus + morphBonus;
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
  form: '',
  formDescription: '',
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
  locationEnvironment: null,
  worldGraph: { current: '', nodes: {}, edges: [] },
  worldClocks: [],
  combat: null,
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
  tutorialSeen: true,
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
  actionChoices: [],
  recentChoiceHistory: [],
  sceneIllustrations: [],
  characterPortrait: null,
  storyShift: null,
  storyShiftTurn: null,
  storyShiftCount: 0,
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
  // Master Evolution Engine fields
  rngSeed: 1337,
  chaosFactor: 5,
  adaptationFactor: 1.0,
  fate: { spark: 1, dread: 0 },
  strain: { body: 0, mind: 0, hex: 0, standing: 0 },
  fallout: [],
  restsSinceLong: 0,
  guildRank: 'Copper',
  guildPoints: 0,
  shards: { iron: 0, arcane: 0, hex: 0, nanite: 0 },
  safehouse: { owned: false, level: 0, upgrades: [] },
  simAdventurers: [],
  grudgeRegistry: {},
  causalEvents: [],
  patchTimeline: [],
  redoStack: [],
  timelineBranches: [],
  activeBranchId: 'main',
  vows: [],
  whiteChecks: {},
  portraitHistory: [],
  zoneStates: {},
  worldExchangeRate: 1.2,
  unlockedSystems: { guild: false, tactics: false, factions: false, safehouse: false },
  credits: 0,
  epiphanies: [],
  visibilityTags: { curses: {}, npcs: {}, rules: {} },
  slopStats: { turnsScanned: 0, totalHits: 0, lastIssues: [] },
  corruption: { level: 0, churchNotoriety: 0, scars: [] },
  worldMapArt: null,
  socialDuel: null,
  dramaTokens: 1,
  dramaticTraits: {
    merciful_ruthless: 10,
    honest_cunning: 10,
    devoted_hedonistic: 10,
    prudent_reckless: 10,
    arcane_chrome: 10,
  },
  zoneChemistry: null,
  bodyAnatomy: null,
  campaignId: '',
  claimedRewards: {},
  availableRewards: [],
  npcRefusals: {},
  pendingDefenses: [],
  guidedMode: false,
  archivedHistoryCount: 0,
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
          },
        ],
      };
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
        history: [...state.history, { type: 'day_break', text: '', day: state.day || 1, turn: state.turn }],
      };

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

    case 'SET_COMBAT':
      return { ...state, combat: action.payload, sceneType: action.payload?.active ? 'combat' : state.sceneType };

    case 'UPDATE_COMBAT':
      if (!state.combat) return state;
      return { ...state, combat: { ...state.combat, ...action.payload } };

    case 'END_COMBAT':
      return { ...state, combat: null, sceneType: state.sceneType === 'combat' ? 'exploration' : state.sceneType };

    case 'ADVANCE_FACTIONS_DAY': {
      if (!state.factions?.length) return state;
      const rand = createSeededRng((state.rngSeed || 1337) + (state.day || 1) * 97 + (state.turn || 0));
      return { ...state, factions: advanceAllFactions(state.factions, rand) };
    }

    case 'SET_FACTIONS':
      return { ...state, factions: Array.isArray(action.payload) ? action.payload : state.factions };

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

    case 'REMOVE_ITEM': {
      const itemId = action.payload;
      return {
        ...state,
        inventory: state.inventory.filter(i => i.id !== itemId),
        equipment: Object.fromEntries(
          Object.entries(state.equipment).filter(([, item]) => item?.id !== itemId)
        ),
        attunedItems: (state.attunedItems || []).filter(id => id !== itemId),
        armorClass: armorClassWithEquipment(
          state,
          Object.fromEntries(Object.entries(state.equipment || {}).filter(([, item]) => item?.id !== itemId)),
          state.curses,
          (state.attunedItems || []).filter(id => id !== itemId),
          state.buffs,
        ),
      };
    }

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
        armorClass: armorClassWithEquipment(state, equipment, curses, state.attunedItems, state.buffs),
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
        armorClass: armorClassWithEquipment(state, newEquip, state.curses, state.attunedItems, state.buffs),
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
        armorClass: armorClassWithEquipment(state, state.equipment, curses, attunedItems, state.buffs),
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
        armorClass: armorClassWithEquipment(state, state.equipment, state.curses, attunedItems, state.buffs),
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
        armorClass: armorClassWithEquipment(state, equipment, curses, state.attunedItems, state.buffs),
      };
    }

    case 'REVEAL_CURSE': {
      const curseId = action.payload?.id || action.payload;
      const curses = state.curses.map(c => (c.id === curseId ? { ...c, revealed: true } : c));
      return {
        ...state,
        curses,
        armorClass: armorClassWithEquipment(state, state.equipment, curses, state.attunedItems, state.buffs),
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
        armorClass: armorClassWithEquipment(state, equipment, curses, attunedItems, state.buffs),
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
        armorClass: armorClassWithEquipment(state, equipment, curses, [], state.buffs),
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
      const existing = [...state.quests.active, ...state.quests.completed, ...state.quests.failed]
        .find(q => titleKey(q.title) === key);
      if (existing) {
        if (quest.status === 'completed' && state.quests.active.find(q => titleKey(q.title) === key)) {
          const importance = existing.importance || quest.importance;
          return {
            ...state,
            quests: {
              ...state.quests,
              active: state.quests.active.filter(q => titleKey(q.title) !== key),
              completed: [...state.quests.completed, { ...existing, ...quest, importance }],
            },
          };
        }
        if (quest.status === 'failed' && state.quests.active.find(q => titleKey(q.title) === key)) {
          return {
            ...state,
            quests: {
              ...state.quests,
              active: state.quests.active.filter(q => titleKey(q.title) !== key),
              failed: [...state.quests.failed, { ...existing, ...quest }],
            },
          };
        }
        return {
          ...state,
          quests: {
            ...state.quests,
            active: state.quests.active.map(q =>
              titleKey(q.title) === key ? { ...q, ...quest } : q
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

    case 'SET_ACTION_CHOICES': {
      const nextChoices = Array.isArray(action.payload) ? action.payload.slice(0, 3) : [];
      const added = nextChoices
        .map(c => (c?.command || c?.label ? { label: c.label || '', command: c.command || '' } : null))
        .filter(Boolean);
      const history = [...(state.recentChoiceHistory || []), ...added].slice(-12);
      return { ...state, actionChoices: nextChoices, recentChoiceHistory: history };
    }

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

    case 'SET_TIME':
      return { ...state, timeOfDay: action.payload };

    case 'SET_WEATHER':
      return { ...state, weather: action.payload };

    case 'INCREMENT_DAY':
      // The calendar is advanced once, explicitly, via ADVANCE_CALENDAR.
      return { ...state, day: state.day + 1, timeOfDay: 'morning' };

    case 'ADD_CRAFTING_MATERIAL':
      if (state.craftingMaterials.find(m => m.name === action.payload.name)) return state;
      return { ...state, craftingMaterials: [...state.craftingMaterials, { name: action.payload.name, description: action.payload.description || '' }] };

    case 'REMOVE_CRAFTING_MATERIAL':
      return { ...state, craftingMaterials: state.craftingMaterials.filter(m => m.name !== action.payload) };

    case 'SET_AMBIENT_SOUND':
      return { ...state, ambientSound: action.payload };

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
        deathSaves: newHp <= 0 ? { successes: 0, failures: 0, stable: false } : state.deathSaves,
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
      // Capture every campaign key (curses, buffs, clocks, sims, grudges, ...) instead of a
      // hand-picked list, so undo never leaves half of a turn's consequences behind.
      const snapshot = snapshotGameState(src);
      // Keep only the latest 3 full snapshots for synchronous guard/tests; deep turns live in patchTimeline!
      return { ...state, undoStack: [...state.undoStack.slice(-2), snapshot], redoStack: [] };
    }

    case 'POP_UNDO_STATE': {
      if (state.undoStack.length > 0) {
        const stack = [...state.undoStack];
        const snapshot = stack.pop();
        const { forward } = computeStatePatch(snapshot, snapshotGameState(state));
        // Timeline entries recorded after this snapshot describe turns we just rolled back.
        // Leaving them in place made the next patch-based undo re-apply an already-undone
        // turn's inverse (pushing values *forward* to the rolled-back turn).
        const snapTurn = snapshot.turn ?? 0;
        const timeline = state.patchTimeline || [];
        const keptTimeline = timeline.filter(p => (p.turn || 0) <= snapTurn);
        const undoneEntries = timeline.filter(p => (p.turn || 0) > snapTurn);
        return {
          ...state,
          ...snapshot,
          undoStack: stack,
          patchTimeline: keptTimeline,
          redoStack: [...(state.redoStack || []).slice(-19), { forward, timelineEntries: undoneEntries }],
        };
      }
      if ((state.patchTimeline || []).length > 0) {
        const timeline = [...state.patchTimeline];
        const last = timeline.pop();
        const restored = applyStatePatch(state, last.inverse);
        return {
          ...restored,
          patchTimeline: timeline,
          redoStack: [...(state.redoStack || []).slice(-19), { forward: last.forward, timelineEntries: [last] }],
        };
      }
      return state;
    }

    case 'REDO_STATE': {
      if ((state.redoStack || []).length === 0) return state;
      const redoStack = [...state.redoStack];
      const next = redoStack.pop();
      const restored = applyStatePatch(state, next.forward);
      const reapplied = Array.isArray(next.timelineEntries) ? next.timelineEntries : [];
      return {
        ...restored,
        redoStack,
        patchTimeline: [...(state.patchTimeline || []), ...reapplied].slice(-60),
      };
    }

    case 'COMMIT_TURN_PATCH': {
      const { beforeState, label } = action.payload || {};
      if (!beforeState) return state;
      const { forward, inverse } = computeStatePatch(beforeState, state);
      if (Object.keys(forward).length === 0 && Object.keys(inverse).length === 0) return state;
      const entry = createPatchTimelineEntry({
        turn: state.turn,
        label: label || `Turn ${state.turn}`,
        rngSeed: state.rngSeed,
        forward,
        inverse,
      });
      return {
        ...state,
        patchTimeline: [...(state.patchTimeline || []).slice(-59), entry],
      };
    }

    case 'FORK_TIMELINE': {
      const { turn, label } = action.payload || {};
      const timeline = state.patchTimeline || [];
      let working = state;
      for (let i = timeline.length - 1; i >= 0; i--) {
        if ((timeline[i].turn || 0) <= turn) break;
        working = applyStatePatch(working, timeline[i].inverse);
      }
      const currentId = state.activeBranchId || 'main';
      const branches0 = state.timelineBranches || [];
      const currentEntry = branches0.find(b => b.id === currentId);
      const savedCurrent = {
        id: currentId,
        label: currentEntry?.label || (currentId === 'main' ? 'Main Chronicle' : `Branch (${currentId})`),
        turn: state.turn,
        snapshot: { ...snapshotGameState(state), patchTimeline: state.patchTimeline },
      };
      const branchLabel = label || `What-If @ Turn ${turn}`;
      const branchId = `whatif_t${turn}_${Date.now().toString(36).slice(-4)}`;
      const forkedEntry = {
        id: branchId,
        label: branchLabel,
        turn: working.turn,
        snapshot: null,
      };
      // Never evict the branch we are leaving or the one we are creating when capping the list.
      const others = branches0.filter(b => b.id !== savedCurrent.id && b.id !== branchId);
      const branches = [...others.slice(-4), savedCurrent, forkedEntry];
      return {
        ...working,
        timelineBranches: branches,
        activeBranchId: branchId,
        patchTimeline: timeline.filter(p => (p.turn || 0) <= turn),
        undoStack: [],
        redoStack: [],
        toast: `Forked "${branchLabel}"`,
      };
    }

    case 'SWITCH_TIMELINE': {
      const targetId = action.payload;
      const branches = state.timelineBranches || [];
      const target = branches.find(b => b.id === targetId);
      if (!target?.snapshot || targetId === (state.activeBranchId || 'main')) return state;
      const currentId = state.activeBranchId || 'main';
      const prevEntry = branches.find(b => b.id === currentId);
      const archiveCurrent = {
        id: currentId,
        label: prevEntry?.label || (currentId === 'main' ? 'Main Chronicle' : currentId),
        turn: state.turn,
        snapshot: { ...snapshotGameState(state), patchTimeline: state.patchTimeline },
      };
      const activeTarget = { ...target, snapshot: null };
      return {
        ...state,
        ...target.snapshot,
        patchTimeline: target.snapshot.patchTimeline || [],
        activeBranchId: target.id,
        undoStack: [],
        redoStack: [],
        timelineBranches: [
          ...branches.filter(b => b.id !== target.id && b.id !== archiveCurrent.id),
          archiveCurrent,
          activeTarget,
        ],
        toast: `Switched timeline: ${target.label}`,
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
      const { name, text, speaker, knowledge, location } = action.payload;
      const existing = state.npcMemory[name] || { conversationHistory: [], lastMet: state.turn, relationship: 0, knowledgeAbout: [] };
      const newHistory = [...existing.conversationHistory, { text, speaker: speaker || name, turn: state.turn }].slice(-30);
      const clearingKnowledge = Object.prototype.hasOwnProperty.call(action.payload, 'knowledge') && !knowledge;
      const newKnowledge = clearingKnowledge
        ? []
        : knowledge
          ? [...existing.knowledgeAbout.filter(k => k !== knowledge), knowledge].slice(-20)
          : existing.knowledgeAbout;
      return {
        ...state,
        npcMemory: {
          ...state.npcMemory,
          [name]: {
            ...existing,
            location: location || existing.location || state.currentLocation,
            conversationHistory: newHistory,
            lastMet: state.turn,
            knowledgeAbout: newKnowledge,
          },
        },
      };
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

    case 'COMMIT_TURN_STATE': {
      const committed = action.payload?.state;
      if (!committed || typeof committed !== 'object') return state;
      return {
        ...state,
        ...committed,
        // The image queue can finish during narration. Its results are independent
        // of the turn snapshot and must survive the eventual draft commit.
        characterPortrait: state.characterPortrait,
        portraitHistory: state.portraitHistory,
        sceneIllustrations: state.sceneIllustrations,
        worldMapArt: state.worldMapArt,
        loading: false,
      };
    }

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

    case 'RECORD_NPC_REFUSAL': {
      const { npc, topic, reason = '', requiredLeverage = '' } = action.payload || {};
      if (!npc || !topic) return state;
      const key = `${String(npc).toLowerCase()}::${String(topic).toLowerCase()}`;
      return {
        ...state,
        npcRefusals: {
          ...(state.npcRefusals || {}),
          [key]: { npc, topic, reason, requiredLeverage, turn: state.turn || 0, count: ((state.npcRefusals?.[key]?.count) || 0) + 1 },
        },
      };
    }

    case 'CLEAR_NPC_REFUSAL': {
      const { npc, topic } = action.payload || {};
      if (!npc || !topic) return state;
      const key = `${String(npc).toLowerCase()}::${String(topic).toLowerCase()}`;
      if (!state.npcRefusals?.[key]) return state;
      const next = { ...(state.npcRefusals || {}) };
      delete next[key];
      return { ...state, npcRefusals: next };
    }

    case 'SET_PENDING_DEFENSES':
      return { ...state, pendingDefenses: Array.isArray(action.payload) ? action.payload : [] };

    case 'SET_GUIDED_MODE':
      return { ...state, guidedMode: Boolean(action.payload) };

    default:
      return state;
  }
}
