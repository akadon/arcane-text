// --- Trap Types (#12) ---
export const TRAP_TYPES = {
  pit: { name: 'Pit Trap', type: 'mechanical', dc: 12, clues: ['Faint crack in the floor', 'Draft of cold air from below', 'Scattered leaves concealing an edge'], effect: 'Fall 10-20 feet, take falling damage' },
  poison_needle: { name: 'Poison Needle', type: 'mechanical', dc: 13, clues: ['Tiny hole in the lock', 'Faint residue around the mechanism', 'Discolored metal on the latch'], effect: 'Poisoned condition for 2 turns, 1d8 poison damage' },
  rune_trap: { name: 'Arcane Rune', type: 'magical', dc: 14, clues: ['Faintly glowing symbols', 'Smell of ozone in the air', 'Warmth radiating from the surface'], effect: 'Explosion of elemental energy, 2d8 damage' },
  collapsing_ceiling: { name: 'Collapsing Ceiling', type: 'mechanical', dc: 15, clues: ['Cracks in the ceiling arch', 'Dust falling from above', 'Creaking sounds when the room is entered'], effect: 'Rocks fall, 3d6 damage, room becomes difficult terrain' },
  gas_trap: { name: 'Poison Gas', type: 'alchemical', dc: 13, clues: ['Strange hissing sound', 'Faint green mist near vents', 'Dead insects near the floor grates'], effect: 'Poison gas fills the area, poisoned and blinded for 1d4 turns' },
  snare: { name: 'Snare Trap', type: 'mechanical', dc: 11, clues: ['Disturbed earth in a pattern', 'Fishing line glinting in torchlight', 'Tree branch bent at an unnatural angle'], effect: 'Hoisted into the air, restrained condition' },
  glyph: { name: 'Glyph of Warding', type: 'magical', dc: 16, clues: ['Intricate arcane circle on the floor', 'The air hums with stored energy', 'Dust motes dance in an invisible current'], effect: 'Stored spell releases, 5d8 damage or powerful control effect' },
  rolling_boulder: { name: 'Rolling Boulder', type: 'mechanical', dc: 14, clues: ['Worn grooves in the floor', 'Tripwire at ankle height', 'Distant rumbling when weight shifts'], effect: 'Boulder rolls down corridor, 4d6 damage, DEX save for half' },
};

export function generateTrapForArea(location, difficulty, random = Math.random) {
  const types = Object.entries(TRAP_TYPES);
  const idx = Math.floor(random() * types.length);
  const [id, trap] = types[idx];
  const diffMod = { Easy: -2, Medium: 0, Hard: 2 };
  const trapId = random !== Math.random
    ? `${id}_${Math.floor(random() * 0x7fffffff).toString(36)}`
    : `${id}_${Date.now().toString(36)}`;
  return {
    id: trapId,
    name: trap.name,
    type: trap.type,
    dc: Math.max(8, Math.min(20, trap.dc + (diffMod[difficulty] || 0))),
    detected: false,
    disarmed: false,
    clues: trap.clues,
    effect: trap.effect,
  };
}

// --- Downtime Activities (#9) ---
export const DOWNTIME_ACTIVITIES = [
  { activity: 'training', label: 'Weapon Training', target: 5, description: 'Practice to gain proficiency or a +1 bonus with a specific weapon' },
  { activity: 'research', label: 'Research', target: 4, description: 'Study at a library or archive to uncover lore, identify items, or find clues' },
  { activity: 'carousing', label: 'Carousing', target: 3, description: 'Drink, gamble, and socialize to build reputation and gather rumors' },
  { activity: 'crafting', label: 'Extended Crafting', target: 6, description: 'Spend significant time crafting a complex item or upgrading equipment' },
  { activity: 'meditation', label: 'Meditation', target: 4, description: 'Quiet reflection to gain insight, recover from trauma, or develop spiritual abilities' },
  { activity: 'business', label: 'Business Venture', target: 5, description: 'Start or manage a business to generate ongoing gold income' },
  { activity: 'teaching', label: 'Teaching', target: 4, description: 'Train a companion or apprentice to improve their abilities' },
  { activity: 'scouting', label: 'Reconnaissance', target: 3, description: 'Survey the area to reveal locations, threats, and opportunities' },
  { activity: 'performing', label: 'Performing', target: 3, description: 'Entertain crowds for gold, fame, and connections' },
  { activity: 'hunting', label: 'Hunting & Foraging', target: 4, description: 'Gather food, materials, and discover the local wildlife' },
];

