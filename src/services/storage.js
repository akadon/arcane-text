const PREFIX = 'at_saves_';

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
      storyId: state.story?.id,
      storyTitle: state.story?.title,
      character: state.character,
      history: state.history.slice(-50),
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

  restore(data, stories) {
    const story = stories.find(s => s.id === data.storyId) || stories[0];
    return {
      story,
      character: data.character,
      history: data.history || [],
      turn: data.turn || 0,
      flags: data.flags || {},
      npcs: data.npcs || {},
      locations: data.locations || {},
      currentLocation: data.currentLocation || 'Unknown',
      inventory: data.inventory || [],
      equipment: data.equipment || {},
      quests: data.quests || { active: [], completed: [], failed: [] },
      codex: data.codex || { npcs: [], locations: [], factions: [], terms: [] },
      level: data.level || 1,
      xp: data.xp || 0,
    };
  },
};
