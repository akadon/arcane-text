import { buildOpenWorld } from '../../engine/core/world-genesis';
import { recordLocationVisit } from '../../engine/world/world-graph';

export const SAVE_VERSION = 9;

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

function migrate(raw) {
  if (!raw || typeof raw !== 'object') return defaults();
  const base = defaults();
  const data = { ...base, ...raw, version: SAVE_VERSION };
  data.flags = data.flags && typeof data.flags === 'object' ? data.flags : {};
  data.resources = { ...base.resources, ...(raw.resources || {}) };
  data.deathSaves = { ...base.deathSaves, ...(raw.deathSaves || {}) };
  data.calendar = { ...base.calendar, ...(raw.calendar || {}) };
  data.fate = { ...base.fate, ...(raw.fate || {}) };
  data.strain = { ...base.strain, ...(raw.strain || {}) };
  data.shards = { ...base.shards, ...(raw.shards || {}) };
  data.safehouse = { ...base.safehouse, ...(raw.safehouse || {}) };
  data.unlockedSystems = { ...base.unlockedSystems, ...(raw.unlockedSystems || {}) };
  data.visibilityTags = { ...base.visibilityTags, ...(raw.visibilityTags || {}) };
  data.slopStats = { ...base.slopStats, ...(raw.slopStats || {}) };
  data.corruption = { ...base.corruption, ...(raw.corruption || {}) };
  data.dramaticTraits = { ...base.dramaticTraits, ...(raw.dramaticTraits || {}) };
  data.campaignArc = { ...base.campaignArc, ...(raw.campaignArc || {}) };
  data.senses = { ...base.senses, ...(raw.senses || {}) };
  data.spellSlots = { ...base.spellSlots, ...(raw.spellSlots || {}) };
  data.quests = { active: [], completed: [], failed: [], ...(raw.quests || {}) };
  data.codex = { npcs: [], locations: [], factions: [], terms: [], ...(raw.codex || {}) };

  const seed = Number.isFinite(Number(data.rngSeed)) ? Number(data.rngSeed) : 1337;
  data.rngSeed = seed;
  if (!data.worldGraph?.nodes || Object.keys(data.worldGraph.nodes).length === 0) {
    const world = buildOpenWorld(seed);
    let g = world.worldGraph;
    for (const loc of (data.codex.locations || [])) {
      if (loc?.name && !g.nodes[loc.name]) {
        g = recordLocationVisit(g, g.current, loc.name, { summary: loc.description || '' });
      }
    }
    if (data.currentLocation && g.nodes[data.currentLocation]) g = { ...g, current: data.currentLocation };
    data.worldGraph = { ...g, edges: dedupeEdges(g.edges) };
  } else {
    data.worldGraph = { ...data.worldGraph, edges: dedupeEdges(data.worldGraph.edges || []) };
  }
  if (!Array.isArray(data.worldClocks) || data.worldClocks.length === 0) {
    data.worldClocks = buildOpenWorld(seed).worldClocks;
  }
  if (!Array.isArray(data.factions) || data.factions.length === 0) {
    data.factions = buildOpenWorld(seed).factions;
  }
  if (!Array.isArray(data.worldOffers)) data.worldOffers = [];
  if (!Array.isArray(data.pinnedClues)) data.pinnedClues = [];
  if (!Array.isArray(data.biTemporalFacts)) data.biTemporalFacts = [];
  if (!Array.isArray(data.memoryRadarMuted)) data.memoryRadarMuted = [];
  if (!data.npcPersonalities || typeof data.npcPersonalities !== 'object') data.npcPersonalities = {};
  data.gearLoad = data.gearLoad || 'normal';
  data.delveTorch = Number.isFinite(Number(data.delveTorch)) ? Number(data.delveTorch) : 6;
  data.attitude = data.attitude || 'distanced';
  data.ironmanLocked = Boolean(data.ironmanLocked);
  data.sessionZero = { ...base.sessionZero, ...(raw.sessionZero || {}) };
  data.mysteryBoard = { ...base.mysteryBoard, ...(raw.mysteryBoard || {}) };
  data.timeLoop = { ...base.timeLoop, ...(raw.timeLoop || {}) };
  data.narratorPersona = { ...base.narratorPersona, ...(raw.narratorPersona || {}) };
  data.voiceMode = { ...base.voiceMode, ...(raw.voiceMode || {}) };
  data.readingPrefs = { ...base.readingPrefs, ...(raw.readingPrefs || {}) };
  if (!data.datalog?.datoms) data.datalog = { datoms: [] };
  return data;
}

function defaults() {
  return {
    version: SAVE_VERSION,
    sceneType: 'exploration',
    narrativeMood: 'epic',
    currencyName: 'gold',
    sessionRecap: '',
    act: 1,
    difficulty: 'Medium',
    narrativeVerbosity: 'enhanced',
    tutorialSeen: false,
    puzzleNodes: {},
    flags: {},
    companions: [],
    reputation: {},
    timeOfDay: 'morning',
    day: 1,
    weather: 'clear',
    craftingMaterials: [],
    ambientSound: 'none',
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
    spellSlots: {
      level1: { max: 2, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 },
      level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 },
      level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 },
    },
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
    npcPersonalities: {},
    memoryRadarMuted: [],
    gearLoad: 'normal',
    biTemporalFacts: [],
    delveTorch: 6,
    attitude: 'distanced',
    ironmanLocked: false,
    intensityDirector: null,
    sessionZero: { completed: false, tone: 'balanced', crunch: 'tactical', storyteller: 'cassandra', linesVeils: [], mode: 'standard' },
    reactor: null,
    staminaDeck: null,
    activeChase: null,
    activeHeist: null,
    activeSiege: null,
    activePuzzle: null,
    lingeringInjuries: [],
    mysteryBoard: { clues: [], theories: [], solved: false, culpritCanon: null },
    worldLegends: null,
    religions: [],
    nemeses: [],
    heroHooks: [],
    bonds: [],
    phobias: [],
    letters: [],
    futureLetters: [],
    rumors: [],
    settlements: {},
    npcSchedules: {},
    journalEntries: [],
    campaignMode: 'standard',
    timeLoop: { active: false, loopCount: 0, dayAnchor: 1, retainedKnowledge: [] },
    generation: 1,
    legacyLineage: [],
    activeCartridges: [],
    datalog: { datoms: [] },
    sceneAffordances: null,
    epilogue: null,
    narratorPersona: { active: false, name: 'The Chronicler', mood: 'dry', trust: 0 },
    voiceMode: { active: false, handsFree: false },
    readingPrefs: { dyslexiaFont: false, lineHeight: 1.65, showTelemetry: false },
    rlvrScores: [],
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
