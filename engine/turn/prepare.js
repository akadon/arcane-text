import { resolveActionSpecById, interpretFreeTextIntent } from '../world/action-spec';
import { isPlaceFragment, recoverPlace } from '../extraction/narrative-parser';
import { applyEvent, applyClockTickDraft } from './events.js';
import { getPointcrawlRoutes, rollOverloadedHazardDie } from '../world/world-graph';
import { createSeededRng } from '../rules/prng';
import { resolveStrainFallout, evaluateEnemyMorale, getEnemyNextIntent, resolveEnemyTurn } from '../rules/tactical-open';
import { SPELL_VERBS } from './transformation.js';
import { getWildSurge, getFumbleResult } from '../../ai/index';
import { rollFromActionSpec } from './rolls.js';
import { describeCheck, rollExpression } from '../rules/dice-engine';
import { effectiveStats } from '../rules/equipment';
import { resolveWeaponMasteryEffect } from '../rules/srd52';
import { settleCombatVictoryDraft } from './rewards.js';
import { isCalmAction, rollDirectorEvent } from '../core/director';

/**
 * Phase 1: Prepare an isolated turn draft against committedState.
 * Computes travel, spell/item pre-events, bargains, dice check, weapon hit,
 * Fate Director event, and pre-narration enemy turn purely on draftState.
 * committedState is NEVER mutated until commitTurnDraft succeeds.
 */
