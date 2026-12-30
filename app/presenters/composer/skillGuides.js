// Plain-English hover guides for D&D skills, composer lanes, and tactical position/effect.

export const SKILL_GUIDES = {
  athletics:       { ability: 'STR', summary: 'Climb sheer walls, force doors, swim against currents, jump gaps, or grapple foes.', example: 'Kick open the barred gate or haul yourself onto the ledge.' },
  acrobatics:      { ability: 'DEX', summary: 'Keep your footing on slick terrain, tumble past enemies, or land safely from a fall.', example: 'Vault across the narrow rafters without losing balance.' },
  sleight_of_hand: { ability: 'DEX', summary: 'Pick pockets, palm small objects, plant clues, or slip free of bindings unnoticed.', example: 'Lift the brass key from the guard’s belt while talking.' },
  stealth:         { ability: 'DEX', summary: 'Move silently, stay hidden in shadows, or tail someone without drawing notice.', example: 'Slip past the lantern patrol along the wet alley wall.' },
  arcana:          { ability: 'INT', summary: 'Identify spells, runes, magical wards, rift anomalies, and arcane artifacts.', example: 'Read the glowing sigils etched into the chrome cylinder.' },
  history:         { ability: 'INT', summary: 'Recall past wars, noble houses, ancient kingdoms, treaties, and local legends.', example: 'Recognize the crest on the ruined archway.' },
  investigation:   { ability: 'INT', summary: 'Deduce hidden clues, inspect mechanisms, find secret latches, and connect evidence.', example: 'Search the ledger for forged berth numbers.' },
  nature:          { ability: 'INT', summary: 'Identify beasts, herbs, poisons, terrain hazards, and natural weather patterns.', example: 'Tell whether the marsh spores are toxic or harmless.' },
  religion:        { ability: 'INT', summary: 'Understand deities, rites, sacred symbols, cults, and undead or planar lore.', example: 'Identify the shrine’s forgotten oath and warning.' },
  animal_handling: { ability: 'WIS', summary: 'Calm frightened mounts, read a creature’s mood, or coax wild beasts peacefully.', example: 'Soothe the spooked pack beast before it bolts.' },
  insight:         { ability: 'WIS', summary: 'Read body language, spot lies, and sense someone’s true motive or hidden tension.', example: 'Tell if the courier is hiding who hired them.' },
  medicine:        { ability: 'WIS', summary: 'Stabilize the dying, diagnose illnesses or toxins, and judge wounds accurately.', example: 'Check what kind of venom caused the fever.' },
  perception:      { ability: 'WIS', summary: 'Spot hidden traps, ambushes, faint sounds, tracks, or distant movement.', example: 'Scan the rooftops for watchers before stepping out.' },
  survival:        { ability: 'WIS', summary: 'Track quarry, navigate wilderness, forage supplies, and read trail hazards.', example: 'Follow the muddy boot prints toward the East Rift.' },
  deception:       { ability: 'CHA', summary: 'Bluff convincingly, maintain a disguise, or mislead someone with half-truths.', example: 'Claim you are an inspector sent by the Guild Clerk.' },
  intimidation:    { ability: 'CHA', summary: 'Pressure someone through presence, cold resolve, or credible threats.', example: 'Stare down the dock thugs until they back off.' },
  performance:     { ability: 'CHA', summary: 'Captivate a crowd with music, storytelling, acting, or dramatic flair.', example: 'Draw every eye in the tavern while your ally slips past.' },
  persuasion:      { ability: 'CHA', summary: 'Win trust, negotiate fair deals, or appeal to reason, honor, and empathy.', example: 'Convince the warden to grant you safe passage.' },
};

export const LANE_GUIDES = {
  auto: {
    title: 'Auto · Smart Router',
    summary: 'Automatically detects whether your message is a world action, NPC dialogue, or an OOC question.',
  },
  act: {
    title: 'Act · World Action',
    summary: 'Your character acts on the world — explores, rolls skill checks, fights, or advances time.',
  },
  chat: {
    title: 'Chat · In-Character Dialogue',
    summary: 'Speak directly to nearby NPCs in-character for low-stakes back-and-forth conversation.',
  },
  ooc: {
    title: 'OOC · Out of Character',
    summary: 'Talk to the GM/system as the player — ask rules/world questions or steer tone without your character saying it or ticking the clock.',
  },
};

export const POSITION_GUIDES = {
  controlled: 'Controlled: safe footing — setbacks stay minor.',
  risky: 'Risky: standard stakes — partial hits bring a cost.',
  desperate: 'Desperate: high danger — failure hits hard, success pays big.',
};

export const EFFECT_GUIDES = {
  limited: 'Limited effect (small progress).',
  standard: 'Standard effect (solid progress).',
  great: 'Great effect (major breakthrough).',
};
