// Metadata specs and preset definitions for all 50 specialist micro-chat agents.

export const AGENT_SPECS = {
  intent: {
    id: 'intent', phase: 'pre', group: 'pre',
    label: 'Intent Detector', shortLabel: 'Intent',
    desc: 'Classifies speech act, resolves short replies, and flags info-only questions.',
    maxTokens: 220, temperature: 0.15, timeoutMs: 4200,
  },
  emotion_tone_detector: {
    id: 'emotion_tone_detector', phase: 'pre', group: 'pre',
    label: 'Emotion & Tone Detector', shortLabel: 'Emotion',
    desc: 'Tracks player emotional posture, subtext, and grounded interpersonal continuity.',
    maxTokens: 200, temperature: 0.25, timeoutMs: 3800,
  },
  spatial_stage_director: {
    id: 'spatial_stage_director', phase: 'pre', group: 'pre',
    label: 'Spatial Stage Director', shortLabel: 'Staging',
    desc: 'Tracks who stands where, carried objects, sightlines, and exits across turns.',
    maxTokens: 200, temperature: 0.2, timeoutMs: 3800,
  },
  ecology_weather_director: {
    id: 'ecology_weather_director', phase: 'pre', group: 'world',
    label: 'Ecology & Weather Director', shortLabel: 'Ecology',
    desc: 'Turns weather, light level, and survival affordances into tactile sensory cues.',
    maxTokens: 180, temperature: 0.3, timeoutMs: 3600,
  },
  rumor_gossip_scout: {
    id: 'rumor_gossip_scout', phase: 'pre', group: 'world',
    label: 'Local Rumor & Gossip Scout', shortLabel: 'Gossip',
    desc: 'Surfaces grounded tavern/street chatter strictly from witnessed local events.',
    maxTokens: 180, temperature: 0.45, timeoutMs: 3600,
  },
  threat_telegraph_director: {
    id: 'threat_telegraph_director', phase: 'pre', group: 'pre',
    label: 'Threat Telegraph Director', shortLabel: 'Telegraph',
    desc: 'Provides fair warning signs and clear peaceful exits when danger approaches.',
    maxTokens: 200, temperature: 0.25, timeoutMs: 3800,
  },
  npc_minds: {
    id: 'npc_minds', phase: 'pre', group: 'minds',
    label: 'NPC Mind Director', shortLabel: 'NPC Minds',
    desc: 'Tracks NPC moods, agendas, emotional continuity, and witness boundaries.',
    maxTokens: 280, temperature: 0.35, timeoutMs: 4500,
  },
  npc_persona: {
    id: 'npc_persona', phase: 'pre', group: 'minds',
    label: 'Isolated Per-NPC Chat', shortLabel: 'NPC Persona',
    desc: 'Runs one private micro-chat per present NPC with ONLY their own witnessed facts.',
    maxTokens: 220, temperature: 0.4, timeoutMs: 4400,
  },
  world_pacing: {
    id: 'world_pacing', phase: 'pre', group: 'pre',
    label: 'Pacing Director', shortLabel: 'Pacing',
    desc: 'Detects beat loops, protects calm scenes, and nudges subtle world motion.',
    maxTokens: 200, temperature: 0.3, timeoutMs: 4200,
  },
  rules_adjudicator: {
    id: 'rules_adjudicator', phase: 'pre', group: 'pre',
    label: 'Rules Adjudicator', shortLabel: 'Rules',
    desc: 'Checks roll fairness, class/form leverage, and proportionate failure outcomes.',
    maxTokens: 220, temperature: 0.2, timeoutMs: 4200,
  },
  combat_choreographer: {
    id: 'combat_choreographer', phase: 'pre', group: 'pre',
    label: 'Combat Choreographer', shortLabel: 'Combat',
    desc: 'Tailors story vs tactical fight tempo, surface exploits, and peaceful exits.',
    maxTokens: 220, temperature: 0.3, timeoutMs: 4200,
  },
  afterlife_spirit_director: {
    id: 'afterlife_spirit_director', phase: 'pre', group: 'pre',
    label: 'Afterlife & Spirit Director', shortLabel: 'Spirit',
    desc: 'Maintains post-death, spirit-vs-body separation, and witness perception rules.',
    maxTokens: 220, temperature: 0.25, timeoutMs: 4200,
  },
  arcana_director: {
    id: 'arcana_director', phase: 'pre', group: 'pre',
    label: 'Arcana & Spell Director', shortLabel: 'Arcana',
    desc: 'Notes spell resonance, ley-lines, zone chemistry, and Helios tech interference.',
    maxTokens: 200, temperature: 0.3, timeoutMs: 3600,
  },
  morph_director: {
    id: 'morph_director', phase: 'pre', group: 'minds',
    label: 'Morph & Form Director', shortLabel: 'Morph',
    desc: 'Tracks active transformation sensations, paws/tail physics, and bystander cues.',
    maxTokens: 220, temperature: 0.35, timeoutMs: 3600,
  },
  memory_curator: {
    id: 'memory_curator', phase: 'pre', group: 'pre',
    label: 'Semantic Memory Curator', shortLabel: 'Memory',
    desc: 'Selects the most conceptually relevant past facts to prevent long-campaign amnesia.',
    maxTokens: 220, temperature: 0.2, timeoutMs: 3600,
  },
  scene_director: {
    id: 'scene_director', phase: 'pre', group: 'pre',
    label: 'Scene Director Synthesizer', shortLabel: 'Director',
    desc: 'Stage-2 synthesizer reconciling Stage-1 briefs into one contradiction-free plan.',
    maxTokens: 280, temperature: 0.25, timeoutMs: 1600,
  },
  companion_mind: {
    id: 'companion_mind', phase: 'pre', group: 'minds',
    label: 'Companion Mind', shortLabel: 'Companion',
    desc: 'Gives active companions an inner voice, bond continuity, and campfire vignettes.',
    maxTokens: 220, temperature: 0.45, timeoutMs: 4400,
  },
  npc_agenda_simulator: {
    id: 'npc_agenda_simulator', phase: 'post', group: 'minds',
    label: 'Offscreen NPC Agenda Sim', shortLabel: 'NPC Sim',
    desc: 'Runs isolated micro-chats for offscreen NPCs to quietly advance their own goals.',
    maxTokens: 200, temperature: 0.35, timeoutMs: 5500,
  },
  art_director: {
    id: 'art_director', phase: 'post', group: 'post',
    label: 'Art Director', shortLabel: 'Art',
    desc: 'Builds Nova Furry XL Danbooru tags, feral/duo modes, and visual delta checks.',
    maxTokens: 240, temperature: 0.25, timeoutMs: 5000,
  },
  visual_continuity_auditor: {
    id: 'visual_continuity_auditor', phase: 'post', group: 'post',
    label: 'Visual Continuity Auditor', shortLabel: 'Visual ID',
    desc: 'Locks wardrobe, coat, injuries, and feral vs anthro visual consistency across scenes.',
    maxTokens: 220, temperature: 0.15, timeoutMs: 5000,
  },
  hostility_safety_auditor: {
    id: 'hostility_safety_auditor', phase: 'post', group: 'post',
    label: 'Hostility & Pacing Auditor', shortLabel: 'Hostility',
    desc: 'Detects unprovoked NPC aggression or unsolicited rewards to re-ground the next turn.',
    maxTokens: 200, temperature: 0.15, timeoutMs: 5000,
  },
  vow_goal_tracker: {
    id: 'vow_goal_tracker', phase: 'post', group: 'post',
    label: 'Vow & Goal Tracker', shortLabel: 'Vows',
    desc: 'Detects earned progress toward sworn vows and active player goals.',
    maxTokens: 200, temperature: 0.15, timeoutMs: 5000,
  },
  clock_tension_detector: {
    id: 'clock_tension_detector', phase: 'post', group: 'world',
    label: 'World Clock Detector', shortLabel: 'Clocks',
    desc: 'Audits whether the scene naturally advanced or slowed active world clocks (-1..+1).',
    maxTokens: 200, temperature: 0.15, timeoutMs: 5000,
  },
  codex_lore_curator: {
    id: 'codex_lore_curator', phase: 'post', group: 'world',
    label: 'Codex Lore Curator', shortLabel: 'Lore',
    desc: 'Captures notable world terms, local customs, and relics into Codex without spoilers.',
    maxTokens: 220, temperature: 0.2, timeoutMs: 5500,
  },
  continuity: {
    id: 'continuity', phase: 'post', group: 'post',
    label: 'Continuity Auditor', shortLabel: 'Continuity',
    desc: 'Filters scenery from real NPCs, tracks offers, witness facts, and canon rules.',
    maxTokens: 320, temperature: 0.15, timeoutMs: 7000,
  },
  relationship_detector: {
    id: 'relationship_detector', phase: 'post', group: 'minds',
    label: 'Relationship Detector', shortLabel: 'Relations',
    desc: 'Detects bounded trust shifts, standing NPC refusals, and speech voice cues.',
    maxTokens: 260, temperature: 0.2, timeoutMs: 6000,
  },
  body_identity_detector: {
    id: 'body_identity_detector', phase: 'post', group: 'post',
    label: 'Body & Identity Detector', shortLabel: 'Body/ID',
    desc: 'Tracks feral vs upright posture, exposure telegraphing, and portrait cues.',
    maxTokens: 220, temperature: 0.15, timeoutMs: 5000,
  },
  extraction_verifier: {
    id: 'extraction_verifier', phase: 'post', group: 'post',
    label: 'Extraction Verifier', shortLabel: 'Extract',
    desc: 'Fires ONLY on ambiguous low-confidence prose spans from engine/extraction.',
    maxTokens: 200, temperature: 0.1, timeoutMs: 4500,
  },
  mystery_weaver: {
    id: 'mystery_weaver', phase: 'pre', group: 'pre',
    label: 'Mystery Weaver', shortLabel: 'Mystery',
    desc: 'Fires ONLY when the Evidence Graph spots 3+ unlinked clues needing payoff.',
    maxTokens: 220, temperature: 0.35, timeoutMs: 4000,
  },
  fact_checker: {
    id: 'fact_checker', phase: 'post', group: 'post',
    label: 'Fact & Contradiction Verifier', shortLabel: 'Fact Check',
    desc: 'Audits prose against name, feral form, death state, location, and witness facts.',
    maxTokens: 240, temperature: 0.1, timeoutMs: 6000,
  },
  faction_diplomat: {
    id: 'faction_diplomat', phase: 'post', group: 'world',
    label: 'Faction Diplomat', shortLabel: 'Factions',
    desc: 'Applies bounded [-1, +1] standing ripples from what factions actually heard.',
    maxTokens: 220, temperature: 0.2, timeoutMs: 6000,
  },
  cartographer: {
    id: 'cartographer', phase: 'post', group: 'post',
    label: 'Cartographer', shortLabel: 'Atlas',
    desc: 'Validates place names, updates location summaries, and extracts rumored landmarks.',
    maxTokens: 240, temperature: 0.2, timeoutMs: 6000,
  },
  loot_inventory_auditor: {
    id: 'loot_inventory_auditor', phase: 'post', group: 'post',
    label: 'Loot & Inventory Auditor', shortLabel: 'Loot Audit',
    desc: 'Catches spurious regex item grabs on the current turn and detects consumed consumables.',
    maxTokens: 220, temperature: 0.1, timeoutMs: 5500,
  },
  quest_detective: {
    id: 'quest_detective', phase: 'post', group: 'post',
    label: 'Quest & Clue Detective', shortLabel: 'Clues',
    desc: 'Marks completed quest objectives and captures non-duplicate clues without inventing quests.',
    maxTokens: 240, temperature: 0.2, timeoutMs: 6000,
  },
  atmosphere_director: {
    id: 'atmosphere_director', phase: 'post', group: 'world',
    label: 'Atmosphere & Soundscape', shortLabel: 'Atmosphere',
    desc: 'Tracks lighting mood, sensory anchors, weather hints, and ambient audio tracks.',
    maxTokens: 200, temperature: 0.3, timeoutMs: 5500,
  },
  choice_architect: {
    id: 'choice_architect', phase: 'post', group: 'post',
    label: 'Choice Architect', shortLabel: 'Choices',
    desc: 'Upgrades weak or repetitive action suggestions with form-aware options.',
    maxTokens: 300, temperature: 0.45, timeoutMs: 6500,
  },
  prose_critic: {
    id: 'prose_critic', phase: 'post', group: 'world',
    label: 'Prose Critic', shortLabel: 'Critic',
    desc: 'Scores coherence, repetition, POV drift, and hostility drift for the next turn.',
    maxTokens: 200, temperature: 0.15, timeoutMs: 5500,
  },
  dialogue_voice_director: {
    id: 'dialogue_voice_director', phase: 'post', group: 'world',
    label: 'Dialogue Voice Director', shortLabel: 'Voices',
    desc: 'Assigns distinct speaker emotions and Kokoro TTS voices to quoted lines.',
    maxTokens: 280, temperature: 0.2, timeoutMs: 6000,
  },
  world_simulator: {
    id: 'world_simulator', phase: 'post', group: 'world',
    label: 'World Simulator', shortLabel: 'World Sim',
    desc: 'Produces quiet offscreen faction ripples and living-world rumors between scenes.',
    maxTokens: 220, temperature: 0.4, timeoutMs: 6500,
  },
  chronicler: {
    id: 'chronicler', phase: 'post', group: 'world',
    label: 'Background Chronicler', shortLabel: 'Chronicler',
    desc: 'Periodically distills open threads and NPC arcs into safe chronicle memory.',
    maxTokens: 640, temperature: 0.25, timeoutMs: 10000,
  },
  lore_oracle: {
    id: 'lore_oracle', phase: 'interactive', group: 'interactive',
    label: 'Lore & Oracle Agent', shortLabel: 'Oracle',
    desc: 'Answers turn-free info questions and interprets Oracle rolls from visible facts.',
    maxTokens: 480, temperature: 0.25, timeoutMs: 12000,
  },
  shopkeeper_agent: {
    id: 'shopkeeper_agent', phase: 'interactive', group: 'interactive',
    label: 'Shopkeeper Chat Agent', shortLabel: 'Shopkeeper',
    desc: 'Powers live in-character haggling and deal pitching inside shops.',
    maxTokens: 220, temperature: 0.45, timeoutMs: 8000,
  },
  hint_strategist: {
    id: 'hint_strategist', phase: 'interactive', group: 'interactive',
    label: 'Hint Strategist', shortLabel: 'Hints',
    desc: 'Generates 3-tier spoiler-free hints plus a peaceful alternative.',
    maxTokens: 260, temperature: 0.35, timeoutMs: 8000,
  },
  character_architect: {
    id: 'character_architect', phase: 'interactive', group: 'interactive',
    label: 'Character Architect', shortLabel: 'Hero Craft',
    desc: 'Weaves vivid grounded appearance, backstory, and portrait visual lock on demand.',
    maxTokens: 320, temperature: 0.55, timeoutMs: 9000,
  },
  duel_opponent: {
    id: 'duel_opponent', phase: 'interactive', group: 'interactive',
    label: 'Social Duel Rival', shortLabel: 'Duel Rival',
    desc: 'Generates live in-character counter-arguments and tells during Social Duels.',
    maxTokens: 220, temperature: 0.5, timeoutMs: 7000,
  },
  gm_coach: {
    id: 'gm_coach', phase: 'interactive', group: 'interactive',
    label: 'GM Mode Coach', shortLabel: 'GM Coach',
    desc: 'Suggests checks, DCs, and NPC reaction hooks after each AI Player action.',
    maxTokens: 240, temperature: 0.35, timeoutMs: 7000,
  },
  dream_campfire_weaver: {
    id: 'dream_campfire_weaver', phase: 'interactive', group: 'interactive',
    label: 'Dream & Campfire Weaver', shortLabel: 'Dreams',
    desc: 'Weaves atmospheric rest reflections, quiet dreams, and companion moments during rest.',
    maxTokens: 240, temperature: 0.55, timeoutMs: 8000,
  },
  contract_board_curator: {
    id: 'contract_board_curator', phase: 'interactive', group: 'interactive',
    label: 'Contract Board Curator', shortLabel: 'Board',
    desc: 'Generates fresh local guild notices and leads tied to current clocks and factions.',
    maxTokens: 320, temperature: 0.45, timeoutMs: 8000,
  },
  item_appraiser_agent: {
    id: 'item_appraiser_agent', phase: 'interactive', group: 'interactive',
    label: 'Item Lore Appraiser', shortLabel: 'Appraiser',
    desc: 'Inspects an item’s craftsmanship, history, and practical use without spoiling curses.',
    maxTokens: 240, temperature: 0.35, timeoutMs: 7500,
  },
  codex_historian_agent: {
    id: 'codex_historian_agent', phase: 'interactive', group: 'interactive',
    label: 'Codex Dossier Historian', shortLabel: 'Historian',
    desc: 'Synthesizes witnessed facts, evidence links, and open threads for any Codex entry.',
    maxTokens: 300, temperature: 0.25, timeoutMs: 8000,
  },
};

