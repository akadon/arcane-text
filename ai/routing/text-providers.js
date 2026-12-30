import { selectProviderForLane, isModelAllowedForLane } from './providers-v2.js';

export function resolveV3ProviderRoute({ lane = 'narrator', deployment = 'hosted', preferredModelId = null } = {}) {
  if (preferredModelId && !isModelAllowedForLane(preferredModelId, lane).allowed) {
    return selectProviderForLane({ lane, deployment });
  }
  return selectProviderForLane({ lane, deployment, preferredModelId });
}

export const NARRATOR_MODELS = [
  { id: 'glm-5.3-flash-uncensored', label: 'GLM 5.3 Flash Uncensored (Default)', note: 'Low-slop v3 storytelling, crisp JSON & fast streaming' },
  { id: 'deepseek-v4.1-flash-1214-uncensored', label: 'DeepSeek V4.1 Flash 1214', note: 'Balanced storytelling & fast fallback' },
  { id: 'deepseek-v4.1-flash-1017-uncensored', label: 'DeepSeek V4.1 Flash 1017', note: 'High-speed creative prose & expressive dialogue' },
];

export const ALLOWED_NARRATOR_MODELS = new Set(NARRATOR_MODELS.map(m => m.id));

export const NARRATOR = {
  provider: 'openuncensored',
  label: 'OpenUncensored',
  model: NARRATOR_MODELS[0].id,
  baseUrl: '/api/text/openuncensored/v1/chat/completions',
};

export const UTILITY = {
  provider: 'commandcode',
  label: 'Command Code',
  model: 'deepseek/deepseek-v4-flash',
};

export const TIP_PATH = '/api/text/tip';
export const GEAR_PATH = '/api/text/inventory';
export const AGENT_PATH = '/api/text/agent';
export const GLINER_EXTRACT_PATH = '/api/extract/gliner';

export const V3_NARRATOR_TIERS = [
  { id: 'glm-5.3', role: 'default_narrator', label: 'GLM-5.3', elo: 2077.8, slop: 1.2 },
  { id: 'kimi-k3.1-pro', role: 'prestige_narrator', label: 'Kimi K3.1 Pro', elo: 2169.8, slop: 1.3 },
  { id: 'glm-5.3-flash-uncensored', role: 'batched_council', label: 'GLM-5.3-Flash', elo: null, slop: null },
  { id: 'deepseek-v4.1-flash-1017-uncensored', role: 'archivist_fallback', label: 'DeepSeek V4.1 Flash 1017', elo: 1539.9, slop: 3.1 },
  { id: 'deepseek-v4-pro-0813', role: 'long_recap', label: 'DeepSeek V4 Pro', elo: 1552.5, slop: 2.7 },
];

export const BUNDLED_AGENT_IDS = new Set([
  'world_rules_bundle',
  'minds_continuity_bundle',
  'delta_extractor_bundle',
  'canon_quality_bundle',
]);

export const ALLOWED_AGENT_IDS = new Set([
  // Pre-turn & adjudication (16)
  'intent',
  'emotion_tone_detector',
  'spatial_stage_director',
  'npc_minds',
  'npc_persona',
  'memory_curator',
  'world_pacing',
  'ecology_weather_director',
  'rumor_gossip_scout',
  'threat_telegraph_director',
  'rules_adjudicator',
  'combat_choreographer',
  'afterlife_spirit_director',
  'morph_director',
  'arcana_director',
  'scene_director',
  // Companion & social (5)
  'companion_mind',
  'npc_agenda_simulator',
  'relationship_detector',
  'body_identity_detector',
  'dialogue_voice_director',
  // Post-turn detectors & verifiers (15)
  'art_director',
  'visual_continuity_auditor',
  'continuity',
  'fact_checker',
  'hostility_safety_auditor',
  'extraction_verifier',
  'cartographer',
  'loot_inventory_auditor',
  'quest_detective',
  'vow_goal_tracker',
  'mystery_weaver',
  'atmosphere_director',
  'faction_diplomat',
  'clock_tension_detector',
  'choice_architect',
  // World & memory (4)
  'prose_critic',
  'codex_lore_curator',
  'world_simulator',
  'chronicler',
  // Interactive on-demand (10)
  'lore_oracle',
  'shopkeeper_agent',
  'hint_strategist',
  'character_architect',
  'duel_opponent',
  'gm_coach',
  'dream_campfire_weaver',
  'contract_board_curator',
  'item_appraiser_agent',
  'codex_historian_agent',
]);

// Every new message starts at index zero. IDs are checked again by the local gateway.
export const STORY_ROUTES = [
  { ...UTILITY, baseUrl: NARRATOR.baseUrl },
  ...[NARRATOR_MODELS[0], NARRATOR_MODELS[1], NARRATOR_MODELS[2],
    { id: 'deepseek-v4.1-flash-0910-uncensored' },
  ].map(({ id }) => ({ ...NARRATOR, model: id })),
];
export const AGENT_ROUTES = [
  { ...UTILITY, baseUrl: AGENT_PATH },
  { ...NARRATOR, model: NARRATOR_MODELS[0].id, baseUrl: AGENT_PATH },
  { ...NARRATOR, model: NARRATOR_MODELS[1].id, baseUrl: AGENT_PATH },
];
ALLOWED_NARRATOR_MODELS.add('deepseek-v4.1-flash-0910-uncensored');
