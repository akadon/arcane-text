/**
 * Ars Magica Verb-Noun Spontaneous Magic (5 Techniques x 10 Forms, /2 fatiguing, /5 non-fatiguing),
 * WFRP Miscast & Corruption, Mork Borg Omens, and GUMSHOE + Brindlewood Bay Mystery Synthesis
 * (Volume 2, Frontier 3.3).
 */

export const ARS_TECHNIQUES = Object.freeze(['creo', 'intellego', 'muto', 'perdo', 'rego']);
export const ARS_FORMS = Object.freeze([
  'animal', 'aquam', 'auram', 'corpus', 'herbam', 'ignem', 'imaginem', 'mentem', 'terram', 'vim',
]);

/**
 * Resolve an Ars Magica spontaneous spell from Technique + Form + Stamina + Aura + Die.
 */
export function resolveSpontaneousSpell({
  technique = 'creo',
  form = 'ignem',
  techniqueScore = 5,
  formScore = 5,
  stamina = 2,
  aura = 1,
  dieRoll = 6,
  fatiguing = true,
  targetLevel = 5,
  botchDice = 0,
} = {}) {
  const validTech = ARS_TECHNIQUES.includes(technique);
  const validForm = ARS_FORMS.includes(form);
  if (!validTech || !validForm) {
    return { ok: false, reason: 'invalid_art', succeeded: false };
  }

  const divisor = fatiguing ? 2 : 5;
  const rawTotal = techniqueScore + formScore + stamina + aura + (fatiguing ? dieRoll : 0);
  const castingTotal = Math.floor(rawTotal / divisor);
  const succeeded = castingTotal >= targetLevel;
  const miscast = botchDice > 0 && dieRoll === 0;
  const corruptionGain = miscast ? Math.min(3, botchDice) : 0;

  return {
    ok: true,
    technique,
    form,
    castingTotal,
    targetLevel,
    succeeded,
    fatigueLost: fatiguing ? 1 : 0,
    miscast,
    corruptionGain,
  };
}

/**
 * Mork Borg Omens: spend 1 Omen for deterministic tactical intervention.
 */
export function spendOmen(omenPool, mode = 'max_damage') {
  if (Number(omenPool || 0) <= 0) return { ok: false, remaining: 0, effect: null };
  const effects = {
    max_damage: { label: 'Maximum Weapon Damage', autoMaxDamage: true },
    reroll: { label: 'Reroll Any Die', reroll: true },
    halve_damage: { label: 'Reduce Incoming Damage by d6', reduceDamage: 4 },
    lower_dr: { label: 'Lower Test DR by -4', drShift: -4 },
  };
  return {
    ok: true,
    remaining: omenPool - 1,
    effect: effects[mode] || effects.max_damage,
  };
}

/**
 * GUMSHOE Core Clue guarantee: active investigative ability automatically grants
 * the core clue without a gating roll; spending a point yields bonus leverage.
 */
export function gatherGumshoeClue({ hasAbility = true, spendPoint = false, coreClue = '', bonusDetail = '' } = {}) {
  if (!hasAbility) return { found: false, coreClue: null, bonusDetail: null };
  return {
    found: true,
    coreClue,
    bonusDetail: spendPoint ? bonusDetail : null,
  };
}

/**
 * Brindlewood Bay Theorize Roll: 2d6 + matchedClues - complexity.
 * The culprit is never pre-hardcoded; player theory becomes canon on >= 10 (or >= 7 with complication).
 */
export function rollBrindlewoodTheorize({ die1 = 4, die2 = 4, matchedClues = 4, mysteryComplexity = 4 } = {}) {
  const total = Number(die1) + Number(die2) + Number(matchedClues) - Number(mysteryComplexity);
  if (total >= 10) {
    return { total, band: 'clean_canon', theoryBecomesTruth: true, complication: false };
  }
  if (total >= 7) {
    return { total, band: 'costly_canon', theoryBecomesTruth: true, complication: true };
  }
  return { total, band: 'wrong_and_exposed', theoryBecomesTruth: false, complication: true };
}