export const AGENT_IDS = Object.keys(AGENT_SPECS);

export const ALL_ON = Object.fromEntries(AGENT_IDS.map(id => [id, true]));
export const BALANCED_ON = Object.fromEntries(AGENT_IDS.map(id => [id, [
  'intent', 'emotion_tone_detector', 'spatial_stage_director', 'npc_minds', 'npc_persona',
  'memory_curator', 'rules_adjudicator', 'art_director', 'visual_continuity_auditor',
  'continuity', 'fact_checker', 'hostility_safety_auditor', 'relationship_detector',
  'body_identity_detector', 'quest_detective', 'lore_oracle',
].includes(id)]));
export const ECONOMY_ON = Object.fromEntries(AGENT_IDS.map(id => [id, [
  'intent', 'npc_minds', 'rules_adjudicator', 'art_director',
  'continuity', 'fact_checker', 'hostility_safety_auditor', 'lore_oracle',
].includes(id)]));
export const LIGHT_ON = Object.fromEntries(AGENT_IDS.map(id => [id, [
  'intent', 'art_director', 'lore_oracle', 'hint_strategist',
].includes(id)]));

export const COUNCIL_PRESETS = {
  full: { id: 'full', label: 'Deep Council (50)', desc: 'All 50 specialist micro-agents + per-NPC fan-outs + Stage-2 synthesizer.' },
  bundled: { id: 'bundled', label: 'v3 4-Batch Council (4)', desc: '2 shared-prefix pre-turn bundles + deterministic JS merger + 2 async post-turn bundles (~74% lower cost).' },
  balanced: { id: 'balanced', label: 'Balanced (16)', desc: 'Core intent, emotion, staging, per-NPC minds, visual ID, hostility guard & oracle.' },
  economy: { id: 'economy', label: 'Economy (8)', desc: 'Low-latency core: Intent, NPC Minds, Rules, Art, Continuity, Fact Check, Hostility & Oracle.' },
  light: { id: 'light', label: 'Light (4)', desc: 'Fast minimal set: Intent, Art Director, Oracle & Hints.' },
  classic: { id: 'classic', label: 'Single-Chat', desc: 'Classic single narrator request without extra micro-chats.' },
};
