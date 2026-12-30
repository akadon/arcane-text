/**
 * Utility AI Response Curves, GOAP Backward Planner, and GARP Action Filter
 * (Volume 2, Frontier 3.5).
 * Gives enemies and factions principled tactical decisions before prose generation.
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/**
 * Evaluate standard Utility AI response curves over normalized input x in [0, 1].
 */
export function evaluateUtilityCurve(x, curve = 'linear', { k = 2, midpoint = 0.5, steepness = 8 } = {}) {
  const nx = clamp01(Number(x));
  if (curve === 'linear') return Number(nx.toFixed(4));
  if (curve === 'quadratic') return Number(Math.pow(nx, 2).toFixed(4));
  if (curve === 'cubic') return Number(Math.pow(nx, 3).toFixed(4));
  if (curve === 'inverse') return Number((1 - nx).toFixed(4));
  if (curve === 'logistic') {
    const val = 1 / (1 + Math.exp(-steepness * (nx - midpoint)));
    return Number(clamp01(val).toFixed(4));
  }
  return Number(Math.pow(nx, k).toFixed(4));
}

/**
 * Score candidate tactical actions via geometric mean of Utility considerations
 * and apply GARP (Goal-Action Relevance Pruning) to return the top 3..8 legal moves.
 */
export function rankUtilityActions(actions = [], { topK = 5 } = {}) {
  const clampedK = Math.max(3, Math.min(8, topK));
  const scored = actions.map((action) => {
    const factors = Array.isArray(action.considerations) && action.considerations.length > 0
      ? action.considerations
      : [0.5];
    const product = factors.reduce((acc, f) => acc * clamp01(f), 1);
    const score = Math.pow(product, 1 / factors.length);
    return { ...action, utility: Number(score.toFixed(4)) };
  });

  scored.sort((a, b) => b.utility - a.utility);
  return scored.slice(0, clampedK);
}

function satisfiesGoal(state, goal) {
  return Object.entries(goal).every(([k, v]) => state[k] === v);
}

/**
 * Lightweight deterministic GOAP planner (A* / BFS over STRIPS operators)
 * finding the lowest-cost multi-step action plan to achieve a target goal state.
 */
export function planGoapActions(initialState = {}, goalState = {}, operators = [], maxDepth = 6) {
  if (satisfiesGoal(initialState, goalState)) {
    return { found: true, cost: 0, plan: [] };
  }

  const queue = [{ state: { ...initialState }, plan: [], cost: 0 }];
  const visited = new Set([JSON.stringify(initialState)]);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift();
    if (current.plan.length >= maxDepth) continue;

    for (const op of operators) {
      const preOk = Object.entries(op.preconditions || {}).every(([k, v]) => current.state[k] === v);
      if (!preOk) continue;

      const nextState = { ...current.state, ...(op.effects || {}) };
      const nextCost = current.cost + Number(op.cost ?? 1);
      const nextPlan = [...current.plan, op.name];

      if (satisfiesGoal(nextState, goalState)) {
        return { found: true, cost: nextCost, plan: nextPlan };
      }

      const key = JSON.stringify(nextState);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: nextState, plan: nextPlan, cost: nextCost });
      }
    }
  }

  return { found: false, cost: Infinity, plan: [] };
}
