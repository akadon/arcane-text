// Typed contracts, deterministic JSON healing, and 1-shot micro-repair prompt builder.

import { parseHealedJson } from '../../engine/extraction/json-healer.js';

export const AGENT_CONTRACTS = {
  intent: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'speechAct'], enums: { speechAct: ['inquiry', 'refusal', 'acceptance', 'negotiation', 'calm_beat', 'travel', 'hazard', 'action'] } },
  emotion_tone_detector: { required: [], enums: { playerTone: ['calm', 'curious', 'warm', 'playful', 'guarded', 'weary', 'tense', 'resolute', 'tender'] } },
  spatial_stage_director: { required: [] },
  ecology_weather_director: { required: [] },
  rumor_gossip_scout: { required: [] },
  threat_telegraph_director: { required: [] },
  npc_minds: { required: [] },
  npc_persona: { required: [] },
  world_pacing: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'paceMode'], enums: { paceMode: ['calm', 'steady', 'escalate', 'resolve'] } },
  rules_adjudicator: { required: [] },
  combat_choreographer: { required: [], enums: { tempo: ['decisive', 'tactical', 'standoff'] } },
  afterlife_spirit_director: { required: [], enums: { perspective: ['spirit', 'collapsed', 'witness'] } },
  arcana_director: { required: [] },
  morph_director: { required: [] },
  memory_curator: { required: [] },
  scene_director: { required: [] },
  companion_mind: { required: [] },
  npc_agenda_simulator: { required: [] },
  art_director: { required: [], enums: { imageMode: ['default', 'feral', 'duo', 'scifi'], cameraShot: ['wide_establishing', 'medium_action', 'close_up', 'dutch_combat', 'overhead_tactical', ''] } },
  visual_continuity_auditor: { required: [] },
  hostility_safety_auditor: { required: ['hostilityDrift'], reasoningFirst: true, fieldOrder: ['evidence', 'hostilityDrift', 'severity'], enums: { severity: ['none', 'mild', 'high'] } },
  vow_goal_tracker: { required: [] },
  clock_tension_detector: { required: [] },
  codex_lore_curator: { required: [] },
  continuity: { required: [] },
  relationship_detector: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'shifts'] },
  body_identity_detector: { required: [], enums: { storyBody: ['feral', 'upright', 'unchanged'] } },
  extraction_verifier: { required: [] },
  mystery_weaver: { required: [] },
  fact_checker: { required: ['passed', 'severity'], reasoningFirst: true, fieldOrder: ['evidence', 'passed', 'severity'], enums: { severity: ['none', 'minor', 'major'] } },
  faction_diplomat: { required: [] },
  cartographer: { required: [] },
  loot_inventory_auditor: { required: [] },
  quest_detective: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'completed', 'clues'] },
  atmosphere_director: { required: [] },
  choice_architect: { required: ['upgrade'] },
  prose_critic: { required: ['coherenceScore'], reasoningFirst: true, fieldOrder: ['evidence', 'coherenceScore'] },
  dialogue_voice_director: { required: [] },
  world_simulator: { required: [] },
  chronicler: { required: [] },
  lore_oracle: { required: ['answer'] },
  shopkeeper_agent: { required: ['reply'] },
  hint_strategist: { required: [] },
  character_architect: { required: [] },
  duel_opponent: { required: ['spokenCounter'] },
  gm_coach: { required: [] },
  dream_campfire_weaver: { required: ['vignette'] },
  contract_board_curator: { required: ['contracts'] },
  item_appraiser_agent: { required: ['appraisal'] },
  codex_historian_agent: { required: ['dossier'] },
};

export const BUNDLED_CONTRACTS = {
  world_rules_bundle: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'staging', 'paceMode'], enums: { paceMode: ['calm', 'steady', 'escalate', 'resolve'] } },
  minds_continuity_bundle: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'playerTone', 'npcNotes'] },
  delta_extractor_bundle: { required: [], reasoningFirst: true, fieldOrder: ['evidence', 'npcs', 'offers', 'clues'] },
  canon_quality_bundle: { required: ['passed', 'severity'], reasoningFirst: true, fieldOrder: ['evidence', 'passed', 'severity', 'hostilityDrift'], enums: { severity: ['none', 'minor', 'major'], imageMode: ['default', 'feral', 'duo', 'scifi', ''], cameraShot: ['wide_establishing', 'medium_action', 'close_up', 'dutch_combat', 'overhead_tactical', ''] } },
};

export function validateReasoningFirstSchema(keys = [], contract = null) {
  if (!contract?.reasoningFirst || !Array.isArray(keys) || !keys.length) return { ok: true, reason: '' };
  const evIdx = keys.indexOf('evidence');
  if (evIdx < 0) return { ok: false, reason: 'Reasoning-first schema must include an "evidence" field before verdict fields.' };
  for (const reqField of (contract.fieldOrder || []).slice(1)) {
    const vIdx = keys.indexOf(reqField);
    if (vIdx >= 0 && evIdx > vIdx) {
      return { ok: false, reason: `Field "evidence" must appear before verdict field "${reqField}" (avoid alphabetical sorting).` };
    }
  }
  return { ok: true, reason: '' };
}

export function validateAgainstContract(data, contract) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Expected JSON object'], normalized: null };
  }
  const errors = [];
  const normalized = { ...data };
  if (!contract) return { valid: true, errors: [], normalized };

  for (const field of (contract.required || [])) {
    if (normalized[field] === undefined || normalized[field] === null) {
      errors.push(`Missing required field "${field}"`);
    }
  }
  for (const [field, allowed] of Object.entries(contract.enums || {})) {
    if (normalized[field] !== undefined) {
      if (typeof normalized[field] === 'string' && !allowed.includes(normalized[field])) {
        const lower = normalized[field].trim().toLowerCase();
        if (allowed.includes(lower)) normalized[field] = lower;
      }
      if (!allowed.includes(normalized[field])) {
        errors.push(`Invalid enum value for "${field}": ${String(normalized[field])}`);
      }
    }
  }
  return { valid: errors.length === 0, errors, normalized };
}

export function parseAndValidateAgentOutput(raw, agentId) {
  const healedRes = parseHealedJson(raw);
  if (!healedRes.ok) {
    return { ok: false, data: null, healed: healedRes.healed, truncated: healedRes.truncated, errors: ['Invalid JSON'] };
  }
  const contract = AGENT_CONTRACTS[agentId] || BUNDLED_CONTRACTS[agentId];
  const check = validateAgainstContract(healedRes.data, contract);
  return {
    ok: check.valid,
    data: check.normalized,
    healed: healedRes.healed,
    truncated: healedRes.truncated,
    errors: check.errors,
  };
}

export function buildMicroRepairMessages(raw = '', agentId = '', errors = []) {
  return [
    {
      role: 'system',
      content: `Repair this JSON output for agent "${agentId}". Fix ONLY the errors listed. Return strict JSON object only, no markdown or commentary.`,
    },
    {
      role: 'user',
      content: `Errors: ${(errors || []).join('; ') || 'malformed JSON'}\nRaw output:\n${String(raw).slice(0, 600)}`,
    },
  ];
}
