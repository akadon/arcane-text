import { emptyWorldGraph, recordLocationVisit } from './world-graph';
import { buildOpenWorld } from '../engine/world-genesis';
import { openArcaneDb, deleteSaveRecord, getSaveRecord, listSaveRecords, listSaveHeaders, putSaveRecord, requestPersistentStorage } from './db';

const PREFIX = 'at_saves_';
const SAVE_VERSION = 8;

function compactStateForLocal(packed, lean = false) {
  const isVolatileUrl = (u) => Boolean(u && (u.startsWith('data:') || u.startsWith('blob:')));
  const portrait = packed.characterPortrait?.mediaHash
    ? { ...packed.characterPortrait, url: isVolatileUrl(packed.characterPortrait.url) ? '' : packed.characterPortrait.url }
    : packed.characterPortrait;
  const sceneIllustrations = (packed.sceneIllustrations || []).map(img => (
    img?.mediaHash && isVolatileUrl(img?.url) ? { ...img, url: '' } : img
  ));
  const portraitHistory = (packed.portraitHistory || []).map(entry => (
    entry?.mediaHash && isVolatileUrl(entry?.url) ? { ...entry, url: '' } : entry
  ));
  const history = packed.history.slice(lean ? -80 : -300);
  const base = {
    ...packed, characterPortrait: portrait, sceneIllustrations, portraitHistory, history,
    archivedHistoryCount: packed.archivedHistoryCount + packed.history.length - history.length,
  };
  if (!lean) return base;
  return {
    ...base,
    patchTimeline: (base.patchTimeline || []).slice(-10),
    timelineBranches: (base.timelineBranches || []).map(b => ({ ...b, snapshot: null })),
  };
}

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
      history: state.history.slice(),
      archivedHistoryCount: Number(state.archivedHistoryCount) || 0,
      turn: state.turn,
      flags: state.flags,
      currentLocation: state.currentLocation,
      locationEnvironment: state.locationEnvironment || null,
      worldGraph: state.worldGraph || emptyWorldGraph(state.currentLocation, state.locationEnvironment),
      worldClocks: state.worldClocks || [],
      combat: state.combat || null,
      storySnapshot: state.story?.id?.startsWith('open_world_') ? state.story : null,
      rngSeed: state.rngSeed ?? 1337,
      chaosFactor: state.chaosFactor ?? 5,
      adaptationFactor: state.adaptationFactor ?? 1.0,
      fate: state.fate || { spark: 1, dread: 0 },
      strain: state.strain || { body: 0, mind: 0, hex: 0, standing: 0 },
      fallout: state.fallout || [],
      restsSinceLong: state.restsSinceLong ?? 0,
      guildRank: state.guildRank || 'Copper',
      guildPoints: state.guildPoints || 0,
      shards: state.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 },
      safehouse: state.safehouse || { owned: false, level: 0, upgrades: [] },
      simAdventurers: state.simAdventurers || [],
      grudgeRegistry: state.grudgeRegistry || {},
      causalEvents: (state.causalEvents || []).slice(-120),
      patchTimeline: (state.patchTimeline || []).slice(-60),
      timelineBranches: state.timelineBranches || [],
      activeBranchId: state.activeBranchId || 'main',
      vows: state.vows || [],
      whiteChecks: state.whiteChecks || {},
      portraitHistory: (state.portraitHistory || []).slice(-12),
      zoneStates: state.zoneStates || {},
      worldExchangeRate: state.worldExchangeRate ?? 1.2,
      unlockedSystems: state.unlockedSystems || { guild: false, tactics: false, factions: false, safehouse: false },
      credits: state.credits ?? 0,
      epiphanies: state.epiphanies || [],
      visibilityTags: state.visibilityTags || { curses: {}, npcs: {}, rules: {} },
      slopStats: state.slopStats || { turnsScanned: 0, totalHits: 0, lastIssues: [] },
      corruption: state.corruption || { level: 0, churchNotoriety: 0, scars: [] },
      worldMapArt: state.worldMapArt || null,
      socialDuel: state.socialDuel || null,
      dramaTokens: state.dramaTokens ?? 1,
      dramaticTraits: state.dramaticTraits || {
        merciful_ruthless: 10,
        honest_cunning: 10,
        devoted_hedonistic: 10,
        prudent_reckless: 10,
        arcane_chrome: 10,
      },
      zoneChemistry: state.zoneChemistry || null,
      bodyAnatomy: state.bodyAnatomy || null,
      campaignId: state.campaignId || '',
      claimedRewards: state.claimedRewards || {},
      availableRewards: (state.availableRewards || []).slice(-24),
      npcRefusals: state.npcRefusals || {},
      pendingDefenses: state.pendingDefenses || [],
      guidedMode: Boolean(state.guidedMode),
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

  _saveLocal(username, slot, state) {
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
    const packed = this._pack(state);
    data[`slot_${slot}`] = compactStateForLocal(packed);
    try {
      this.set(username, data);
    } catch (err) {
      // Retry with a leaner localStorage copy if browser quota is full (full state still lands in IndexedDB v8)
      data[`slot_${slot}`] = compactStateForLocal(packed, true);
      try {
        this.set(username, data);
      } catch {
        if (err?.name !== 'QuotaExceededError') throw err;
      }
    }
    return packed;
  },

  save(username, slot, state) {
    const packed = this._saveLocal(username, slot, state);
    // Asynchronous mirror to IndexedDB v8 with full history & patch metadata
    putSaveRecord(`${username || 'default'}:${slot}`, packed).catch(() => {});
    if (slot === 'auto') requestPersistentStorage().catch(() => {});
  },

  async saveAsync(username, slot, state) {
    const packed = this._saveLocal(username, slot, state);
    try {
      await putSaveRecord(`${username || 'default'}:${slot}`, packed);
      // The in-memory adapter used without IndexedDB will not survive a reload.
      if (typeof window !== 'undefined' && !await openArcaneDb()) throw new Error('Persistent storage is unavailable');
    } catch (error) {
      // A compact copy alone isn't sufficient when the player is leaving a long game.
      const copy = this.load(username, slot);
      if (copy?.savedAt !== packed.savedAt || copy.history?.length !== packed.history.length) throw error;
    }
    if (slot === 'auto') requestPersistentStorage().catch(() => {});
  },

  // Keep the home screen independent of the compact copy used when storage is tight.
  async adventures() {
    const slots = new Map();
    function add(owner, slot, record) {
      if (!owner || !slot || typeof record?.character?.name !== 'string') return;
      const key = `${owner}:${slot}`;
      const time = Date.parse(record.savedAt) || 0;
      if ((slots.get(key)?.time ?? -1) > time) return;
      slots.set(key, {
        key, owner, slot, time, name: record.character.name,
        heroClass: record.character.class, place: record.currentLocation,
        day: record.day || 1, turn: record.turn || 0, guided: record.guidedMode,
      });
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(PREFIX)) continue;
        const owner = key.slice(PREFIX.length);
        for (const [k, save] of Object.entries(this.get(owner) || {})) {
          if (k.startsWith('slot_')) add(owner, k.slice(5), save);
        }
      }
    } catch { /* IndexedDB may still be available in private browsing. */ }
    for (const save of await listSaveHeaders().catch(() => [])) {
      const split = save.id?.lastIndexOf(':');
      if (split > 0) add(save.id.slice(0, split), save.id.slice(split + 1), save);
    }
    return [...slots.values()].sort((a, b) => b.time - a.time);
  },

  async listAsync(username) {
    const prefix = `${username || 'default'}:`;
    const local = this.list(username);
    const idb = await listSaveRecords(prefix).catch(() => []);
    if (!idb.length) return local;
    const byKey = new Map();
    for (const entry of local) byKey.set(`${entry.character || ''}:${entry.savedAt || ''}`, entry);
    for (const rec of idb) {
      byKey.set(`${rec.character?.name || ''}:${rec.savedAt || ''}`, {
        character: rec.character?.name,
        story: rec.storyTitle,
        turn: rec.turn,
        level: rec.level,
        difficulty: rec.difficulty || 'Medium',
        act: rec.act || 1,
        savedAt: rec.savedAt,
      });
    }
    return Array.from(byKey.values());
  },

  async loadAsync(username, slot) {
    const local = this.load(username, slot);
    const idb = await getSaveRecord(`${username || 'default'}:${slot}`).catch(() => null);
    if (!idb) return local;
    if (!local) return idb;
    if (!idb.character?.name) return local;
    if (!local.character?.name) return idb;
    return (Date.parse(idb.savedAt) || 0) >= (Date.parse(local.savedAt) || 0) ? idb : local;
  },

  load(username, slot) {
    const data = this.get(username);
    return data?.[`slot_${slot}`] || null;
  },

  delete(username, slot) {
    const data = this.get(username);
    delete data[`slot_${slot}`];
    this.set(username, data);
    deleteSaveRecord(`${username || 'default'}:${slot}`).catch(() => {});
  },

  async deleteAsync(username, slot) {
    const data = this.get(username);
    delete data[`slot_${slot}`];
    this.set(username, data);
    await deleteSaveRecord(`${username || 'default'}:${slot}`).catch(() => {});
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
    if (data.version < 8) {
      data.version = 8;
      data.rngSeed = data.rngSeed ?? 1337;
      data.chaosFactor = data.chaosFactor ?? 5;
      data.adaptationFactor = data.adaptationFactor ?? 1.0;
      data.fate = data.fate || { spark: 1, dread: 0 };
      data.strain = data.strain || { body: 0, mind: 0, hex: 0, standing: 0 };
      data.fallout = data.fallout || [];
      data.restsSinceLong = data.restsSinceLong ?? 0;
      data.guildRank = data.guildRank || 'Copper';
      data.guildPoints = data.guildPoints || 0;
      data.shards = data.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 };
      data.safehouse = data.safehouse || { owned: false, level: 0, upgrades: [] };
      data.simAdventurers = data.simAdventurers || [];
      data.grudgeRegistry = data.grudgeRegistry || {};
      data.causalEvents = data.causalEvents || [];
      data.patchTimeline = data.patchTimeline || [];
      data.timelineBranches = data.timelineBranches || [];
      data.activeBranchId = data.activeBranchId || 'main';
      data.vows = data.vows || [];
      data.whiteChecks = data.whiteChecks || {};
      data.portraitHistory = data.portraitHistory || [];
      data.zoneStates = data.zoneStates || {};
      data.worldExchangeRate = data.worldExchangeRate ?? 1.2;
      data.unlockedSystems = data.unlockedSystems || {
        guild: (data.turn || 0) >= 3,
        tactics: (data.companions || []).length > 0,
        factions: (data.turn || 0) >= 5,
        safehouse: Boolean(data.safehouse?.owned),
      };
      data.credits = data.credits ?? 0;
      data.epiphanies = data.epiphanies || [];
      data.visibilityTags = data.visibilityTags || { curses: {}, npcs: {}, rules: {} };
      data.slopStats = data.slopStats || { turnsScanned: 0, totalHits: 0, lastIssues: [] };
    }
    const needsGraph = !data.worldGraph?.nodes || Object.keys(data.worldGraph.nodes).length === 0;
    const needsClocks = !Array.isArray(data.worldClocks) || data.worldClocks.length === 0;
    const needsFactions = !Array.isArray(data.factions) || data.factions.length === 0;
    if (needsGraph || needsClocks || needsFactions) {
      const openWorld = buildOpenWorld(1337);
      if (needsGraph) {
        data.worldGraph = {
          ...openWorld.worldGraph,
          current: data.currentLocation || openWorld.startLocation,
        };
      }
      if (needsClocks) data.worldClocks = openWorld.worldClocks;
      if (needsFactions) data.factions = openWorld.factions;
    }
    data.actionChoices = Array.isArray(data.actionChoices) ? data.actionChoices.slice(0, 3) : [];
    data.recentChoiceHistory = Array.isArray(data.recentChoiceHistory) ? data.recentChoiceHistory.slice(-12) : [];
    // Forward-compatible defaults for v8 saves predating Pass-4 / theplan fields (idempotent)
    data.corruption = data.corruption || { level: 0, churchNotoriety: 0, scars: [] };
    data.worldMapArt = data.worldMapArt || null;
    data.socialDuel = data.socialDuel || null;
    data.dramaTokens = data.dramaTokens ?? 1;
    data.dramaticTraits = data.dramaticTraits || {
      merciful_ruthless: 10,
      honest_cunning: 10,
      devoted_hedonistic: 10,
      prudent_reckless: 10,
      arcane_chrome: 10,
    };
    data.zoneChemistry = data.zoneChemistry || null;
    data.bodyAnatomy = data.bodyAnatomy || null;
    data.campaignId = data.campaignId || '';
    data.claimedRewards = data.claimedRewards || {};
    data.availableRewards = Array.isArray(data.availableRewards) ? data.availableRewards : [];
    data.npcRefusals = data.npcRefusals || {};
    data.pendingDefenses = Array.isArray(data.pendingDefenses) ? data.pendingDefenses : [];
    data.guidedMode = Boolean(data.guidedMode);
    data.archivedHistoryCount = Number(data.archivedHistoryCount) || 0;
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
      rngSeed: migrated.rngSeed ?? 1337,
      chaosFactor: migrated.chaosFactor ?? 5,
      adaptationFactor: migrated.adaptationFactor ?? 1.0,
      fate: migrated.fate || { spark: 1, dread: 0 },
      strain: migrated.strain || { body: 0, mind: 0, hex: 0, standing: 0 },
      fallout: migrated.fallout || [],
      restsSinceLong: migrated.restsSinceLong ?? 0,
      guildRank: migrated.guildRank || 'Copper',
      guildPoints: migrated.guildPoints || 0,
      shards: migrated.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 },
      safehouse: migrated.safehouse || { owned: false, level: 0, upgrades: [] },
      simAdventurers: migrated.simAdventurers || [],
      grudgeRegistry: migrated.grudgeRegistry || {},
      causalEvents: migrated.causalEvents || [],
      patchTimeline: migrated.patchTimeline || [],
      timelineBranches: migrated.timelineBranches || [],
      activeBranchId: migrated.activeBranchId || 'main',
      vows: migrated.vows || [],
      whiteChecks: migrated.whiteChecks || {},
      portraitHistory: migrated.portraitHistory || [],
      zoneStates: migrated.zoneStates || {},
      worldExchangeRate: migrated.worldExchangeRate ?? 1.2,
      unlockedSystems: migrated.unlockedSystems || { guild: false, tactics: false, factions: false, safehouse: false },
      credits: migrated.credits ?? 0,
      epiphanies: migrated.epiphanies || [],
      visibilityTags: migrated.visibilityTags || { curses: {}, npcs: {}, rules: {} },
      slopStats: migrated.slopStats || { turnsScanned: 0, totalHits: 0, lastIssues: [] },
      corruption: migrated.corruption || { level: 0, churchNotoriety: 0, scars: [] },
      worldMapArt: migrated.worldMapArt || null,
      socialDuel: migrated.socialDuel || null,
      dramaTokens: migrated.dramaTokens ?? 1,
      dramaticTraits: migrated.dramaticTraits || {
        merciful_ruthless: 10,
        honest_cunning: 10,
        devoted_hedonistic: 10,
        prudent_reckless: 10,
        arcane_chrome: 10,
      },
      zoneChemistry: migrated.zoneChemistry || null,
      bodyAnatomy: migrated.bodyAnatomy || null,
      campaignId: migrated.campaignId || '',
      claimedRewards: migrated.claimedRewards || {},
      availableRewards: migrated.availableRewards || [],
      npcRefusals: migrated.npcRefusals || {},
      pendingDefenses: migrated.pendingDefenses || [],
      guidedMode: Boolean(migrated.guidedMode),
      archivedHistoryCount: Number(migrated.archivedHistoryCount) || 0,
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
