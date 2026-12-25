const AMBIENT_SOUNDS = [
  { id: 'auto', label: 'Auto (Biome)', icon: '🧭' },
  { id: 'none', label: 'Off', icon: '🔇' },
  { id: 'rain', label: 'Rain', icon: '🌧' },
  { id: 'campfire', label: 'Campfire', icon: '🔥' },
  { id: 'dungeon', label: 'Dungeon', icon: '🕳' },
  { id: 'forest', label: 'Forest', icon: '🌲' },
  { id: 'harbor', label: 'Harbor', icon: '⚓' },
  { id: 'scifi', label: 'Helios Synth', icon: '💠' },
  { id: 'tavern', label: 'Tavern', icon: '🍺' },
];

const SHORTCUTS = [
  { keys: '1 / 2 / 3', desc: 'Choose forward action' },
  { keys: 'C', desc: 'Hero & spells drawer' },
  { keys: 'I', desc: 'Pack & crafting drawer' },
  { keys: 'Q', desc: 'Chronicle, clocks & notes' },
  { keys: 'R', desc: 'Camp, rest & factions' },
  { keys: 'M', desc: 'Expand Living World Atlas' },
  { keys: 'W', desc: 'AI Workspace & memory' },
  { keys: 'Ctrl+O', desc: 'Oracle of Fate' },
  { keys: 'Ctrl+S', desc: 'Save / Load slots' },
  { keys: 'Ctrl+Z', desc: 'Undo last turn' },
  { keys: 'Ctrl+A', desc: 'Achievements' },
  { keys: '?', desc: 'Shortcuts & guide' },
  { keys: 'Esc', desc: 'Close panels' },
];

export { AMBIENT_SOUNDS, SHORTCUTS };
