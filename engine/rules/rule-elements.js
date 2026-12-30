/**
 * Foundry VTT PF2e Declarative Rule Elements Engine (Volume 2, Frontier 1.4).
 * Evaluates pure JSON rule elements (FlatModifier, AdjustModifier, RollOption,
 * BattleForm, Note) with a zero-eval JSONLogic-style predicate evaluator,
 * typed bonus non-stacking (status / circumstance / item), and pf2e-modifiers-matter
 * decisive-modifier detection.
 */

const STACKABLE_TYPES = new Set(['untyped']);

function resolveOperand(operand, context) {
  if (typeof operand === 'string' && operand.startsWith('$')) {
    const key = operand.slice(1);
    return context?.values?.[key];
  }
  if (typeof operand === 'string' && context?.values && Object.prototype.hasOwnProperty.call(context.values, operand)) {
    return context.values[operand];
  }
  return operand;
}

/**
 * Pure, zero-eval predicate evaluator supporting:
 *   - string roll option tags ("target:trait:unholy")
 *   - { not }, { and: [...] }, { or: [...] }
 *   - { eq: [a, b] }, { lt: [a, b] }, { lte: [a, b] }, { gt: [a, b] }, { gte: [a, b] }
 */
export function evaluateRulePredicate(predicate, context = {}) {
  if (!predicate || (Array.isArray(predicate) && predicate.length === 0)) return true;
  const options = new Set(context.options || []);

  if (Array.isArray(predicate)) {
    return predicate.every((item) => evaluateRulePredicate(item, context));
  }
  if (typeof predicate === 'string') {
    return options.has(predicate);
  }
  if (typeof predicate !== 'object') {
    return Boolean(predicate);
  }
  if ('not' in predicate) {
    return !evaluateRulePredicate(predicate.not, context);
  }
  if (Array.isArray(predicate.and)) {
    return predicate.and.every((item) => evaluateRulePredicate(item, context));
  }
  if (Array.isArray(predicate.or)) {
    return predicate.or.some((item) => evaluateRulePredicate(item, context));
  }
  if (Array.isArray(predicate.eq)) {
    return resolveOperand(predicate.eq[0], context) === resolveOperand(predicate.eq[1], context);
  }
  if (Array.isArray(predicate.lt)) {
    return Number(resolveOperand(predicate.lt[0], context)) < Number(resolveOperand(predicate.lt[1], context));
  }
  if (Array.isArray(predicate.lte)) {
    return Number(resolveOperand(predicate.lte[0], context)) <= Number(resolveOperand(predicate.lte[1], context));
  }
  if (Array.isArray(predicate.gt)) {
    return Number(resolveOperand(predicate.gt[0], context)) > Number(resolveOperand(predicate.gt[1], context));
  }
  if (Array.isArray(predicate.gte)) {
    return Number(resolveOperand(predicate.gte[0], context)) >= Number(resolveOperand(predicate.gte[1], context));
  }
  return false;
}

/**
 * Resolve all active RollOptions first, then compute typed FlatModifiers,
 * AdjustModifiers, and Notes for a selector (e.g. 'attack-roll', 'athletics').
 */
