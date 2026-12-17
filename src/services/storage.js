import { emptyWorldGraph, recordLocationVisit } from './world-graph';
import { buildOpenWorld } from '../engine/world-genesis';

const PREFIX = 'at_saves_';
const SAVE_VERSION = 7;

export const Store = {
  key(username) {
    return `${PREFIX}${username || 'default'}`;
  },

  get(username) {
    try {
      return JSON.parse(localStorage.getItem(this.key(username)) || '{}');
    } catch {
      return {};
    }
  },

  set(username, data) {
    localStorage.setItem(this.key(username), JSON.stringify(data));
  },

  _pack(state) {
    return {
      version: SAVE_VERSION,
      storyId: state.story?.id,
      storyTitle: state.story?.title,
      character: state.character,
      history: state.history.slice(-300),
      turn: state.turn,
      flags: state.flags,
      currentLocation: state.currentLocation,
      locationEnvironment: state.locationEnvironment || null,
      worldGraph: state.worldGraph || emptyWorldGraph(state.currentLocation, state.locationEnvironment),
      worldClocks: state.worldClocks || [],
      combat: state.combat || null,
      storySnapshot: state.story?.id?.startsWith('open_world_') ? state.story : null,
      inventory: state.inventory,
      equipment: state.equipment,
      quests: state.quests,
      codex: state.codex,
      level: state.level,
      xp: state.xp,
      sceneType: state.sceneType || 'exploration',
      narrativeMood: state.narrativeMood || 'epic',
      currencyName: state.currencyName || 'gold',
      sessionRecap: state.sessionRecap || '',
      act: state.act || 1,
      difficulty: state.difficulty || 'Medium',
      narrativeVerbosity: state.narrativeVerbosity || 'enhanced',
      tutorialSeen: state.tutorialSeen || false,
      puzzleNodes: state.puzzleNodes || {},
      companions: state.companions || [],
      reputation: state.reputation || {},
      timeOfDay: state.timeOfDay || 'morning',
      day: state.day || 1,
      weather: state.weather || 'clear',
      craftingMaterials: state.craftingMaterials || [],
      ambientSound: state.ambientSound || 'none',
      // v3 new fields
      resources: state.resources || { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 },
      conditions: state.conditions || [],
      deathSaves: state.deathSaves || { successes: 0, failures: 0, stable: false },
      progressTracks: state.progressTracks || [],
      achievements: state.achievements || [],
      oracleHistory: state.oracleHistory || [],
      factions: state.factions || [],
      calendar: state.calendar || { day: 1, month: 1, year: 1, holiday: null },
      // v4 new fields
      npcMemory: state.npcMemory || {},
      spellSlots: state.spellSlots || {},
      knownSpells: state.knownSpells || [],
      readyAction: state.readyAction || null,
      downtimeActivities: state.downtimeActivities || [],
      moraleState: state.moraleState || {},
      loreFragments: state.loreFragments || [],
      activeTraps: state.activeTraps || [],
      legacyWorld: state.legacyWorld || {},
      campaignArc: state.campaignArc || { tension: 0, milestones: [], antagonistName: '', antagonistLevel: 0, actClimax: false },
      playerChoices: state.playerChoices || [],
      establishedRules: state.establishedRules || {},
      npcVoices: state.npcVoices || {},
      socialCombat: state.socialCombat || null,
      actionChoices: state.actionChoices || [],
      recentChoiceHistory: (state.recentChoiceHistory || []).slice(-12),
      sceneIllustrations: state.sceneIllustrations || [],
      characterPortrait: state.characterPortrait || null,
      storyShift: state.storyShift || null,
      storyShiftTurn: state.storyShiftTurn ?? null,
      storyShiftCount: state.storyShiftCount || 0,
      playerGoals: state.playerGoals || [],
      curses: state.curses || [],
      attunedItems: state.attunedItems || [],
      diceHistory: state.diceHistory || [],
      buffs: state.buffs || [],
      // v4 continued — D&D character sheet fields
      proficiencyBonus: state.proficiencyBonus ?? 2,
      skillProficiencies: state.skillProficiencies || [],
      saveProficiencies: state.saveProficiencies || [],
      skillExpertise: state.skillExpertise || [],
      featList: state.featList || [],
      classes: state.classes || {},
      hitDiceCurrent: state.hitDiceCurrent ?? 1,
      hitDiceMax: state.hitDiceMax ?? 1,
      exhaustion: state.exhaustion ?? 0,
      damageResistances: state.damageResistances || [],
      damageVulnerabilities: state.damageVulnerabilities || [],
      damageImmunities: state.damageImmunities || [],
      languages: state.languages || ['Common'],
      senses: state.senses || { darkvision: 0, special: null },
      armorClass: state.armorClass ?? 10,
      armorType: state.armorType || 'none',
      shield: state.shield ?? false,
      concentrating: state.concentrating ?? null,
      savedAt: new Date().toISOString(),
    };
  },

  list(username) {
    const data = this.get(username);
    return Object.entries(data)
      .filter(([k]) => k.startsWith('slot_'))
      .map(([, v]) => ({
        character: v.character?.name,
        story: v.storyTitle,
        turn: v.turn,
        level: v.level,
        difficulty: v.difficulty || 'Medium',
        act: v.act || 1,
        savedAt: v.savedAt,
      }));
  },

  save(username, slot, state) {
    const key = this.key(username);
    const raw = localStorage.getItem(key);
    let data = {};
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        // Never write an empty bucket over a corrupt one; that would destroy
        // every slot for this user. Surface the problem instead.
        throw new Error('Save data is corrupt; refusing to overwrite it');
      }
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Save data has an invalid shape');
    }
    data[`slot_${slot}`] = this._pack(state);
    this.set(username, data);
  },

  load(username, slot) {
    const data = this.get(username);
    return data[`slot_${slot}`] || null;
  },

  delete(username, slot) {
    const data = this.get(username);
    delete data[`slot_${slot}`];
    this.set(username, data);
  },

  migrate(data) {
    if (!data) return this.defaults();
    if (!data.version) data = { ...data, version: 0 };
    if (data.version < 1) {
      data.version = 1;
      data.sceneType = data.sceneType || 'exploration';
      data.act = data.act || 1;
      data.difficulty = data.difficulty || 'Medium';
      data.narrativeVerbosity = data.narrativeVerbosity || 'enhanced';
      data.tutorialSeen = data.tutorialSeen || false;
      data.puzzleNodes = data.puzzleNodes || {};
      if (data.flags === undefined) data.flags = {};
    }
    if (data.version < 2) {
      data.version = 2;
      data.companions = data.companions || [];
      data.reputation = data.reputation || {};
      data.timeOfDay = data.timeOfDay || 'morning';
      data.day = data.day || 1;
      data.weather = data.weather || 'clear';
      data.craftingMaterials = data.craftingMaterials || [];
      data.ambientSound = data.ambientSound || 'none';
    }
    if (data.version < 3) {
      data.version = 3;
      data.resources = data.resources || { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 };
      data.conditions = data.conditions || [];
      data.deathSaves = data.deathSaves || { successes: 0, failures: 0, stable: false };
      data.progressTracks = data.progressTracks || [];
      data.achievements = data.achievements || [];
      data.oracleHistory = data.oracleHistory || [];
      data.undoStack = data.undoStack || [];
      data.factions = data.factions || [];
      data.calendar = data.calendar || { day: 1, month: 1, year: 1, holiday: null };
    }
    if (data.version < 4) {
      data.version = 4;
      data.npcMemory = data.npcMemory || {};
      data.spellSlots = data.spellSlots || { level1: { max: 2, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 }, level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 }, level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 } };
      data.knownSpells = data.knownSpells || [];
      data.readyAction = data.readyAction || null;
      data.downtimeActivities = data.downtimeActivities || [];
      data.moraleState = data.moraleState || {};
      data.loreFragments = data.loreFragments || [];
      data.activeTraps = data.activeTraps || [];
      data.legacyWorld = data.legacyWorld || {};
      data.campaignArc = data.campaignArc || { tension: 0, milestones: [], antagonistName: '', antagonistLevel: 0, actClimax: false };
      data.playerChoices = data.playerChoices || [];
      data.establishedRules = data.establishedRules || {};
      data.npcVoices = data.npcVoices || {};
      data.socialCombat = data.socialCombat || null;
      data.sceneIllustrations = data.sceneIllustrations || [];
    }
    if (data.version < 5) {
      data.version = 5;
      data.playerGoals = data.playerGoals || [];
      data.proficiencyBonus = data.proficiencyBonus ?? 2;
      data.skillProficiencies = data.skillProficiencies || [];
      data.saveProficiencies = data.saveProficiencies || [];
      data.skillExpertise = data.skillExpertise || [];
      data.featList = data.featList || [];
      data.classes = data.classes || {};
      data.hitDiceCurrent = data.hitDiceCurrent ?? 1;
      data.hitDiceMax = data.hitDiceMax ?? 1;
      data.exhaustion = data.exhaustion ?? 0;
      data.damageResistances = data.damageResistances || [];
      data.damageVulnerabilities = data.damageVulnerabilities || [];
      data.damageImmunities = data.damageImmunities || [];
      data.languages = data.languages || ['Common'];
      data.senses = data.senses || { darkvision: 0, special: null };
      data.armorClass = data.armorClass ?? 10;
      data.armorType = data.armorType || 'none';
      data.shield = data.shield ?? false;
      data.concentrating = data.concentrating ?? null;
    }
    if (data.version < 6) {
      data.version = 6;
      data.curses = data.curses || [];
      data.attunedItems = data.attunedItems || [];
      data.diceHistory = data.diceHistory || [];
      data.buffs = data.buffs || [];
    }
    if (data.version < 7) {
      data.version = 7;
      const openWorld = buildOpenWorld(1337);
      const existingGraph = data.worldGraph?.nodes ? data.worldGraph : null;
      let mergedGraph = existingGraph
        ? {
          ...openWorld.worldGraph,
          current: data.currentLocation || existingGraph.current || openWorld.startLocation,
          nodes: { ...openWorld.worldGraph.nodes, ...existingGraph.nodes },
          edges: [...openWorld.worldGraph.edges, ...(existingGraph.edges || [])],
        }
        : (data.codex?.locations || []).reduce(
          (g, loc) => recordLocationVisit(g, g.current, loc.name, { summary: loc.description || '' }),
          recordLocationVisit(openWorld.worldGraph, openWorld.startLocation, data.currentLocation || openWorld.startLocation),
        );
      data.worldGraph = mergedGraph;
      data.worldClocks = Array.isArray(data.worldClocks) && data.worldClocks.length > 0
        ? data.worldClocks
        : openWorld.worldClocks;
      if (!Array.isArray(data.factions) || data.factions.length === 0) {
        data.factions = openWorld.factions;
      }
      data.combat = data.combat || null;
    }
    data.actionChoices = Array.isArray(data.actionChoices) ? data.actionChoices.slice(0, 3) : [];
    data.recentChoiceHistory = Array.isArray(data.recentChoiceHistory) ? data.recentChoiceHistory.slice(-12) : [];
    return data;
  },

  defaults() {
    return {
      version: SAVE_VERSION,
      history: [],
      character: null,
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
      actionChoices: [],
      recentChoiceHistory: [],
      sceneIllustrations: [],
      playerGoals: [],
      curses: [],
      attunedItems: [],
      diceHistory: [],
      buffs: [],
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
  },

  restore(data, stories) {
    const migrated = this.migrate(data);
    const story = migrated.storySnapshot
      || (stories || []).find(s => s.id === migrated.storyId)
      || buildOpenWorld(1337).story;
    return {
      story,
      character: { form: '', formDescription: '', ...migrated.character },
      history: migrated.history || [],
      turn: migrated.turn || 0,
      flags: migrated.flags || {},
      currentLocation: migrated.currentLocation || 'Unknown',
      locationEnvironment: migrated.locationEnvironment || null,
      worldGraph: migrated.worldGraph?.nodes
        ? migrated.worldGraph
        : (migrated.codex?.locations || []).reduce(
          (g, loc) => recordLocationVisit(g, g.current, loc.name, { summary: loc.description || '' }),
          emptyWorldGraph(migrated.currentLocation || 'Unknown', migrated.locationEnvironment),
        ),
      worldClocks: migrated.worldClocks || [],
      combat: migrated.combat || null,
      inventory: migrated.inventory || [],
      equipment: migrated.equipment || {},
      quests: migrated.quests || { active: [], completed: [], failed: [] },
      codex: migrated.codex || { npcs: [], locations: [], factions: [], terms: [] },
      level: migrated.level || 1,
      xp: migrated.xp || 0,
      sceneType: migrated.sceneType || 'exploration',
      narrativeMood: migrated.narrativeMood || 'epic',
      currencyName: migrated.currencyName || 'gold',
      sessionRecap: migrated.sessionRecap || '',
      act: migrated.act || 1,
      difficulty: migrated.difficulty || 'Medium',
      narrativeVerbosity: migrated.narrativeVerbosity || 'enhanced',
      tutorialSeen: migrated.tutorialSeen || false,
      puzzleNodes: migrated.puzzleNodes || {},
      companions: migrated.companions || [],
      reputation: migrated.reputation || {},
      timeOfDay: migrated.timeOfDay || 'morning',
      day: migrated.day || 1,
      weather: migrated.weather || 'clear',
      craftingMaterials: migrated.craftingMaterials || [],
      ambientSound: migrated.ambientSound || 'none',
      resources: migrated.resources || { rations: 10, torches: 5, ammo: 20, gold: 25, components: 0 },
      conditions: migrated.conditions || [],
      deathSaves: migrated.deathSaves || { successes: 0, failures: 0, stable: false },
      progressTracks: migrated.progressTracks || [],
      achievements: migrated.achievements || [],
      oracleHistory: migrated.oracleHistory || [],
      undoStack: migrated.undoStack || [],
      factions: migrated.factions || [],
      calendar: migrated.calendar || { day: 1, month: 1, year: 1, holiday: null },
      npcMemory: migrated.npcMemory || {},
      spellSlots: migrated.spellSlots || { level1: { max: 2, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 }, level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 }, level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 } },
      knownSpells: migrated.knownSpells || [],
      readyAction: migrated.readyAction || null,
      downtimeActivities: migrated.downtimeActivities || [],
      moraleState: migrated.moraleState || {},
      loreFragments: migrated.loreFragments || [],
      activeTraps: migrated.activeTraps || [],
      legacyWorld: migrated.legacyWorld || {},
      campaignArc: migrated.campaignArc || { tension: 0, milestones: [], antagonistName: '', antagonistLevel: 0, actClimax: false },
      playerChoices: migrated.playerChoices || [],
      establishedRules: migrated.establishedRules || {},
      npcVoices: migrated.npcVoices || {},
      socialCombat: migrated.socialCombat || null,
      actionChoices: migrated.actionChoices || [],
      recentChoiceHistory: migrated.recentChoiceHistory || [],
      sceneIllustrations: migrated.sceneIllustrations || [],
      characterPortrait: migrated.characterPortrait || null,
      storyShift: migrated.storyShift || null,
      storyShiftTurn: migrated.storyShiftTurn ?? null,
      storyShiftCount: migrated.storyShiftCount || 0,
      playerGoals: migrated.playerGoals || [],
      curses: migrated.curses || [],
      attunedItems: migrated.attunedItems || [],
      diceHistory: migrated.diceHistory || [],
      buffs: migrated.buffs || [],
      proficiencyBonus: migrated.proficiencyBonus ?? 2,
      skillProficiencies: migrated.skillProficiencies || [],
      saveProficiencies: migrated.saveProficiencies || [],
      skillExpertise: migrated.skillExpertise || [],
      featList: migrated.featList || [],
      classes: migrated.classes || {},
      hitDiceCurrent: migrated.hitDiceCurrent ?? 1,
      hitDiceMax: migrated.hitDiceMax ?? 1,
      exhaustion: migrated.exhaustion ?? 0,
      damageResistances: migrated.damageResistances || [],
      damageVulnerabilities: migrated.damageVulnerabilities || [],
      damageImmunities: migrated.damageImmunities || [],
      languages: migrated.languages || ['Common'],
      senses: migrated.senses || { darkvision: 0, special: null },
      armorClass: migrated.armorClass ?? 10,
      armorType: migrated.armorType || 'none',
      shield: migrated.shield ?? false,
      concentrating: migrated.concentrating ?? null,
    };
  },
};