export function prepareTurnDraft({ committedState, command, options = {} } = {}) {
  const cmd = String(command || '').trim();
  if (!committedState || !cmd) return { ok: false, reason: 'Empty command.' };

  let actionSpec = null;
  if (options.actionId) {
    const lookup = resolveActionSpecById(committedState, options.actionId);
    if (!lookup.ok && !options.actionSpec) {
      return { ok: false, stale: true, reason: lookup.reason || 'That action is no longer current.' };
    }
    actionSpec = lookup.ok ? lookup.spec : options.actionSpec;
    if (actionSpec && actionSpec.turn !== undefined && Number(actionSpec.turn) !== (Number(committedState.turn) || 0)) {
      return { ok: false, stale: true, reason: 'The scene moved on since that suggestion was offered.' };
    }
    if (actionSpec && actionSpec.location && committedState.currentLocation && actionSpec.location !== committedState.currentLocation) {
      return { ok: false, stale: true, reason: 'You are no longer in the place where that action applied.' };
    }
  } else if (options.actionSpec) {
    actionSpec = options.actionSpec;
  } else if (committedState.guidedMode) {
    // Typing the exact text of an offered move uses the same roll as clicking.
    actionSpec = committedState.actionChoices?.find(choice =>
      choice.command?.toLowerCase() === cmd.toLowerCase() && choice.turn === committedState.turn
    ) || null;
  }

  const events = [];
  let draftState = isPlaceFragment(committedState.currentLocation)
    ? recoverPlace(committedState) : committedState;
  const storyCombat = committedState.combatStyle === 'story';
  if (storyCombat && draftState.combat) draftState = applyEvent(draftState, events, 'END_COMBAT');
  let locationChanged = Boolean(options.locationChanged);
  let clockClimax = Boolean(options.clockClimax);
  let hazardTriggered = false;
  const cmdLower = cmd.toLowerCase();

  // Apply caller-provided pre-events (spell slot spend, consumable use, random place move) into the draft ONLY!
  for (const pre of (options.preEvents || [])) {
    if (pre?.type) draftState = applyEvent(draftState, events, pre.type, pre.payload);
  }

  // 1. Direct Atlas Travel (held inside draft until turn finishes!)
  const travelMatch = !options.skipTravel && cmd.match(/^(?:travel|head|go|journey)\s+to\s+(.+)$/i);
  if (travelMatch) {
    const rawDest = travelMatch[1].trim();
    const isBackcountry = /\s+via the backcountry trail$/i.test(rawDest);
    const destNeedle = rawDest.replace(/\s+via the backcountry trail$/i, '').trim().toLowerCase();
    const graphNodes = Object.values(draftState.worldGraph?.nodes || {});
    const exactNode = graphNodes.find(n => n.name.toLowerCase() === destNeedle);
    const partialMatches = (!exactNode && destNeedle.length >= 5)
      ? graphNodes.filter(n => n.name.toLowerCase().includes(destNeedle))
      : [];
    const matchedNode = exactNode || (partialMatches.length === 1 ? partialMatches[0] : null);
    if (matchedNode && matchedNode.name !== draftState.currentLocation) {
      locationChanged = true;
      const routes = getPointcrawlRoutes(draftState.worldGraph, draftState.currentLocation, matchedNode.name);
      const chartered = routes[0];
      const trail = routes[1] || chartered;
      let effectiveCost = 0;
      let routeUsed = trail;
      if (!isBackcountry && chartered) {
        const hasCharter = (draftState.safehouse?.upgrades || []).includes('guild_charter');
        const rankMult = ['Iron', 'Silver', 'Gold', 'Mithril', 'Adamantite'].includes(draftState.guildRank) ? 0.5 : 1;
        const rawCost = hasCharter ? 0 : Math.ceil((chartered.goldCost || 0) * rankMult);
        if (rawCost > 0 && (draftState.resources?.gold || 0) >= rawCost) {
          effectiveCost = rawCost;
          routeUsed = chartered;
          draftState = applyEvent(draftState, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: -effectiveCost });
        } else if (rawCost === 0) {
          routeUsed = chartered;
        } else {
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
            text: `Chartered route costs ${rawCost} gp — taking the free backcountry trail instead.`,
          });
        }
      }
      draftState = applyEvent(draftState, events, 'SET_LOCATION', {
        name: matchedNode.name,
        environment: matchedNode.environment,
        summary: matchedNode.summary,
      });
      draftState = applyEvent(draftState, events, 'RECORD_CAUSAL_EVENT', {
        subject: draftState.character?.name || 'Hero',
        verb: 'traveled_to',
        object: matchedNode.name,
        location: matchedNode.name,
        turn: (draftState.turn || 0) + 1,
      });
      const travelRand = createSeededRng((draftState.rngSeed || 1337) + (draftState.turn || 0) * 53 + matchedNode.name.length);
      const hazard = routeUsed?.risk === 'low' && travelRand() > 0.3
        ? { kind: 'clear', text: `Safe road (${effectiveCost > 0 ? `${effectiveCost} gp charter` : 'chartered'}): ${routeUsed.note}` }
        : rollOverloadedHazardDie(travelRand);
      if (storyCombat && hazard.kind === 'encounter') {
        draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
          text: `Road sighting: ${hazard.text} (you can detour, watch, or pass by).`,
        });
      } else {
        draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: hazard.text });
        if (hazard.kind === 'encounter' || hazard.kind === 'supply') hazardTriggered = true;
      }
      if (hazard.kind === 'supply') {
        draftState = applyEvent(draftState, events, 'ADJUST_RESOURCE', { resource: 'rations', delta: -1 });
      } else if (hazard.kind === 'weather') {
        const shiftList = ['storm', 'fog', 'rain'];
        const nextWeather = shiftList[Math.floor(travelRand() * shiftList.length)];
        draftState = applyEvent(draftState, events, 'SET_WEATHER', nextWeather);
      } else if (hazard.kind === 'discovery') {
        draftState = applyEvent(draftState, events, 'REGISTER_REWARD', {
          id: `road_cache_${matchedNode.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_t${draftState.turn || 0}`,
          label: `Roadside Cache near ${matchedNode.name}`,
          location: matchedNode.name,
          rarity: 'common',
          source: 'hazard_discovery',
        });
      }
    }
  }

  // 2. Devil's Bargain (held inside draft!)
  const bargainArmedNow = Boolean(options.bargain);
  const sparkEmpowered = Boolean(draftState.flags?.spark_empowers_next);
  if (bargainArmedNow) {
    const nextMindStrain = Math.min(6, (draftState.strain?.mind || 0) + 1);
    draftState = applyEvent(draftState, events, 'ADJUST_STRAIN', { track: 'mind', delta: 1 });
    const bargainRand = createSeededRng((draftState.rngSeed || 1337) + (draftState.turn || 0) * 97 + nextMindStrain);
    const fo = resolveStrainFallout('mind', nextMindStrain, bargainRand);
    if (fo) {
      draftState = applyEvent(draftState, events, 'ADD_FALLOUT', fo);
      draftState = applyEvent(draftState, events, 'ADJUST_STRAIN', { track: 'mind', delta: -(fo.strainCleared || 3) });
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `Strain Fallout (${fo.tier}): ${fo.name} — ${fo.note}` });
    }
    if (draftState.worldClocks?.[0]?.id) {
      const ticked = applyClockTickDraft(draftState, events, draftState.worldClocks[0].id, 1);
      draftState = ticked.state;
      if (ticked.climax) clockClimax = true;
    }
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
      text: "Devil's Bargain sealed (+Roll Advantage, +1 Strain & World Clock tick).",
    });
  }

  // 3. Authoritative Check Resolution (Structured ActionSpec -> RetryWhiteCheck -> FreeTextIntent)
  const turnRand = createSeededRng((draftState.rngSeed || 1337) + (draftState.turn || 0) * 71 + cmd.length);
  if (!options.skipChecks) {
    if (SPELL_VERBS.some(v => cmdLower.includes(v)) && (Math.floor(turnRand() * 20) + 1) === 1) {
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `Wild magic surge! ${getWildSurge(turnRand)}` });
    }
    if (/\b(attack|strike|slash|stab|shoot|swing)\b/.test(cmdLower) && (Math.floor(turnRand() * 20) + 1) === 1) {
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `Fumble! ${getFumbleResult(Math.floor(turnRand() * 20) + 1)}` });
    }
  }
  draftState = applyEvent(draftState, events, 'CLEAR_STATUSES');

  let resolvedSpec = actionSpec;
  const retryCheck = options.retryWhiteCheck;
  const retryMatched = Boolean(retryCheck && (!retryCheck.location || retryCheck.location === (draftState.currentLocation || 'hub')));
  if (!options.skipChecks) {
    if (retryCheck?.skill) {
      resolvedSpec = {
        id: retryCheck.id || 'retry_white',
        label: retryCheck.label || retryCheck.skill,
        command: cmd,
        checkKind: 'skill',
        skill: retryCheck.skill,
        dc: Number(retryCheck.dc) || 15,
        modifier: null,
        advantage: 'normal',
        position: 'risky',
        effect: 'standard',
        followUpIntents: [],
      };
    } else if (!resolvedSpec) {
      resolvedSpec = interpretFreeTextIntent(cmd, draftState);
    }
  }

  let check = options.skipChecks
    ? null
    : rollFromActionSpec(resolvedSpec, draftState, {
      bargain: bargainArmedNow,
      sparkEmpowered,
      random: turnRand,
      fixedNatural: options.fixedNatural,
    });

  if (check) {
    if (check.checkCurse && !check.checkCurse.revealed) {
      draftState = applyEvent(draftState, events, 'REVEAL_CURSE', check.checkCurse.id);
    }
    const detail = check.detail || describeCheck(check);
    draftState = applyEvent(draftState, events, 'ADD_DICE_ROLL', {
      ...check,
      label: check.label || check.skill || 'Check',
      at: new Date().toISOString(),
      detail,
    });
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `🎲 ${detail}` });

    if (sparkEmpowered) {
      draftState = applyEvent(draftState, events, 'SET_FLAG', { key: 'spark_empowers_next', value: false });
    }
    if (check.natural === 20 || (check.success && (check.total - check.dc) >= 5)) {
      draftState = applyEvent(draftState, events, 'ADJUST_SPARK', 1);
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: '✦ Fate Spark +1 (heroic margin)!' });
    } else if (check.natural === 1 || (!check.success && (check.dc - check.total) >= 5)) {
      draftState = applyEvent(draftState, events, 'ADJUST_DREAD', 1);
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: '💀 Director Dread +1 (severe setback).' });
    }
    if (check.skill && check.skill !== 'attack') {
      const whiteId = (retryMatched && retryCheck?.id) ? retryCheck.id : `${draftState.currentLocation || 'hub'}::${check.skill}`;
      const existingWhite = draftState.whiteChecks?.[whiteId];
      if (!check.success) {
        draftState = applyEvent(draftState, events, 'SET_WHITE_CHECK', {
          id: whiteId,
          location: draftState.currentLocation || 'Aurelia Crossing',
          label: check.label || check.skill,
          skill: check.skill,
          dc: check.dc,
          status: 'failed',
          cleared: false,
        });
      } else if (existingWhite && !existingWhite.cleared) {
        draftState = applyEvent(draftState, events, 'SET_WHITE_CHECK', {
          ...existingWhite,
          status: 'cleared',
          cleared: true,
        });
      }
    }
    if (!check.success && draftState.combat?.active) {
      const nextBodyStrain = Math.min(6, (draftState.strain?.body || 0) + 1);
      draftState = applyEvent(draftState, events, 'ADJUST_STRAIN', { track: 'body', delta: 1 });
      const strainRand = createSeededRng((draftState.rngSeed || 1337) + (draftState.turn || 0) * 103 + nextBodyStrain);
      const fo = resolveStrainFallout('body', nextBodyStrain, strainRand);
      if (fo) {
        draftState = applyEvent(draftState, events, 'ADD_FALLOUT', fo);
        draftState = applyEvent(draftState, events, 'ADJUST_STRAIN', { track: 'body', delta: -(fo.strainCleared || 3) });
        draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `Strain Fallout (${fo.tier}): ${fo.name} — ${fo.note}` });
      }
    }
  }

  // 4. Pre-Narration Player Attack Resolution in Active Combat (so a slain foe CANNOT strike back!)
  let preResolvedPlayerHit = null;
  if (check?.skill === 'attack' && check.success && draftState.combat?.active) {
    const target = (draftState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
    if (target) {
      const weapon = draftState.equipment?.mainhand;
      const dmgDie = weapon?.damageDie || '1d8';
      const strMod = Math.floor(((effectiveStats(draftState).str || 10) - 10) / 2);
      const bonusDmg = Number(weapon?.stats?.damage || 0) + Math.max(0, strMod);
      const rolled = rollExpression(dmgDie, turnRand);
      const critExtra = check.criticalSuccess ? rollExpression(dmgDie, turnRand).total : 0;
      const dmg = Math.max(1, rolled.total + critExtra + bonusDmg);
      const newHp = Math.max(0, target.hp - dmg);
      const defeatedNow = newHp <= 0 ? 1 : 0;
      let enemies = draftState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
      if (!enemies.every(e => e.defeated || e.hp <= 0)) {
        const moraleRes = evaluateEnemyMorale(enemies, defeatedNow, turnRand);
        enemies = moraleRes.enemies;
        moraleRes.messages.forEach(msg => {
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `⚑ Morale: ${msg}` });
        });
      }
      const masteryRes = resolveWeaponMasteryEffect(weapon, {
        hit: true,
        abilityMod: strMod,
        profBonus: draftState.proficiencyBonus || 2,
        targetName: target.name,
      });
      const masteryNote = masteryRes?.note || '';
      preResolvedPlayerHit = { target: target.name, damage: dmg, remainingHp: newHp, defeated: newHp <= 0, ...(masteryNote ? { masteryNote } : {}) };
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ Your strike hits ${target.name} for ${dmg} damage (${newHp}/${target.maxHp} HP).${masteryNote ? ` ${masteryNote}` : ''}`,
      });
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
        draftState = settleCombatVictoryDraft(draftState, events, { random: turnRand });
      } else {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
      }
    }
  } else if (check?.skill === 'attack' && !check.success && draftState.combat?.active) {
    const target = (draftState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
    const weapon = draftState.equipment?.mainhand;
    const strMod = Math.floor(((effectiveStats(draftState).str || 10) - 10) / 2);
    const graze = target ? resolveWeaponMasteryEffect(weapon, { hit: false, abilityMod: strMod, targetName: target.name }) : null;
    if (graze?.grazeDamage > 0) {
      const newHp = Math.max(0, target.hp - graze.grazeDamage);
      const enemies = draftState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ ${graze.note} (${newHp}/${target.maxHp} HP).`,
      });
      draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        draftState = settleCombatVictoryDraft(draftState, events, { random: turnRand });
      }
    }
  }

  // 5. Pre-Turn Fate Director (held inside draft until commit!)
  const directorRand = createSeededRng((draftState.rngSeed || 1337) + (draftState.turn || 0) * 131 + 17);
  const currentDanger = draftState.worldGraph?.nodes?.[draftState.currentLocation]?.danger || 1;
  const skipForCalmStory = storyCombat && (
    isCalmAction(cmd)
    || draftState.sceneType === 'downtime'
    || (draftState.turn || 0) < 3
    || (!locationChanged && currentDanger <= 1)
  );
  const candidate = (options.skipDirector || draftState.guidedMode || draftState.character.hp <= 0 || skipForCalmStory)
    ? null : rollDirectorEvent(draftState, cmd, directorRand);
  const directorEvent = storyCombat && candidate?.spawnCombat ? null : candidate;
  const nextRngSeed = Math.max(1, Math.floor(directorRand() * 0x7fffffff));
  draftState = applyEvent(draftState, events, 'SET_RNG_SEED', nextRngSeed);
  if ((draftState.turn || 0) >= 2 && !draftState.unlockedSystems?.guild) {
    draftState = applyEvent(draftState, events, 'UNLOCK_SYSTEM', 'guild');
  }
  if (directorEvent?.dreadSpent > 0) {
    draftState = applyEvent(draftState, events, 'ADJUST_DREAD', -directorEvent.dreadSpent);
  }
  if (directorEvent?.revealNode) {
    draftState = applyEvent(draftState, events, 'REVEAL_ATLAS_NODE', { name: directorEvent.revealNode });
  }
  if (directorEvent?.clockId) {
    const ticked = applyClockTickDraft(draftState, events, directorEvent.clockId, 1);
    draftState = ticked.state;
    if (ticked.climax) clockClimax = true;
  }
  if (directorEvent?.spawnCombat && !draftState.combat?.active) {
    const seedFoe = directorEvent.spawnCombat.enemies?.[0];
    const nextIntent = seedFoe ? getEnemyNextIntent(seedFoe, 1, directorEvent.spawnCombat.threatTrait) : null;
    const seededCombat = {
      ...directorEvent.spawnCombat,
      id: directorEvent.spawnCombat.id || `cmb_${nextRngSeed.toString(36)}`,
      playerHp: draftState.character?.hp ?? 10,
      escalation: 0,
      ...(nextIntent ? { nextIntent } : {}),
    };
    draftState = applyEvent(draftState, events, 'SET_COMBAT', seededCombat);
    draftState = applyEvent(draftState, events, 'UNLOCK_SYSTEM', 'tactics');
  }

  // 6. Pre-Narration Engine-Owned Enemy Response
  // Resolved BEFORE calling the GM so the GM narrates who actually hit whom.
  // Skipped on ambush spawn turn, when all foes are already defeated, or on a PASSED escape check.
  const escapeAttempt = /\b(disengage|retreat|flee|escape|run away)\b/i.test(cmd);
  const escapedCleanly = escapeAttempt && check?.success === true;
  let resolvedEnemyTurn = null;
  let tookEnemyDamage = false;
  if (committedState.combat?.active && draftState.combat?.active && !escapedCleanly) {
    const liveFoes = (draftState.combat.enemies || []).filter(e => !e.defeated && e.hp > 0);
    if (liveFoes.length > 0) {
      const enemyRand = createSeededRng((committedState.rngSeed || 1337) + (committedState.turn || 0) * 131 + 17);
      const enemyTurn = resolveEnemyTurn(draftState, committedState.combat?.nextIntent, enemyRand);
      if (enemyTurn) {
        resolvedEnemyTurn = enemyTurn;
        if (enemyTurn.totalDamage > 0) {
          tookEnemyDamage = true;
          draftState = applyEvent(draftState, events, 'DAMAGE_CHARACTER', { amount: enemyTurn.totalDamage, source: 'enemy' });
        }
        if (enemyTurn.anyCrit) {
          draftState = applyEvent(draftState, events, 'ADJUST_STRAIN', { track: 'body', delta: 1 });
        }
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { lastEnemyAction: enemyTurn.summary });
        draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: `⚔ Enemy turn: ${enemyTurn.summary}.` });
        if (enemyTurn.totalDamage > 0 && (draftState.character?.hp || 0) <= 0) {
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: 'Your strength gives out. Sounds drift in and out of reach.' });
        }
      }
    }
  } else if (escapedCleanly && draftState.combat?.active) {
    draftState = applyEvent(draftState, events, 'END_COMBAT');
    draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: '🏃 You break away cleanly from combat!' });
  }

  // 7. Tick buffs & append player action inside the draft ONLY
  draftState = applyEvent(draftState, events, 'TICK_BUFFS');
  const rollTag = check ? `[d20: ${check.natural}]` : '';
  const actionDisplay = options.actionDisplay || (rollTag ? `${cmd} ${rollTag}` : cmd);
  draftState = applyEvent(draftState, events, 'ADD_ACTION', { text: actionDisplay });

  // Track recent choice history inside draft
  draftState = {
    ...draftState,
    recentChoiceHistory: [
      ...(draftState.recentChoiceHistory || []),
      { label: resolvedSpec?.label || cmd, command: cmd },
    ].slice(-12),
  };

  return {
    ok: true,
    draft: {
      draftId: `draft_${(committedState.turn || 0) + 1}_${Date.now().toString(36)}`,
      campaignId: committedState.campaignId || committedState.story?.id || 'default',
      turnNumber: committedState.turn || 0,
      rngSeed: committedState.rngSeed || 1337,
      command: cmd,
      restoreCommand: options.restoreCommand || cmd,
      fromChoice: Boolean(options.fromChoice),
      actionSpec: resolvedSpec,
      check,
      spellCast: options.spellCast || null,
      directorEvent,
      preResolvedPlayerHit,
      resolvedEnemyTurn,
      tookEnemyDamage,
      hazardTriggered,
      locationChanged,
      clockClimax,
      skipStateUpdates: Boolean(options.skipStateUpdates),
      committedState,
      draftState,
      preEvents: events,
    },
  };
}
