import { buildOpenWorld } from '../../engine/core/world-genesis';
import { recordLocationVisit } from '../../engine/world/world-graph';

export const SAVE_VERSION = 8;

function dedupeEdges(edges = []) {
  const seen = new Set();
  const out = [];
  for (const e of edges) {
    if (!e || !e.from || !e.to) continue;
    const key = `${e.from}=>${e.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
}

function migrate(data) {
  if (!data) return defaults();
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
        edges: dedupeEdges([...openWorld.worldGraph.edges, ...(existingGraph.edges || [])]),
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
  data.worldOffers = Array.isArray(data.worldOffers) ? data.worldOffers : [];
  data.pinnedClues = Array.isArray(data.pinnedClues) ? data.pinnedClues : [];
  data.guidedMode = Boolean(data.guidedMode);
  data.roleMode = data.roleMode === 'gm' ? 'gm' : 'player';
  data.seasonalArc = data.seasonalArc || null;
  data.archivedHistoryCount = Number(data.archivedHistoryCount) || 0;
  return data;
}

function defaults() {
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
    worldOffers: [],
    pinnedClues: [],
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
}

export { migrate, defaults };
