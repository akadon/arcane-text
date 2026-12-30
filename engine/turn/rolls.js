import { effectiveStats, skillBonus, effectiveCharacter } from '../rules/equipment';
import { rollD20, rollSkillCheck } from '../rules/dice-engine';
import { curseForCheck } from '../rules/curses';

export function classifyThreeBandOutcome(total, dc, { criticalSuccess = false, criticalFailure = false } = {}) {
  if (criticalSuccess) return 'clean_hit';
  if (criticalFailure) return 'complication';
  if (total >= dc) return 'clean_hit';
  if (total >= dc - 4) return 'costly_hit';
  return 'complication';
}

function rollFromActionSpec(spec, state, { bargain = false, sparkEmpowered = false, random = Math.random, fixedNatural = null } = {}) {
  if (!spec || spec.checkKind === 'free') return null;

  const rollFixed = (mod, dc, label, skill) => {
    if (Number.isFinite(fixedNatural)) {
      const nat = Math.max(1, Math.min(20, Math.round(fixedNatural)));
      const total = nat + mod;
      const success = nat === 20 || (nat !== 1 && total >= dc);
      const band = classifyThreeBandOutcome(total, dc, { criticalSuccess: nat === 20, criticalFailure: nat === 1 });
      return {
        kind: spec.checkKind,
        skill,
        label,
        natural: nat,
        modifier: mod,
        total,
        dc,
        success,
        band,
        criticalSuccess: nat === 20,
        criticalFailure: nat === 1,
        detail: `${label}: d20(${nat}) ${mod >= 0 ? '+' : ''}${mod} = ${total} vs DC ${dc} (${success ? 'Success' : 'Failure'})`,
      };
    }
    return null;
  };

  if (spec.checkKind === 'attack' || spec.skill === 'attack') {
    const effStats = effectiveStats(state);
    const strMod = Math.floor(((effStats.str || 10) - 10) / 2);
    const dexMod = Math.floor(((effStats.dex || 10) - 10) / 2);
    const atkStat = /rogue|ranger/i.test(state.character?.class || '') ? Math.max(strMod, dexMod) : strMod;
    const escBonus = state.combat?.active ? Math.min(6, state.combat.escalation || 0) : 0;
    const totalMod = (spec.modifier !== null && spec.modifier !== undefined ? Number(spec.modifier) : (atkStat + (state.proficiencyBonus || 2) + escBonus)) + (sparkEmpowered ? 2 : 0);
    const primaryEnemy = (state.combat?.enemies || []).find(e => !e.defeated);
    const enemyAc = Number(spec.dc) || primaryEnemy?.ac || 12;
    const vexAdvantage = Boolean(state.combat?.vexedTargetId && primaryEnemy && state.combat.vexedTargetId === primaryEnemy.id);
    const fixed = rollFixed(totalMod, enemyAc, 'Attack', 'attack');
    if (fixed) return fixed;
    const atk = rollD20({ mode: (bargain || vexAdvantage) ? 'advantage' : 'normal', modifier: totalMod, random });
    const success = atk.critical || (!atk.fumble && atk.total >= enemyAc);
    const band = classifyThreeBandOutcome(atk.total, enemyAc, { criticalSuccess: atk.critical, criticalFailure: atk.fumble });
    return {
      kind: 'attack',
      label: 'Attack',
      skill: 'attack',
      natural: atk.natural,
      modifier: totalMod,
      total: atk.total,
      dc: enemyAc,
      success,
      band,
      vexAdvantage,
      criticalSuccess: atk.critical,
      criticalFailure: atk.fumble,
      detail: `Attack: d20(${atk.natural}) ${totalMod >= 0 ? '+' : ''}${totalMod} = ${atk.total} vs AC ${enemyAc} (${success ? 'Hit' : 'Miss'})`,
    };
  }

  const skill = spec.skill;
  if (!skill) return null;
  const checkCurse = curseForCheck(state, skill);
  const mode = bargain
    ? (checkCurse ? 'normal' : 'advantage')
    : (checkCurse || spec.advantage === 'disadvantage' ? 'disadvantage' : (spec.advantage === 'advantage' ? 'advantage' : 'normal'));
  const dc = Number(spec.dc) || 14;
  const bonus = skillBonus(state, skill) + (sparkEmpowered ? 2 : 0);

  if (Number.isFinite(fixedNatural)) {
    const baseMod = (spec.modifier !== null && spec.modifier !== undefined)
      ? Number(spec.modifier) + (sparkEmpowered ? 2 : 0)
      : bonus;
    const label = skill.replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
    return rollFixed(baseMod, dc, label, skill);
  }

  const rolled = rollSkillCheck({
    character: effectiveCharacter(state),
    skill,
    dc,
    mode,
    bonus,
    proficiencyBonus: state.proficiencyBonus,
    skillProficiencies: state.skillProficiencies,
    skillExpertise: state.skillExpertise,
    random,
  });
  const band = classifyThreeBandOutcome(rolled.total, dc, { criticalSuccess: rolled.criticalSuccess, criticalFailure: rolled.criticalFailure });
  return { ...rolled, band, checkCurse };
}

export { rollFromActionSpec };
