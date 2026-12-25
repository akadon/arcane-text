import { effectiveStats, skillBonus, effectiveCharacter } from '../../services/equipment';
import { rollD20, rollSkillCheck } from '../../services/dice-engine';
import { curseForCheck } from '../../services/curses';

function rollFromActionSpec(spec, state, { bargain = false, sparkEmpowered = false, random = Math.random, fixedNatural = null } = {}) {
  if (!spec || spec.checkKind === 'free') return null;

  const rollFixed = (mod, dc, label, skill) => {
    if (Number.isFinite(fixedNatural)) {
      const nat = Math.max(1, Math.min(20, Math.round(fixedNatural)));
      const total = nat + mod;
      const success = nat === 20 || (nat !== 1 && total >= dc);
      return {
        kind: spec.checkKind,
        skill,
        label,
        natural: nat,
        modifier: mod,
        total,
        dc,
        success,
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
    const enemyAc = Number(spec.dc) || (state.combat?.enemies || []).find(e => !e.defeated)?.ac || 12;
    const fixed = rollFixed(totalMod, enemyAc, 'Attack', 'attack');
    if (fixed) return fixed;
    const atk = rollD20({ mode: bargain ? 'advantage' : 'normal', modifier: totalMod, random });
    const success = atk.critical || (!atk.fumble && atk.total >= enemyAc);
    return {
      kind: 'attack',
      label: 'Attack',
      skill: 'attack',
      natural: atk.natural,
      modifier: totalMod,
      total: atk.total,
      dc: enemyAc,
      success,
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
  return { ...rolled, checkCurse };
}

export { rollFromActionSpec };
