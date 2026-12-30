/**
 * Storylets (QBN), Conversational Topic-Graph Pathfinding, Dendryscope Skein Heatmap,
 * and Lightweight Inkle inkjs Bridge (Volume 2, Frontier 1.2).
 */

import { evaluateRulePredicate } from '../rules/rule-elements.js';

/**
 * Select the highest-salience eligible storylet based on predicate specificity,
 * cooldowns, priority, and proximity to dramatic tension.
 */
export function selectStorylet(storylets = [], stateContext = {}, cooldowns = {}) {
  const turn = Number(stateContext.turn || 0);
  const targetTension = Number(stateContext.tension ?? 0.5);
  const ranked = [];

  for (const card of storylets) {
    if (!card || !card.id) continue;
    const readyAt = Number(cooldowns[card.id] || 0);
    if (turn < readyAt) continue;

    const predicate = card.predicate || [];
    if (!evaluateRulePredicate(predicate, stateContext)) continue;

    const specificity = Array.isArray(predicate) ? predicate.length : predicate ? 1 : 0;
    const tensionFit = 1 - Math.abs(Number(card.tension ?? 0.5) - targetTension);
    const priority = Number(card.priority || 0);
    const salience = Number((specificity * 1.25 + tensionFit + priority * 0.5).toFixed(3));
    ranked.push({ storylet: card, salience });
  }

  ranked.sort((a, b) => b.salience - a.salience);
  return {
    selected: ranked[0]?.storylet || null,
    salience: ranked[0]?.salience || 0,
    eligibleCount: ranked.length,
    candidates: ranked,
  };
}

/**
 * Apply a storylet's deterministic quality/flag effects and update cooldowns.
 */
export function applyStoryletEffects(state = {}, storylet = {}, turn = 0, cooldowns = {}) {
  const nextValues = { ...(state.values || {}) };
  const nextOptions = new Set(state.options || []);
  const effects = storylet.effects || {};

  for (const [k, delta] of Object.entries(effects.add || {})) {
    nextValues[k] = Number(nextValues[k] || 0) + Number(delta);
  }
  for (const [k, val] of Object.entries(effects.set || {})) {
    nextValues[k] = val;
  }
  for (const opt of effects.addOptions || []) nextOptions.add(opt);
  for (const opt of effects.removeOptions || []) nextOptions.delete(opt);

  const nextCooldowns = { ...cooldowns };
  if (storylet.id && Number(storylet.cooldownTurns || 0) > 0) {
    nextCooldowns[storylet.id] = turn + Number(storylet.cooldownTurns);
  }

  return {
    state: { ...state, values: nextValues, options: [...nextOptions] },
    cooldowns: nextCooldowns,
  };
}

/**
 * Emily Short conversational topic-graph pathfinding:
 * steers NPCs toward agenda targets while negatively weighting previously traversed edges.
 */
export function selectNextTopic(topicGraph = {}, currentTopic, agendaTargets = [], visitedEdges = {}) {
  const neighbors = Array.isArray(topicGraph[currentTopic]) ? topicGraph[currentTopic] : [];
  if (neighbors.length === 0) return null;

  const targetSet = new Set(agendaTargets);
  let best = null;
  let bestScore = -Infinity;

  for (const edge of neighbors) {
    const to = typeof edge === 'string' ? edge : edge.to;
    const baseWeight = typeof edge === 'string' ? 1 : Number(edge.weight ?? 1);
    const edgeKey = `${currentTopic}->${to}`;
    const visits = Number(visitedEdges[edgeKey] || 0);
    const agendaBonus = targetSet.has(to) ? 2.5 : 0;
    const revisitPenalty = visits * 1.75;
    const score = baseWeight + agendaBonus - revisitPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = { from: currentTopic, to, edgeKey, score: Number(score.toFixed(3)) };
    }
  }
  return best;
}

/**
 * Dendryscope skein heatmap: aggregates playtrace visits per (timestep, storyletId)
 * and flags unreachable or dead-end storylets before cartridge publication.
 */
export function buildSkeinHeatmap(storylets = [], playtraces = []) {
  const allIds = storylets.map((s) => s.id).filter(Boolean);
  const matrix = {};
  const visitCounts = Object.fromEntries(allIds.map((id) => [id, 0]));
  const terminalCounts = Object.fromEntries(allIds.map((id) => [id, 0]));

  for (const trace of playtraces) {
    if (!Array.isArray(trace) || trace.length === 0) continue;
    trace.forEach((storyletId, step) => {
      const key = `${step}:${storyletId}`;
      matrix[key] = (matrix[key] || 0) + 1;
      visitCounts[storyletId] = (visitCounts[storyletId] || 0) + 1;
    });
    const lastId = trace[trace.length - 1];
    terminalCounts[lastId] = (terminalCounts[lastId] || 0) + 1;
  }

  const unreachable = allIds.filter((id) => (visitCounts[id] || 0) === 0);
  const deadEnds = allIds.filter((id) => (visitCounts[id] || 0) > 0 && terminalCounts[id] === visitCounts[id]);
  return { matrix, visitCounts, unreachable, deadEnds };
}

/**
 * Bidirectional Ink bridge for authoring set pieces with inkjs or pure JS scripts.
 * Binds external deterministic functions and extracts # TAG directives (mood, audio, comfy).
 */
export function createInkBridge(initialVars = {}, externalFns = {}) {
  const vars = { ...initialVars };
  const bound = { ...externalFns };

  return {
    variablesState: vars,
    bindExternalFunction(name, fn) {
      bound[name] = fn;
    },
    callExternal(name, ...args) {
      if (typeof bound[name] !== 'function') {
        throw new Error(`Unbound ink external function: ${name}`);
      }
      return bound[name](...args);
    },
    parseTags(lines = []) {
      const tags = [];
      for (const raw of lines) {
        const idx = String(raw).indexOf('#');
        if (idx === -1) continue;
        const tagText = String(raw).slice(idx + 1).trim();
        const [key, ...rest] = tagText.split(':');
        tags.push({ key: key.trim().toLowerCase(), value: rest.join(':').trim() });
      }
      return tags;
    },
  };
}
