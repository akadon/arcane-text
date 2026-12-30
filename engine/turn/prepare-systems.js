/**
 * Live Runtime Bridge for Volume 2 Combat, Magic, Affordances, Special Encounters,
 * and Companion Banter inside prepare.js / prepare-combat.js.
 */

import { applyEvent } from './events.js';
import { evaluateRuleElements, applyBattleFormRules, detectDecisiveModifiers } from '../rules/rule-elements.js';
import { createThreeActionTurn, spendTurnActions, evaluateDegreeOfSuccess, resolveRecallKnowledge } from '../rules/pf2e-actions.js';
import { resolveMythrasDifferential, createPostureState, applyPostureDamage, recoverPosture } from '../rules/mythras-effects.js';
import { resolveCairnAutoHit, applyDeprivationFatigue } from '../rules/cairn-odd.js';
import { createReactorState, applyReactorHeat, triggerOvercharge, stabilizeReactor } from '../rules/helios-heat.js';
import { playStaminaPair, restStaminaDeck } from '../rules/stamina-cards.js';
import { resolveSpontaneousSpell, spendOmen, gatherGumshoeClue } from '../rules/spontaneous-magic.js';
import { planGoapActions } from '../world/tactical-ai.js';
import { promoteNemesis } from '../world/legends-nemesis.js';
import { executeAffordanceAction } from '../core/affordance-graph.js';
import { advanceIntensityFsm } from '../core/intensity-director.js';
import { maybeTriggerCompanionBanter } from '../world/living-systems.js';
import { stepChaseTurn, stepHeistExecution, stepSiegeWave, createLingeringInjury } from '../rules/encounters-special.js';

/**
 * Evaluate active declarative PF2e Rule Elements & BattleForm overrides on a turn check.
 */
export function applyRuleElementsToDraft(draftState, events, check) {
  const rules = [
    ...(draftState.buffs || []).flatMap(b => b?.ruleElements || []),
    ...(draftState.activeCartridges || []).flatMap(c => c?.ruleElements || []),
  ];
  if (rules.length === 0 || !check) return { draftState, bonus: 0 };
  const selector = check.skill === 'attack' ? 'attack-roll' : (check.skill || 'attack-roll');
  const res = evaluateRuleElements(rules, selector, { options: Object.keys(draftState.flags || {}).filter(k => draftState.flags[k]) });
  const decisive = detectDecisiveModifiers((check.total || 10) - res.totalModifier, check.dc || 15, res.applied);
  if (decisive.length > 0) {
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
      text: `✦ Decisive modifier: ${decisive.map(d => `${d.label} (${d.value >= 0 ? '+' : ''}${d.value})`).join(', ')} flipped the outcome!`,
    });
  }
  const battleForm = rules.find(r => r?.key === 'BattleForm');
  if (battleForm) {
    const morphed = applyBattleFormRules(draftState.character, battleForm);
    if (morphed.activeForm && morphed.activeForm !== draftState.character?.form) {
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `BattleForm active: ${morphed.activeForm}.` });
    }
  }
  return { draftState, bonus: res.totalModifier };
}

/**
 * Run combat-style-specific Volume 2 mechanics (PF2e Crunch / Mythras / Sekiro Posture,
 * Cairn Story auto-hit + Scars, Helios-9 Lancer Heat, GOAP enemy plans, and Nemesis promotion).
 */
