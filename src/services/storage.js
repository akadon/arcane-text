const PREFIX = 'at_saves_';
const SAVE_VERSION = 1;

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
      history: state.history.slice(-80),
      turn: state.turn,
      flags: state.flags,
      npcs: state.npcs,
      locations: state.locations,
      currentLocation: state.currentLocation,
      inventory: state.inventory,
      equipment: state.equipment,
      quests: state.quests,
      codex: state.codex,
      level: state.level,
      xp: state.xp,
      sceneType: state.sceneType || 'exploration',
      act: state.act || 1,
      difficulty: state.difficulty || 'Medium',
      narrativeVerbosity: state.narrativeVerbosity || 'enhanced',
      tutorialSeen: state.tutorialSeen || false,
      puzzleNodes: state.puzzleNodes || {},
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
    const data = this.get(username);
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
    if (!data || data.version === SAVE_VERSION) return data;
    // v0 -> v1: add new fields with defaults
    if (!data.version || data.version < 1) {
      data.version = 1;
      data.sceneType = data.sceneType || 'exploration';
      data.act = data.act || 1;
      data.difficulty = data.difficulty || 'Medium';
      data.narrativeVerbosity = data.narrativeVerbosity || 'enhanced';
      data.tutorialSeen = data.tutorialSeen || false;
      data.puzzleNodes = data.puzzleNodes || {};
      if (data.flags === undefined) data.flags = {};
    }
    return data;
  },

  restore(data, stories) {
    const migrated = this.migrate(data);
    const story = stories.find(s => s.id === migrated.storyId) || stories[0];
    return {
      story,
      character: migrated.character,
      history: migrated.history || [],
      turn: migrated.turn || 0,
      flags: migrated.flags || {},
      npcs: migrated.npcs || {},
      locations: migrated.locations || {},
      currentLocation: migrated.currentLocation || 'Unknown',
      inventory: migrated.inventory || [],
      equipment: migrated.equipment || {},
      quests: migrated.quests || { active: [], completed: [], failed: [] },
      codex: migrated.codex || { npcs: [], locations: [], factions: [], terms: [] },
      level: migrated.level || 1,
      xp: migrated.xp || 0,
      sceneType: migrated.sceneType || 'exploration',
      act: migrated.act || 1,
      difficulty: migrated.difficulty || 'Medium',
      narrativeVerbosity: migrated.narrativeVerbosity || 'enhanced',
      tutorialSeen: migrated.tutorialSeen || false,
      puzzleNodes: migrated.puzzleNodes || {},
    };
  },
};