// --- Lore Fragment Themes (#11) ---
export const LORE_THEMES = {
  ancient_empire: { theme: 'The Fallen Empire', pieces: 4, description: 'A great civilization collapsed long ago. Why?' },
  dark_prophecy: { theme: 'The Dark Prophecy', pieces: 3, description: 'An ancient text foretells a coming calamity.' },
  lost_artifact: { theme: 'The Lost Relic', pieces: 4, description: 'A powerful artifact was hidden. Its location is scattered across lore fragments.' },
  forbidden_knowledge: { theme: 'Forbidden Knowledge', pieces: 3, description: 'Some things were never meant to be known. The truth is dangerous.' },
  secret_society: { theme: 'The Hidden Hand', pieces: 4, description: 'A shadowy organization pulls the strings behind events.' },
  divine_conflict: { theme: 'War of the Gods', pieces: 3, description: 'The gods are not at peace. Their conflicts spill into the mortal realm.' },
  dragon_lore: { theme: 'The Age of Dragons', pieces: 4, description: 'Dragons once ruled this land. Their secrets remain.' },
  fey_mystery: { theme: 'The Feywild Crossing', pieces: 3, description: 'The veil between worlds is thin here. The fey have left their marks.' },
  elemental_crisis: { theme: 'The Unbalanced Elements', pieces: 3, description: 'The elemental planes are bleeding into the material world.' },
  royal_secret: { theme: 'Blood and Crown', pieces: 4, description: 'The royal family harbors a dark secret that could shatter the kingdom.' },
};

export function getLoreTheme(id) {
  return LORE_THEMES[id] || { theme: 'Mystery', pieces: 3, description: 'An unsolved mystery.' };
}

// --- Campaign Arc Milestones (#2) ---
export function getArcMilestones(act) {
  const milestones = {
    1: ['Introduce the central threat', 'Meet the key ally', 'Discover the first clue', 'Make a choice about involvement'],
    2: ['Suffer a setback or betrayal', 'Learn the true scope of the threat', 'Gain a crucial advantage or artifact', 'The antagonist responds directly'],
    3: ['Assemble allies for the final confrontation', 'Make a sacrifice or difficult choice', 'Confront the antagonist', 'Resolution and epilogue'],
  };
  return milestones[act] || milestones[1];
}

export function computeArcTension(act, turn, milestones = []) {
  const baseByAct = { 1: 2, 2: 5, 3: 7 };
  const base = baseByAct[act] || 2;
  const turnBonus = Math.min(4, Math.floor(turn / 10));
  const milestoneBonus = milestones.length;
  return Math.min(10, base + turnBonus + milestoneBonus);
}

// --- Reaction Triggers (#7) ---
export const REACTION_TRIGGERS = [
  { trigger: 'attack', description: 'When an enemy attacks me or an ally' },
  { trigger: 'spell', description: 'When someone casts a spell within sight' },
  { trigger: 'movement', description: 'When an enemy moves within range' },
  { trigger: 'door', description: 'When a door or container is opened' },
  { trigger: 'sound', description: 'When a specific sound or alarm is heard' },
  { trigger: 'signal', description: 'When an ally gives a predetermined signal' },
  { trigger: 'trap', description: 'When a trap is triggered nearby' },
  { trigger: 'threat', description: 'When someone draws a weapon or makes a threat' },
];