export function applyVolume2CombatSystems({ draftState, events, check, target, cmd = '', dmg = 0 }) {
  if (!draftState.combat?.active || !target) return draftState;
  const style = draftState.combatStyle || 'tactical';
  const lower = String(cmd || '').toLowerCase();

  // 1. PF2e 3-Action Crunch + Mythras Differential Special Effects + Sekiro Posture
  if (style === 'crunch' && check) {
    const turnPool = spendTurnActions(createThreeActionTurn(), 1, { isAttack: check.skill === 'attack' });
    const deg = evaluateDegreeOfSuccess(check.natural || 10, (check.modifier || 0) + turnPool.map, target.ac || 12);
    const diff = resolveMythrasDifferential(deg.degree, 1, { preferredEffect: /disarm/i.test(lower) ? 'disarm' : 'impale' });
    if (diff.winner === 'attacker' && diff.chosenEffect) {
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ Crunch (${deg.label.replace('_', ' ')}): Mythras Special Effect unlocked → ${diff.chosenEffect}!`,
      });
    }
    const basePosture = target.postureState || createPostureState(60, target.maxHp || 30);
    const nextPosture = deg.degree >= 2
      ? applyPostureDamage(basePosture, Math.max(12, dmg * 2), { deflected: /parry|deflect/i.test(lower) })
      : recoverPosture(basePosture, 10);
    if (nextPosture.deathblowAvailable) {
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `💥 ${target.name}'s Posture shattered — Staggered Deathblow window open!`,
      });
    }
    if (/recall|identify|weakness|study/i.test(lower)) {
      const rk = resolveRecallKnowledge({ d20Roll: check.natural || 10, modifier: check.modifier || 0, dc: 14, truth: `${target.name} is weak to flanking and fire.` });
      if (rk.answer) draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `📖 Recall Knowledge: ${rk.answer}` });
    }
  }

  // 2. Cairn Story auto-hit Scars & Fatigue
  if (style === 'story' && dmg > 0) {
    const cairn = resolveCairnAutoHit({ hp: target.hp, str: 10, armor: 1 }, dmg, { scarRoll: (draftState.turn || 1) % 6 + 1 });
    if (cairn.scar) {
      const inj = createLingeringInjury({ name: cairn.scar.name, location: 'torso', daysToHeal: 3 });
      draftState = applyEvent(draftState, events, 'SET_LINGERING_INJURIES', [...(draftState.lingeringInjuries || []), inj]);
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `🩸 Cairn Scar: ${cairn.scar.name} — ${cairn.scar.effect}` });
    }
    if (draftState.exhaustion > 0) applyDeprivationFatigue(draftState.inventory || [], 12, 1);
  }

  // 3. Helios-9 Lancer Reactor Heat & Overcharge
  if (draftState.locationEnvironment === 'scifi') {
    const curReactor = draftState.reactor || createReactorState();
    const res = /overcharge/i.test(lower)
      ? triggerOvercharge(curReactor)
      : /stabilize|vent/i.test(lower)
        ? { state: stabilizeReactor(curReactor), overheated: false, dangerZone: false }
        : applyReactorHeat(curReactor, 1);
    draftState = applyEvent(draftState, events, 'SET_REACTOR', res.state);
    if (res.overheated) {
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `🔥 Reactor Overheat! Stress ${res.state.stress}/${res.state.maxStress}${res.meltdownPending ? ' — MELTDOWN IMMINENT!' : ''}` });
    }
  }

  // 4. GOAP tactical enemy plan + Nemesis promotion if foe escapes/survives
  const goap = planGoapActions(
    { alarmed: false, flanked: false },
    { alarmed: true },
    [{ name: 'sound_alarm', preconditions: { alarmed: false }, effects: { alarmed: true }, cost: 1 }]
  );
  if (goap.found && target.hp > 0 && target.hp <= Math.ceil((target.maxHp || 20) * 0.35)) {
    const promoted = promoteNemesis(
      { id: target.id || target.name, name: target.name, faction: 'Frontier', rank: 'grunt', grudgeTier: 'resentful' },
      { survivedEncounter: true, damageType: /fire|flame|burn/i.test(lower) ? 'fire' : 'steel' }
    );
    draftState = applyEvent(draftState, events, 'UPSERT_NEMESIS', promoted);
  }

  return draftState;
}

/**
 * Step non-combat live systems on every turn: Intensity FSM, Inform-7 affordances,
 * active Chase / Heist / Siege, GUMSHOE clue capture, Stamina/Spontaneous magic hooks,
 * and Companion Banter.
 */
