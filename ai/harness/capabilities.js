// Per-model capability profiles and health-aware cheapest-first route ranking.

import { getModelScorecards } from './telemetry.js';

export const MODEL_PROFILES = {
  'deepseek/deepseek-v4-flash': {
    id: 'deepseek/deepseek-v4-flash',
    provider: 'commandcode',
    tier: 'cheap',
    contextWindow: 64000,
    stripsThinkTags: true,
    jsonDiscipline: 0.9,
    defaultTemp: 0.25,
  },
  'deepseek-v4.1-flash-1214-uncensored': {
    id: 'deepseek-v4.1-flash-1214-uncensored',
    provider: 'openuncensored',
    tier: 'story',
    contextWindow: 64000,
    stripsThinkTags: true,
    jsonDiscipline: 0.88,
    defaultTemp: 0.78,
  },
  'glm-5.3-flash-uncensored': {
    id: 'glm-5.3-flash-uncensored',
    provider: 'openuncensored',
    tier: 'structured',
    contextWindow: 64000,
    stripsThinkTags: true,
    jsonDiscipline: 0.94,
    defaultTemp: 0.65,
  },
  'deepseek-v4.1-flash-1017-uncensored': {
    id: 'deepseek-v4.1-flash-1017-uncensored',
    provider: 'openuncensored',
    tier: 'story',
    contextWindow: 64000,
    stripsThinkTags: true,
    jsonDiscipline: 0.84,
    defaultTemp: 0.82,
  },
  'deepseek-v4.1-flash-0910-uncensored': {
    id: 'deepseek-v4.1-flash-0910-uncensored',
    provider: 'openuncensored',
    tier: 'fallback',
    contextWindow: 32000,
    stripsThinkTags: true,
    jsonDiscipline: 0.8,
    defaultTemp: 0.75,
  },
};

export function getModelProfile(modelId = '') {
  return MODEL_PROFILES[modelId] || {
    id: modelId,
    provider: 'unknown',
    tier: 'fallback',
    contextWindow: 32000,
    stripsThinkTags: true,
    jsonDiscipline: 0.75,
    defaultTemp: 0.7,
  };
}

/**
 * Rank fallback routes for a task while ALWAYS keeping index 0 (cheapest primary route)
 * first unless it has explicitly failed in this request.
 */
export function rankRoutesForTask(routes = [], { preferJson = false } = {}) {
  if (!Array.isArray(routes) || routes.length <= 1) return [...(routes || [])];
  const scorecards = getModelScorecards();
  const [primary, ...rest] = routes;
  const score = (route) => {
    const profile = getModelProfile(route.model);
    const card = scorecards[route.model];
    const health = card && card.calls >= 2 ? card.okRate : 0.85;
    const jsonBonus = preferJson ? profile.jsonDiscipline * 0.25 : 0;
    return health + jsonBonus;
  };
  return [primary, ...rest.sort((a, b) => score(b) - score(a))];
}