export function evaluateRuleElements(rules = [], selector = 'attack-roll', baseContext = {}) {
  const options = new Set(baseContext.options || []);
  const context = { ...baseContext, options };

  for (const rule of rules) {
    if (rule?.key === 'RollOption' && rule.option && evaluateRulePredicate(rule.predicate, context)) {
      options.add(rule.option);
    }
  }

  const adjustments = rules.filter(
    (r) => r?.key === 'AdjustModifier' && r.selector === selector && evaluateRulePredicate(r.predicate, context)
  );

  const candidates = [];
  const notes = [];

  for (const rule of rules) {
    if (!rule || !evaluateRulePredicate(rule.predicate, context)) continue;
    if (rule.key === 'Note' && (!rule.selector || rule.selector === selector)) {
      notes.push({ label: rule.label || 'Note', text: rule.text || '' });
      continue;
    }
    if (rule.key !== 'FlatModifier') continue;
    if (rule.selector !== selector && rule.selector !== 'all') continue;

    let value = Number(rule.value || 0);
    for (const adj of adjustments) {
      if (adj.slug && adj.slug !== rule.slug) continue;
      if (adj.mode === 'add') value += Number(adj.value || 0);
      if (adj.mode === 'override') value = Number(adj.value || 0);
    }

    candidates.push({
      slug: rule.slug || rule.label || 'mod',
      label: rule.label || rule.slug || 'Modifier',
      type: rule.type || 'untyped',
      value,
    });
  }

  const bestBonusByType = new Map();
  const worstPenaltyByType = new Map();
  const applied = [];

  for (const mod of candidates) {
    if (mod.value === 0) continue;
    if (STACKABLE_TYPES.has(mod.type)) {
      applied.push(mod);
      continue;
    }
    if (mod.value > 0) {
      const prev = bestBonusByType.get(mod.type);
      if (!prev || mod.value > prev.value) bestBonusByType.set(mod.type, mod);
    } else {
      const prev = worstPenaltyByType.get(mod.type);
      if (!prev || mod.value < prev.value) worstPenaltyByType.set(mod.type, mod);
    }
  }

  for (const mod of bestBonusByType.values()) applied.push(mod);
  for (const mod of worstPenaltyByType.values()) applied.push(mod);

  const totalModifier = applied.reduce((sum, item) => sum + item.value, 0);
  return {
    selector,
    totalModifier,
    applied,
    suppressed: candidates.filter((c) => !applied.includes(c)),
    notes,
    activeOptions: [...options],
  };
}

/**
 * Apply a declarative BattleForm rule element atomically onto a hero profile
 * (supports feral/transformed forms such as Cinder Kitsune).
 */
export function applyBattleFormRules(hero = {}, rule = {}) {
  if (!rule || rule.key !== 'BattleForm') return { ...hero };
  const overrides = rule.overrides || {};
  return {
    ...hero,
    activeForm: rule.formName || rule.label || 'BattleForm',
    size: overrides.size || hero.size || 'medium',
    speeds: { ...(hero.speeds || {}), ...(overrides.speeds || {}) },
    senses: Array.isArray(overrides.senses) ? [...overrides.senses] : [...(hero.senses || [])],
    unarmedStrikes: Array.isArray(overrides.strikes) ? [...overrides.strikes] : [...(hero.unarmedStrikes || [])],
    capabilities: {
      hasHands: overrides.hasHands ?? hero.capabilities?.hasHands ?? true,
      canSpeak: overrides.canSpeak ?? hero.capabilities?.canSpeak ?? true,
      canCast: overrides.canCast ?? hero.capabilities?.canCast ?? true,
    },
  };
}

function degreeOfSuccess(total, dc) {
  if (total >= dc + 10) return 3;
  if (total >= dc) return 2;
  if (total <= dc - 10) return 0;
  return 1;
}

/**
 * pf2e-modifiers-matter: detect which applied modifiers directly flipped
 * the roll's Degree of Success.
 */
export function detectDecisiveModifiers(rawTotalWithoutMods, dc, appliedModifiers = []) {
  const fullMod = appliedModifiers.reduce((sum, m) => sum + Number(m.value || 0), 0);
  const finalDegree = degreeOfSuccess(rawTotalWithoutMods + fullMod, dc);
  const decisive = [];

  for (const mod of appliedModifiers) {
    const withoutDegree = degreeOfSuccess(rawTotalWithoutMods + fullMod - Number(mod.value || 0), dc);
    if (withoutDegree !== finalDegree) {
      decisive.push({
        label: mod.label,
        type: mod.type,
        value: mod.value,
        flippedFrom: withoutDegree,
        flippedTo: finalDegree,
      });
    }
  }
  return decisive;
}
