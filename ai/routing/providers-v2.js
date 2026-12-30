/**
 * Volume 2 Next-Frontier Model Registry & Lane Guardrails (Frontier 2.5 & 2.6).
 * Includes hybrid SSM-Attention backbones, Heretic ARA/Biprojected uncensored models,
 * Mercury 2.5 commercial dLLM, and strict safety gating blocking open dLLMs
 * (LLaDA-8B / Dream-7B) from multi-turn tool-calling and agent lanes.
 */

export const VOLUME2_MODELS = Object.freeze([
  {
    id: 'ArliAI/GLM-4.6-Derestricted-v5',
    class: 'moe_biprojected',
    deployment: 'hosted',
    lanes: ['narrator', 'dialogue'],
    toolCallingSafe: true,
    ugi: 69.82,
    willingness: 9.8,
  },
  {
    id: 'coder3101/gemma-4-31B-it-heretic',
    class: 'dense_heretic',
    deployment: 'local_24gb',
    lanes: ['narrator', 'dialogue'],
    supportsControlVectors: true,
    toolCallingSafe: true,
    ugi: 65.69,
    willingness: 10.0,
  },
  {
    id: 'huihui-ai/Huihui-Qwen4-35B-A3B-abliterated',
    class: 'moe_abliterated',
    deployment: 'local_24gb',
    lanes: ['narrator', 'council', 'extractor'],
    supportsControlVectors: false,
    toolCallingSafe: true,
    willingness: 9.0,
  },
  {
    id: 'inception/mercury-2.5',
    class: 'commercial_dllm',
    deployment: 'hosted',
    lanes: ['council', 'extractor', 'compaction', 'voice'],
    toolCallingSafe: true,
    medianTokPerSec: 1107,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning',
    class: 'hybrid_ssm_attention',
    deployment: 'local_24gb',
    lanes: ['council', 'archivist', 'narrator'],
    contextTokens: 1000000,
    toolCallingSafe: true,
  },
  {
    id: 'xiaomi/mimo-v2.6-pro',
    class: 'moe_cached',
    deployment: 'hosted',
    lanes: ['narrator', 'council'],
    toolCallingSafe: true,
  },
  {
    id: 'liquid/lfm2.5-1.2b-thinking',
    class: 'hybrid_conv_gqa',
    deployment: 'local_cpu',
    lanes: ['extractor', 'compaction'],
    toolCallingSafe: false,
  },
  {
    id: 'open/llada-8b',
    class: 'open_dllm',
    deployment: 'local_12gb',
    lanes: ['experimental_prose'],
    toolCallingSafe: false,
    blockedLanes: ['council', 'extractor', 'tool_calling', 'agent'],
  },
  {
    id: 'open/dream-7b',
    class: 'open_dllm',
    deployment: 'local_12gb',
    lanes: ['experimental_prose'],
    toolCallingSafe: false,
    blockedLanes: ['council', 'extractor', 'tool_calling', 'agent'],
  },
]);

const TOOL_OR_AGENT_LANES = new Set(['council', 'extractor', 'tool_calling', 'agent']);

export function isModelAllowedForLane(modelId, lane = 'narrator') {
  const entry = VOLUME2_MODELS.find((m) => m.id === modelId);
  if (!entry) return { allowed: true, reason: 'unlisted_external' };

  if (entry.class === 'open_dllm' && TOOL_OR_AGENT_LANES.has(lane)) {
    return { allowed: false, reason: 'open_dllm_blocked_on_tool_or_agent_lane' };
  }
  if (Array.isArray(entry.blockedLanes) && entry.blockedLanes.includes(lane)) {
    return { allowed: false, reason: 'lane_explicitly_blocked' };
  }
  if (TOOL_OR_AGENT_LANES.has(lane) && entry.toolCallingSafe === false && entry.class === 'open_dllm') {
    return { allowed: false, reason: 'unsafe_for_tool_calling' };
  }
  return { allowed: true, reason: 'ok', entry };
}

/**
 * Select the highest-priority Volume 2 provider for a target lane and deployment budget.
 */
export function selectProviderForLane({
  lane = 'narrator',
  deployment = 'hosted',
  requireControlVectors = false,
  preferredModelId = null,
} = {}) {
  if (preferredModelId) {
    const check = isModelAllowedForLane(preferredModelId, lane);
    if (check.allowed && check.entry) {
      if (!requireControlVectors || check.entry.supportsControlVectors) {
        return { model: check.entry, fallbackUsed: false };
      }
    }
  }

  const candidates = VOLUME2_MODELS.filter((m) => {
    if (!m.lanes.includes(lane)) return false;
    if (deployment && m.deployment !== deployment) return false;
    if (requireControlVectors && !m.supportsControlVectors) return false;
    return isModelAllowedForLane(m.id, lane).allowed;
  });

  if (candidates.length > 0) {
    return { model: candidates[0], fallbackUsed: Boolean(preferredModelId) };
  }

  const anySafe = VOLUME2_MODELS.find(
    (m) => m.lanes.includes(lane) && isModelAllowedForLane(m.id, lane).allowed
  );
  return { model: anySafe || null, fallbackUsed: true };
}