// --- Defined Puzzles (#3) ---
export const STRUCTURED_PUZZLES = [
  {
    id: 'mirror_room',
    name: 'Hall of Mirrors',
    description: 'A room lined with mirrors, each reflecting a different version of yourself. One mirror shows you holding a key.',
    solution: 'Touch the mirror that shows you holding the key — it is the real one, the rest are illusions.',
    hints: ['Some reflections move slightly out of sync', 'The real key is not in your reflection — look for the mirror where the key appears first', 'Break the correct mirror to reveal a hidden passage'],
    dc: 12,
  },
  {
    id: 'riddle_statues',
    name: 'The Three Statues',
    description: 'Three statues stand in a row. One always tells truth, one always lies, one answers randomly. A plaque reads: "Which of us holds the way forward?"',
    solution: 'Ask the left statue: "If I asked the middle statue which path is safe, what would it say?" Then do the opposite.',
    hints: ['The random one can be identified by asking the same question twice', 'The liar will always point you wrong — use them against themselves', 'Only one statue has worn hands from being touched'],
    dc: 13,
  },
  {
    id: 'alchemical_sequence',
    name: 'Alchemical Sequence',
    description: 'Seven vials of colored liquid sit in a rack. A note reads: "Red before blue, green after yellow, purple never with red, white between blue and green."',
    solution: 'Arrange the vials: Yellow, Green, White, Blue, Red, Purple. (Purple goes last since it cannot be with Red.)',
    hints: ['Write down each constraint and eliminate impossible positions', 'Start with the red-blue relationship — it locks two positions', 'The white vial is the anchor — it must sit between blue and green'],
    dc: 14,
  },
  {
    id: 'weight_puzzle',
    name: 'The Weighing Scales',
    description: 'Nine identical-looking coins. One is slightly heavier. You have a balance scale and two weighings.',
    solution: 'Weigh 3 vs 3. If equal, the heavy coin is in the remaining 3. If not, take the heavier group of 3. Second weighing: 1 vs 1 from the group of 3.',
    hints: ['Divide into groups of three — it is the only way with two weighings', 'The first weighing tells you which group of three has the heavy coin', 'If two coins balance, the third unweighed coin is the heavy one'],
    dc: 12,
  },
  {
    id: 'moonlight_puzzle',
    name: 'The Moonlight Chamber',
    description: 'A circular room with eight pillars. Each pillar has a rune that glows in moonlight. A shaft of moonlight from the ceiling only hits one pillar at a time. The door has eight symbols in a specific order.',
    solution: 'Use mirrors or reflective surfaces to redirect the moonlight to hit the pillars in the correct sequence.',
    hints: ['The shaft moves as the moon moves — you may need to wait or adjust mirrors', 'The sequence on the door matches a constellation visible through the ceiling', 'Your shield or a polished blade can serve as a mirror'],
    dc: 13,
  },
  {
    id: 'echo_chamber',
    name: 'The Echo Chamber',
    description: 'A cavern where sounds echo in strange patterns. Words spoken in one spot are repeated at another. A locked door has a mouth-shaped opening.',
    solution: 'Stand in different positions and speak the password fragments that echo back — the correct order is revealed by the echo pattern.',
    hints: ['Listen carefully to where echoes come from — each position reveals a different word', 'The echoes get louder when you are standing in the correct spot', 'Try singing or humming — the room responds to melody, not just words'],
    dc: 11,
  },
];

export function getPuzzle(id, random = Math.random) {
  return STRUCTURED_PUZZLES.find(p => p.id === id) || STRUCTURED_PUZZLES[Math.floor(random() * STRUCTURED_PUZZLES.length)];
}

export function getRandomPuzzle(random = Math.random) {
  return STRUCTURED_PUZZLES[Math.floor(random() * STRUCTURED_PUZZLES.length)];
}

// --- Scene Illustration Prompts (#15) ---
export function generateIllustrationPrompt(scene, character, location, weather) {
  const elements = [];
  if (character.name) elements.push(`${character.race} ${character.class} named ${character.name}`);
  if (location) elements.push(`in ${location}`);
  if (weather && weather !== 'clear') elements.push(`during ${weather} weather`);
  const context = elements.join(', ');
  return `Fantasy artwork, digital painting style, dramatic lighting: ${context}. Scene: ${scene || 'A lone adventurer stands at the threshold of an unknown journey.'}. Rich colors, painterly textures, atmospheric, high quality.`;
}