export function applyVolume2TurnSystems({ draftState, events, cmd = '', check = null, isCalm = false }) {
  // Intensity Director FSM update
  const nextDir = advanceIntensityFsm(draftState.intensityDirector, {
    hp: draftState.character?.hp ?? 30,
    maxHp: draftState.character?.maxHp ?? 30,
    strain: draftState.strain?.body || 0,
    maxStrain: 6,
    activeThreats: (draftState.combat?.enemies || []).filter(e => !e.defeated && e.hp > 0).length,
    isCalmAction: isCalm,
  });
  draftState = applyEvent(draftState, events, 'SET_INTENSITY_DIRECTOR', nextDir);

  // Inform-7 Object Affordance check for explicit examine/take/open verbs
  if (draftState.sceneAffordances) {
    const m = String(cmd || '').match(/^(examine|take|open|unlock)\s+(.+)$/i);
    if (m) {
      const verb = m[1].toLowerCase();
      const needle = m[2].trim().toLowerCase();
      const objEntry = Object.entries(draftState.sceneAffordances.objects || {}).find(
        ([id, o]) => id.toLowerCase().includes(needle) || String(o.name || '').toLowerCase().includes(needle)
      );
      if (objEntry) {
        const aff = executeAffordanceAction(draftState.sceneAffordances, verb, objEntry[0]);
        if (aff.ok) {
          draftState = applyEvent(draftState, events, 'SET_SCENE_AFFORDANCES', aff.state);
          if (aff.unlockedTopics.length > 0) {
            const clue = gatherGumshoeClue({ hasAbility: true, coreClue: `Examined ${objEntry[1].name}: unlocked topic ${aff.unlockedTopics.join(', ')}` });
            if (clue.found) {
              const curClues = draftState.mysteryBoard?.clues || [];
              draftState = applyEvent(draftState, events, 'UPDATE_MYSTERY_BOARD', {
                clues: [...curClues, { id: `cl_${Date.now().toString(36)}`, text: clue.coreClue }],
              });
            }
          }
        }
      }
    }
  }

  // Active Chase / Heist / Siege progression
  if (draftState.activeChase?.active) {
    const nextChase = stepChaseTurn(draftState.activeChase, { roll: check?.total || 13, dc: 13 });
    draftState = applyEvent(draftState, events, 'SET_ACTIVE_CHASE', nextChase);
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
      text: nextChase.resolved ? `🏃 Chase ${nextChase.resolved.toUpperCase()}!` : `🏃 Chase Gap ${nextChase.gap}/${nextChase.goalGap} — Obstacle: ${nextChase.obstacle}`,
    });
  }
  if (draftState.activeHeist?.active && !isCalm) {
    const hRes = stepHeistExecution(draftState.activeHeist, /flashback/i.test(cmd) ? 'flashback' : 'infiltrate', { state: draftState, roll: check?.total || 13 });
    draftState = applyEvent(draftState, events, 'SET_ACTIVE_HEIST', hRes.heist);
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `🗝 Heist: ${hRes.note}` });
  }
  if (draftState.activeSiege?.active && !isCalm) {
    const sRes = stepSiegeWave(draftState.activeSiege, { heroSwing: check?.success ? 2 : 1, enemyPush: 1 });
    draftState = applyEvent(draftState, events, 'SET_ACTIVE_SIEGE', sRes);
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `🏰 Siege R${sRes.round}: Ally Morale ${sRes.allyMorale} vs Enemy ${sRes.enemyMorale}` });
  }

  // Companion banter on calm turns
  if (isCalm) {
    const banter = maybeTriggerCompanionBanter(draftState, (draftState.turn || 0) + 1);
    if (banter) draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `💬 ${banter.line}` });
  }

  return draftState;
}

export { playStaminaPair, restStaminaDeck, resolveSpontaneousSpell, spendOmen };
