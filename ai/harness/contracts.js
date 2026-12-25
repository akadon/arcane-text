// Typed contracts, deterministic JSON healing, and 1-shot micro-repair prompt builder.

import { parseHealedJson } from '../../engine/extraction/json-healer.js';

export const AGENT_CONTRACTS = {
  intent: { required: [], enums: { speechAct: ['inquiry', 'refusal', 'acceptance', 'negotiation', 'calm_beat', 'travel', 'hazard', 'action'] } },
  fact_checker: { required: ['passed', 'severity'], enums: { severity: ['none', 'minor', 'major'] } },
  prose_critic: { required: ['coherenceScore'] },
  art_director: { required: [], enums: { imageMode: ['default', 'feral', 'duo', 'scifi'] } },
  choice_architect: { required: ['upgrade'] },
  lore_oracle: { required: ['answer'] },
  shopkeeper_agent: { required: ['reply'] },
  hint_strategist: { required: [] },
  character_architect: { required: [] },
  duel_opponent: { required: ['spokenCounter'] },
};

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
    if (normalized[field] !== undefined && !allowed.includes(normalized[field])) {
      errors.push(`Invalid enum value for "${field}": ${String(normalized[field])}`);
    }
  }
  return { valid: errors.length === 0, errors, normalized };
}

export function parseAndValidateAgentOutput(raw, agentId) {
  const healedRes = parseHealedJson(raw);
  if (!healedRes.ok) {
    return { ok: false, data: null, healed: healedRes.healed, truncated: healedRes.truncated, errors: ['Invalid JSON'] };
  }
  const contract = AGENT_CONTRACTS[agentId];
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
