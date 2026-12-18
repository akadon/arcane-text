// Transactional Turn Engine (theplan.md §2A, §2B, §2C, §2D, §5)
// Holds EVERY cost, movement, roll, enemy response, slot spend, item use, and RNG advance
// inside an isolated draft until the turn finishes and validates—then commits atomically.
// Cancelling/stopping discards the draft with ZERO committed side effects.

import { reducer } from '../context/reducer';
import { createSeededRng } from '../services/prng';
import { rollD20, rollExpression, rollSavingThrow, rollSkillCheck, describeCheck } from '../services/dice-engine';
import { effectiveCharacter, effectiveStats, saveBonus, skillBonus } from '../services/equipment';
import { curseForCheck, resolveKillCurses } from '../services/curses';
import { generateLoot, identifyItem, itemPromptLabel, lootLabel } from '../services/item-generator';
import { getPointcrawlRoutes, rollOverloadedHazardDie } from '../services/world-graph';
import { computePassivePerception, getRandomVoice } from '../services/systems';
import { parseStateBlock, stripNarrativeArtifacts, getWildSurge, getFumbleResult } from '../services/ai';
import { buildActionChoices, fallbackActionChoices } from '../services/action-choices';
import { interpretFreeTextIntent, resolveActionSpecById } from '../services/action-spec';
import { buildChronicleMemory, extractEntityContext, isNpcVisible } from '../services/chronicle-memory';
import { detectAcquiredGold, detectAcquiredItems, detectCharacterForm, detectLocationChange, detectNpcMentions, detectUsedItems } from '../services/narrative-parser';
import { detectFavorChange } from '../services/relationships';
import { scanProseSlop } from '../services/slop-guard';
import { executeCompanionGambit } from '../services/companions';
import { evaluateEnemyMorale, getBossVillainAction, getEnemyNextIntent, resolveEnemyTurn, resolveStrainFallout } from '../services/tactical-open';
import { findTransformationStage } from '../services/transformations';
import { applyAnatomyMutation, createAnatomyGraph } from '../services/anatomy-graph';
import { applyZoneChemistry, inferChemistryTagFromCommand, tickZoneChemistry } from '../services/zone-chemistry';
import { advanceThreatStage, resolveWorldClockClimax, rollDirectorEvent } from './director';
import { buildDawnEvents } from './dawn';

const SPELL_VERBS = ['cast', 'spell', 'fireball', 'bolt', 'hex', 'curse', 'bless', 'heal', 'summon', 'enchant', 'teleport', 'arcane', 'divine', 'channel', 'invoke', 'conjure'];
const EMBRACE_RE = /\b(embrace|lean into|play with|accept|welcome|surrender to|invite|let the transformation|drink|submit)\b/i;

function applyEvent(state, events, type, payload) {
  events.push({ type, payload });
  return reducer(state, { type, payload });
}

/**
 * Visibility-safe structured campaign recap refreshed after every commit (theplan.md §2D).
 * Records active objectives, vows, clues, NPC refusals, and identified gear without leaking hidden secrets.
 */
export function buildStructuredRecap(state = {}) {
  const parts = [];
  const loc = state.currentLocation || 'Aurelia Crossing';
  parts.push(`Day ${state.day || 1} (${state.timeOfDay || 'morning'}) at ${loc}.`);

  const activeLeads = (state.quests?.active || []).slice(0, 3).map(q => {
    const open = (q.objectives || []).find(o => !o.done)?.text;
    return open ? `${q.title} (${open})` : q.title;
  });
  if (activeLeads.length > 0) parts.push(`Open leads: ${activeLeads.join('; ')}.`);

  const vows = (state.vows || []).filter(v => !v.completed).slice(0, 2).map(v => `${v.title} ${v.progress}/${v.max || 10}`);
  if (vows.length > 0) parts.push(`Promises: ${vows.join('; ')}.`);

  const refusals = Object.values(state.npcRefusals || {}).slice(-3).map(r => `${r.npc} refused ${r.topic}${r.requiredLeverage ? ` (needs ${r.requiredLeverage})` : ''}`);
  if (refusals.length > 0) parts.push(`Refusals: ${refusals.join('; ')}.`);

  const knownNpcs = Object.entries(state.npcMemory || {})
    .filter(([name]) => isNpcVisible(state, name))
    .slice(-4)
    .map(([name, mem]) => `${name}${mem.relationship ? ` (${mem.relationship > 0 ? '+' : ''}${mem.relationship})` : ''}`);
  if (knownNpcs.length > 0) parts.push(`Contacts: ${knownNpcs.join(', ')}.`);

  const owned = [
    ...Object.values(state.equipment || {}),
    ...(state.inventory || []),
  ].filter(Boolean).slice(0, 6).map(i => itemPromptLabel(i));
  if (owned.length > 0) parts.push(`Carried: ${owned.join(', ')}.`);

  const mem = buildChronicleMemory(state);
  if (mem) parts.push(mem.slice(0, 240));

  return parts.join(' ').slice(0, 900);
}

/**
 * Unified Transformation & Identity Defense Policy (theplan.md §5).
 * Routes combat threat stages and defensive form challenges through one CON/WIS save check.
 * Resisted changes NEVER mutate form, bodyAnatomy, or portrait signature.
 */
export function evaluateTransformationDefense(state, {
  nextForm = '',
  description = '',
  tags = null,
  traitId = '',
  stage = 0,
  command = '',
  requireSave = false,
  random = Math.random,
} = {}) {
  const trimmedForm = String(nextForm || '').trim();
  const isRestore = !trimmedForm || /^(human|baseline|original)$/i.test(trimmedForm);
  const embraced = EMBRACE_RE.test(String(command || ''));

  if (!isRestore && requireSave && !embraced) {
    const dc = 11 + Math.min(5, Number(stage) || 0);
    const ability = /nanite|fox|feline|draconic|scale|hex/i.test(`${traitId} ${trimmedForm}`) ? 'con' : 'wis';
    const save = rollSavingThrow({
      character: effectiveCharacter(state),
      ability,
      dc,
      bonus: saveBonus(state),
      proficiencyBonus: state.proficiencyBonus,
      saveProficiencies: state.saveProficiencies,
      random,
    });
    if (save.success) {
      return { applied: false, resisted: true, save, ability, events: [] };
    }
    return { applied: true, resisted: false, save, ability, isRestore: false, nextForm: trimmedForm, description, tags };
  }

  return { applied: true, resisted: false, save: null, ability: null, isRestore, nextForm: isRestore ? '' : trimmedForm, description, tags };
}

function applyFormAndAnatomyEvents(state, events, { nextForm, description, tags, traitName, witnessed }) {
  let next = state;
  const stageMatch = nextForm ? findTransformationStage(nextForm) : null;
  const finalTags = !nextForm
    ? []
    : (tags || stageMatch?.tree?.tags || next.character?.formTags || []);

  next = applyEvent(next, events, 'UPDATE_CHARACTER_FORM', {
    form: nextForm,
    description: description || '',
    tags: finalTags,
  });

  // Sync top-level bodyAnatomy from the same authoritative transformation source (theplan.md §5)
  const baseAnatomy = next.bodyAnatomy || createAnatomyGraph(next.character);
  const nextAnatomy = !nextForm
    ? createAnatomyGraph({ ...next.character, form: '' })
    : applyAnatomyMutation(baseAnatomy, {
      id: `form_${nextForm.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      label: nextForm,
      tags: finalTags,
      coat: description || undefined,
    });
  next = applyEvent(next, events, 'SET_BODY_ANATOMY', nextAnatomy);

  if (nextForm) {
    // Private changes raise personal Corruption only; Church Notoriety rises ONLY when witnessed in populated towns.
    next = applyEvent(next, events, 'ADJUST_CORRUPTION', {
      delta: 1,
      churchNotorietyDelta: witnessed ? 1 : 0,
    });
    if (traitName) {
      next = applyEvent(next, events, 'ADD_SYSTEM', {
        text: witnessed
          ? `👁 Witnessed shift (${nextForm}): Corruption +1, Church Watch +1.`
          : `✦ Unwitnessed shift (${nextForm}): Corruption +1 (distant guards remain unaware).`,
      });
    }
  }
  return next;
}

function applyClockTickDraft(state, events, clockId, delta = 1) {
  const clock = (state.worldClocks || []).find(c => c.id === clockId);
  if (!clock) return { state, climax: false };
  const nextProgress = Math.min(clock.max, (clock.progress || 0) + delta);
  let next = state;
  if (nextProgress >= clock.max) {
    const climax = resolveWorldClockClimax(clock);
    next = applyEvent(next, events, 'REPLACE_WORLD_CLOCK', { id: clock.id, nextClock: climax.nextClock });
    if (climax.revealNode) next = applyEvent(next, events, 'REVEAL_ATLAS_NODE', { name: climax.revealNode });
    if (climax.storyShift) next = applyEvent(next, events, 'STORY_SHIFT', climax.storyShift);
    next = applyEvent(next, events, 'ADD_SYSTEM', { text: `⏳ Clock Climax (${clock.name}): ${climax.climaxText}` });
    return { state: next, climax: true };
  }
  next = applyEvent(next, events, 'ADVANCE_WORLD_CLOCK', { id: clockId, delta });
  return { state: next, climax: false };
}

/**
 * Single-settlement combat victory handler (theplan.md §2C).
 * Pays combat XP, Guild Points, and loot EXACTLY ONCE per combat transaction ID.
 */
export function settleCombatVictoryDraft(state, events, { random = null } = {}) {
  const combat = state.combat;
  if (!combat?.active) return state;
  const txId = `combat_victory_${combat.id || combat.environment || 'enc'}_${(combat.enemies || []).map(e => e.id || e.name).join('_')}`;
  if (state.claimedRewards?.[txId]) {
    return applyEvent(state, events, 'END_COMBAT');
  }
  let next = state;
  const rand = random || createSeededRng((next.rngSeed || 1337) + (next.turn || 0) * 109 + 3);
  const totalCr = (combat.enemies || []).reduce((sum, e) => sum + (Number(e.cr) || 1), 0);
  const xpGain = Math.max(25, Math.round(totalCr * 35));
  const loot = generateLoot({ level: next.level || 1, random: rand });

  next = applyEvent(next, events, 'CLAIM_REWARD', {
    id: txId,
    source: `Victory: ${(combat.enemies || []).map(e => e.name).join(', ')}`,
    gold: loot.gold || 0,
    items: loot.items || [],
  });
  next = applyEvent(next, events, 'ADD_XP', xpGain);
  next = applyEvent(next, events, 'ADD_GUILD_POINTS', Math.max(2, Math.round(totalCr * 2)));
  if (loot.gold) next = applyEvent(next, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
  for (const item of (loot.items || [])) {
    next = applyEvent(next, events, 'ADD_ITEM', item);
  }
  next = applyEvent(next, events, 'RECORD_CAUSAL_EVENT', {
    subject: next.character?.name || 'Hero',
    verb: 'overcame',
    object: (combat.enemies || []).map(e => e.name).join(', ') || 'hostiles',
    location: next.currentLocation || 'Aurelia Crossing',
    turn: next.turn || 0,
  });
  next = applyEvent(next, events, 'ADD_SYSTEM', {
    text: `Encounter overcome! +${xpGain} XP${loot.gold ? `, +${loot.gold} gold` : ''}${loot.items?.length ? `, found ${loot.items.map(i => lootLabel(i)).join(', ')}` : ''}.`,
  });

  const killCurses = resolveKillCurses(next, {
    character: effectiveCharacter(next),
    proficiencyBonus: next.proficiencyBonus,
    saveProficiencies: next.saveProficiencies,
    bonus: saveBonus(next),
  });
  for (const res of killCurses) {
    if (res.reveal) next = applyEvent(next, events, 'REVEAL_CURSE', res.curse.id);
    if (res.save) {
      next = applyEvent(next, events, 'ADD_SYSTEM', {
        text: `${res.curse.name}: ${describeCheck(res.save)}${res.damage ? ` — ${res.damage} ${res.damageType} damage.` : ''}`,
      });
      if (res.damage > 0) {
        next = applyEvent(next, events, 'DAMAGE_CHARACTER', { amount: res.damage, source: 'curse' });
      }
    }
  }
  next = applyEvent(next, events, 'END_COMBAT');
  return next;
}

/**
 * Claim an eligible, unclaimed reward at the current location (theplan.md §2C).
 * Eliminates the unrestricted `loot` command gold/item minting exploit.
 */
export function claimEligibleReward(state = {}, { random = null } = {}) {
  const location = String(state.currentLocation || '').toLowerCase();
  const eligible = (state.availableRewards || []).find(r =>
    r?.id
    && !state.claimedRewards?.[r.id]
    && (!r.location || String(r.location).toLowerCase() === location),
  );
  if (!eligible) {
    return {
      ok: false,
      reason: `There is no unclaimed treasure ready to loot in ${state.currentLocation || 'this area'}. Finish an encounter, open a specific container, or complete a contract first.`,
    };
  }
  const events = [];
  let next = state;
  const rand = random || createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 137 + eligible.id.length);
  const loot = eligible.items || eligible.gold !== undefined
    ? { gold: Number(eligible.gold) || 0, items: Array.isArray(eligible.items) ? eligible.items : [] }
    : generateLoot({ level: state.level || 1, rarity: eligible.rarity, random: rand });

  next = applyEvent(next, events, 'CLAIM_REWARD', {
    id: eligible.id,
    source: eligible.source || eligible.label || 'cache',
    gold: loot.gold || 0,
    items: loot.items || [],
  });
  if (loot.gold > 0) next = applyEvent(next, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
  for (const item of (loot.items || [])) {
    next = applyEvent(next, events, 'ADD_ITEM', item);
  }
  const summary = `Claimed ${eligible.label || 'reward'}: ${loot.items?.length ? loot.items.map(i => lootLabel(i)).join(', ') : ''}${loot.items?.length && loot.gold ? ' + ' : ''}${loot.gold ? `${loot.gold} gold` : ''}`.trim();
  next = applyEvent(next, events, 'ADD_SYSTEM', { text: summary });
  return { ok: true, state: next, events, reward: eligible, loot, summary };
}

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
  let draftState = committedState;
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
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: hazard.text });
      if (hazard.kind === 'encounter' || hazard.kind === 'supply') hazardTriggered = true;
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
      preResolvedPlayerHit = { target: target.name, damage: dmg, remainingHp: newHp, defeated: newHp <= 0 };
      draftState = applyEvent(draftState, events, 'ADD_SYSTEM', {
        text: `⚔ Your strike hits ${target.name} for ${dmg} damage (${newHp}/${target.maxHp} HP).`,
      });
      if (enemies.every(e => e.defeated || e.hp <= 0)) {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
        draftState = settleCombatVictoryDraft(draftState, events, { random: turnRand });
      } else {
        draftState = applyEvent(draftState, events, 'UPDATE_COMBAT', { enemies });
      }
    }
  }

  // 5. Pre-Turn Fate Director (held inside draft until commit!)
  const directorRand = createSeededRng((draftState.rngSeed || 1337) + (draftState.turn || 0) * 131 + 17);
  const directorEvent = (options.skipDirector || draftState.guidedMode) ? null : rollDirectorEvent(draftState, cmd, directorRand);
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

  // 6. Pre-Narration Engine-Owned Enemy Response (theplan.md §2C)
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
          draftState = applyEvent(draftState, events, 'ADD_SYSTEM', { text: '💀 You fall to 0 HP — make death saving throws!' });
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

function detectSceneType(text, cmd) {
  const combined = `${cmd} ${text}`.toLowerCase();
  if (/\b(attack|strike|slash|stab|ambush|combat|clash|lunges)\b/.test(combined)) return 'combat';
  if (/\b(talk|speak|ask|tell|say|reply|convince|persuade|bargain)\b/.test(combined)) return 'dialogue';
  if (/\b(rest|sleep|camp|meditate|craft|heal|recover)\b/.test(combined)) return 'downtime';
  return 'exploration';
}

/**
 * Phase 2: Validate the GM reply against the draft and produce ONE final committed state.
 * Enforces all §2A–§2D and §5 invariants atomically.
 */
export function commitTurnDraft({ draft, rawReply, options = {} } = {}) {
  const events = [...(draft.preEvents || [])];
  let nextState = draft.draftState;
  const { prose, updates, truncated } = parseStateBlock(rawReply);

  if (truncated) {
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: 'The reply ran long; the chronicle continues smoothly.' });
  }

  const stripped = prose || stripNarrativeArtifacts(rawReply) || 'The moment holds in quiet suspense.';
  const pp = computePassivePerception(effectiveStats(nextState)) + skillBonus(nextState, 'perception');
  const percMatch = stripped.match(/\[PERCEPTION\]\s*(.+)/i);
  const passiveAside = percMatch ? { skill: `Passive Perception (${pp})`, text: percMatch[1] } : null;
  if (percMatch) nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `(Passive Perception ${pp}): ${percMatch[1]}` });

  const sceneBlocksUpdate = updates.find(u => u.type === 'SCENE_BLOCKS');
  const cleanProse = stripped.replace(/\[PERCEPTION\]\s*.+/gi, '').trim() || stripped;

  // Snapshot scene metadata on the narration entry so historical paged views never drift
  const locUpdate = updates.find(u => u.type === 'LOCATION')?.value || nextState.currentLocation || 'Aurelia Crossing';
  const weatherUpdate = updates.find(u => u.type === 'WEATHER')?.value || nextState.weather || 'clear';
  const timeUpdate = updates.find(u => u.type === 'TIME')?.value || nextState.timeOfDay || 'morning';
  const imageTagsUpdate = updates.find(u => u.type === 'IMAGE_TAGS');
  const imageMetaUpdate = updates.find(u => u.type === 'IMAGE_META');
  nextState = applyEvent(nextState, events, 'ADD_NARRATION', {
    text: cleanProse,
    passiveAside,
    sceneBlocks: sceneBlocksUpdate?.value || null,
    imageTags: imageTagsUpdate?.value || '',
    imageMode: imageMetaUpdate?.mode || '',
    imageNegTags: imageMetaUpdate?.negTags || '',
    sceneMeta: {
      location: locUpdate,
      day: nextState.day || 1,
      timeOfDay: timeUpdate,
      weather: weatherUpdate,
      turn: nextState.turn || 0,
    },
  });

  const slopReport = scanProseSlop(cleanProse);
  nextState = applyEvent(nextState, events, 'UPDATE_SLOP_STATS', {
    turnsScanned: (nextState.slopStats?.turnsScanned || 0) + 1,
    totalHits: (nextState.slopStats?.totalHits || 0) + slopReport.hitCount,
    lastIssues: slopReport.issues,
  });

  let choicesApplied = false;
  let threatShift = null;
  let clockClimax = Boolean(draft.clockClimax);
  let locationChanged = Boolean(draft.locationChanged);
  let formChanged = false;
  let dawnRan = false;
  let hazardDamageApplied = false;
  const declaredItems = [];
  let unlockedAchievements = [];

  const isPopulatedTown = () => ['town', 'scifi'].includes(nextState.locationEnvironment || '');

  const runDawnOnce = () => {
    if (dawnRan) return;
    dawnRan = true;
    const { events: dawnEvents } = buildDawnEvents(nextState, { includeWorldTick: true });
    for (const ev of dawnEvents) {
      nextState = applyEvent(nextState, events, ev.type, ev.payload);
    }
  };

  const applyThreatShift = (allowSave = true) => {
    const combat = nextState.combat;
    if (!combat?.active || !combat.threatTrait) return null;
    const nextStageInfo = advanceThreatStage(combat);
    if (!nextStageInfo) return null;
    const saveRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 149 + (combat.threatStage || 0) * 13);
    const def = evaluateTransformationDefense(nextState, {
      nextForm: nextStageInfo.form || '',
      description: nextStageInfo.appearance || '',
      traitName: combat.threatTrait.name,
      traitId: combat.threatTrait.id,
      stage: combat.threatStage || 0,
      command: draft.command,
      requireSave: allowSave,
      random: saveRand,
    });
    if (def.save) {
      nextState = applyEvent(nextState, events, 'ADD_DICE_ROLL', {
        ...def.save,
        label: `${combat.threatTrait.name} save`,
        at: new Date().toISOString(),
        detail: describeCheck(def.save),
      });
    }
    if (def.resisted) {
      nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
        text: `🛡 Resisted ${combat.threatTrait.name}! (${describeCheck(def.save)})`,
      });
      return null;
    }
    if (def.save) {
      nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
        text: `⚠ Failed ${def.ability.toUpperCase()} save vs ${combat.threatTrait.name} (${describeCheck(def.save)})!`,
      });
    }
    nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', { threatStage: nextStageInfo.nextStage });
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
      text: `${combat.threatTrait.name} (${nextStageInfo.nextStage}/${nextStageInfo.maxStage}): ${nextStageInfo.cue}`,
    });
    let tags = null;
    if (nextStageInfo.form) {
      const stageMatch = findTransformationStage(nextStageInfo.form);
      tags = stageMatch?.tree?.tags || null;
      nextState = applyFormAndAnatomyEvents(nextState, events, {
        nextForm: nextStageInfo.form,
        description: nextStageInfo.appearance || '',
        tags,
        traitName: combat.threatTrait.name,
        witnessed: isPopulatedTown(),
      });
      formChanged = true;
    }
    return { nextStage: nextStageInfo.nextStage, form: nextStageInfo.form || '', tags };
  };

  if (!draft.skipStateUpdates) {
    for (const u of updates) {
      switch (u.type) {
        case 'CHOICES': {
          // If the player entered a chained plan ("pick lock, empty chest and flee"), offer follow-ups cleanly.
          const mergedChoices = Array.isArray(u.choices) ? [...u.choices] : [];
          if ((draft.actionSpec?.followUpIntents?.length || 0) > 0 && mergedChoices.length < 3) {
            for (const fu of draft.actionSpec.followUpIntents) {
              mergedChoices.push({ label: fu, command: fu });
            }
          }
          nextState = applyEvent(nextState, events, 'SET_ACTION_CHOICES', buildActionChoices(mergedChoices, nextState, cleanProse));
          choicesApplied = true;
          break;
        }
        case 'QUEST_UPDATE':
          nextState = applyEvent(nextState, events, 'ADD_QUEST', {
            title: u.title,
            status: u.status,
            objectives: u.detail ? [{ text: u.detail, done: u.status === 'completed' }] : [],
          });
          if (u.status === 'completed' && (nextState.quests?.completed?.length || 0) >= 5) unlockedAchievements.push('savior');
          break;
        case 'FLAG':
          nextState = applyEvent(nextState, events, 'SET_FLAG', { key: u.key, value: u.value });
          if (u.key === 'act_transition') nextState = applyEvent(nextState, events, 'SET_ACT', parseInt(u.value, 10) || 2);
          if (u.key === 'halden_refused' && u.value) {
            nextState = applyEvent(nextState, events, 'RECORD_NPC_REFUSAL', {
              npc: 'Guard Halden',
              topic: 'manifest',
              reason: 'Requires physical evidence linking you to Maren Voss or a Vanguard warrant.',
              requiredLeverage: 'cylinder proof, courier badge, or Social Duel',
            });
          }
          if (u.key === 'manifest_access_granted' && u.value) {
            nextState = applyEvent(nextState, events, 'CLEAR_NPC_REFUSAL', { npc: 'Guard Halden', topic: 'manifest' });
          }
          if (u.key === 'dock_clerk_paid' && u.value && !nextState.claimedRewards?.dock_clerk_vanguard_bounty) {
            nextState = applyEvent(nextState, events, 'CLAIM_REWARD', {
              id: 'dock_clerk_vanguard_bounty',
              source: 'The Missing Dock Clerk',
              gold: 35,
            });
          }
          break;
        case 'SCENE_TYPE':
          nextState = applyEvent(nextState, events, 'SET_SCENE_TYPE', u.value);
          break;
        case 'ACT':
          nextState = applyEvent(nextState, events, 'SET_ACT', u.value);
          break;
        case 'LOCATION': {
          const locSummary = extractEntityContext(cleanProse, u.value, 'Charted during your journey.');
          if (u.value && u.value !== nextState.currentLocation) locationChanged = true;
          nextState = applyEvent(nextState, events, 'SET_LOCATION', { name: u.value, summary: locSummary });
          nextState = applyEvent(nextState, events, 'RECORD_CAUSAL_EVENT', {
            subject: nextState.character?.name || 'Hero',
            verb: 'arrived_at',
            object: u.value,
            location: u.value,
            turn: nextState.turn || 1,
          });
          if (!(nextState.codex?.locations || []).some(l => l.name?.toLowerCase() === String(u.value).toLowerCase())) {
            nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'locations', entry: { name: u.value, description: locSummary } });
          }
          break;
        }
        case 'RUMOR':
          nextState = applyEvent(nextState, events, 'REVEAL_ATLAS_NODE', { name: u.name, summary: u.summary, environment: u.environment });
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `Atlas rumor charted: ${u.name}${u.summary ? ` — ${u.summary}` : ''}` });
          break;
        case 'CLOCK_TICK': {
          const ticked = applyClockTickDraft(nextState, events, u.id, u.delta || 1);
          nextState = ticked.state;
          if (ticked.climax) clockClimax = true;
          break;
        }
        case 'ENEMY_DAMAGE': {
          // Do not double-apply if the player's strike was already settled deterministically pre-narration
          if (draft.preResolvedPlayerHit) break;
          const combat = nextState.combat;
          if (combat?.active) {
            const target = (combat.enemies || []).find(e => !e.defeated && e.hp > 0);
            if (target) {
              const newHp = Math.max(0, target.hp - u.amount);
              const defeatedNow = newHp <= 0 ? 1 : 0;
              let enemies = combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
              if (!enemies.every(e => e.defeated || e.hp <= 0)) {
                const moraleRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 157 + u.amount);
                const moraleRes = evaluateEnemyMorale(enemies, defeatedNow, moraleRand);
                enemies = moraleRes.enemies;
                moraleRes.messages.forEach(msg => {
                  nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚑ Morale: ${msg}` });
                });
              }
              if (enemies.every(e => e.defeated || e.hp <= 0)) {
                nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', { enemies });
                nextState = settleCombatVictoryDraft(nextState, events);
                unlockedAchievements.push('first_blood');
              } else {
                const nextRound = (combat.round || 1) + 1;
                const nextTarget = enemies.find(e => !e.defeated && e.hp > 0) || target;
                nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', {
                  enemies,
                  round: nextRound,
                  escalation: Math.min(6, (combat.escalation ?? 0) + 1),
                  nextIntent: getEnemyNextIntent(nextTarget, nextRound, combat.threatTrait),
                });
              }
            }
          }
          break;
        }
        case 'PLAYER_DAMAGE': {
          // §2C: Accept hazard damage ONLY from a verified cause (triggered hazard, active trap, or failed risky/desperate check)
          // and NEVER stack it on top of enemy attack damage in the same turn.
          const failedRisky = draft.check?.success === false && ['risky', 'desperate'].includes(draft.actionSpec?.position || 'risky');
          const hasTrap = (nextState.activeTraps || []).length > 0;
          const authorized = !draft.tookEnemyDamage && !hazardDamageApplied && (draft.hazardTriggered || failedRisky || hasTrap);
          if (!authorized) break;
          hazardDamageApplied = true;
          const dmg = Math.max(1, Math.min(30, Math.round(Number(u.amount) || 0)));
          nextState = applyEvent(nextState, events, 'DAMAGE_CHARACTER', { amount: dmg, source: 'hazard' });
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
            text: `💥 Took ${dmg} hazard damage (${nextState.character?.hp || 0}/${nextState.character?.maxHp || 10} HP).`,
          });
          break;
        }
        case 'NEAR_DEATH': {
          // §2C: Treat near-death tags as narrative pressure unless an engine event authorized damage.
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
            text: `⚠ Narrow brush: ${u.consequence || 'danger flashes inches away!'}`,
          });
          break;
        }
        case 'XP':
          // §2C: Combat victory settles XP exclusively once. Ignore model-emitted XP fields.
          break;
        case 'CORRUPTION':
          nextState = applyEvent(nextState, events, 'ADJUST_CORRUPTION', {
            delta: u.delta || 0,
            churchNotorietyDelta: isPopulatedTown() ? (u.churchNotorietyDelta || 0) : 0,
          });
          break;
        case 'STRAIN': {
          const track = u.track || 'body';
          const delta = Number(u.delta) || 1;
          nextState = applyEvent(nextState, events, 'ADJUST_STRAIN', { track, delta });
          const nextStrain = nextState.strain?.[track] || 0;
          const strainRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 89 + nextStrain);
          const fo = resolveStrainFallout(track, nextStrain, strainRand);
          if (fo) {
            nextState = applyEvent(nextState, events, 'ADD_FALLOUT', fo);
            nextState = applyEvent(nextState, events, 'ADJUST_STRAIN', { track, delta: -(fo.strainCleared || 3) });
            nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `Strain Fallout (${fo.tier}): ${fo.name} — ${fo.note}` });
          }
          break;
        }
        case 'SPARK_DELTA':
          nextState = applyEvent(nextState, events, 'ADJUST_SPARK', Number(u.delta) || 1);
          break;
        case 'DREAD_DELTA':
          nextState = applyEvent(nextState, events, 'ADJUST_DREAD', Number(u.delta) || 1);
          break;
        case 'THREAT_STAGE':
          if (nextState.combat?.active) threatShift = applyThreatShift(true);
          break;
        case 'COMBAT_END':
          if (nextState.combat?.active) nextState = applyEvent(nextState, events, 'END_COMBAT');
          break;
        case 'CHARACTER_FORM': {
          const previousForm = nextState.character?.form || '';
          const previousDesc = nextState.character?.formDescription || '';
          const nextForm = u.form !== undefined ? u.form : previousForm;
          const nextDesc = u.description || '';
          const changed = nextForm !== previousForm;
          if (changed || (nextDesc && nextDesc !== previousDesc)) {
            const requireSave = Boolean(options.requireDirectFormSave || nextState.combat?.active);
            const saveRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 167);
            const def = evaluateTransformationDefense(nextState, {
              nextForm,
              description: changed ? nextDesc : (nextDesc || previousDesc),
              traitName: 'Transformation',
              stage: 1,
              command: draft.command,
              requireSave,
              random: saveRand,
            });
            if (def.resisted) {
              nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
                text: `🛡 Resisted form shift! (${describeCheck(def.save)})`,
              });
            } else {
              nextState = applyFormAndAnatomyEvents(nextState, events, {
                nextForm: def.nextForm,
                description: def.description,
                witnessed: isPopulatedTown(),
              });
              if (changed) formChanged = true;
            }
          }
          break;
        }
        case 'NPC':
          nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: u.description } });
          break;
        case 'ITEM':
          declaredItems.push(u.description);
          break;
        case 'REPUTATION':
          nextState = applyEvent(nextState, events, 'SET_REPUTATION', { faction: u.faction, delta: u.delta });
          break;
        case 'FACTION':
          nextState = applyEvent(nextState, events, 'SET_FACTION_STANDING', { name: u.name, standing: u.delta || 0 });
          break;
        case 'COMPANION':
          nextState = applyEvent(nextState, events, 'ADD_COMPANION', { name: u.name, bond: u.bond || 0, description: '' });
          nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: `Companion (bond ${u.bond || 0})` } });
          break;
        case 'TIME': {
          const prevTime = nextState.timeOfDay;
          if (prevTime === 'night' && u.value === 'morning' && !updates.some(other => other.type === 'DAY_BREAK')) {
            runDawnOnce();
          } else {
            nextState = applyEvent(nextState, events, 'SET_TIME', u.value);
          }
          break;
        }
        case 'WEATHER':
          nextState = applyEvent(nextState, events, 'SET_WEATHER', u.value);
          break;
        case 'DAY_BREAK':
          runDawnOnce();
          break;
        case 'CONDITION':
          if (u.remove) nextState = applyEvent(nextState, events, 'REMOVE_CONDITION', u.name);
          else nextState = applyEvent(nextState, events, 'ADD_CONDITION', { name: u.name, source: u.source || 'world', duration: u.duration || 2 });
          break;
        case 'RESOURCE': {
          const txId = u.name === 'gold' && Number(u.delta) > 0 ? `res_gold_t${nextState.turn}_${u.delta}` : null;
          if (txId && nextState.claimedRewards?.[txId]) break;
          if (txId) {
            nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: txId, source: 'turn_gold', gold: u.delta });
          }
          nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: u.name, delta: u.delta });
          break;
        }
        case 'LOOT': {
          const lootTxId = `turn_loot_t${nextState.turn}_${u.item || u.rarity || 'cache'}`;
          if (nextState.claimedRewards?.[lootTxId]) break;
          const loot = generateLoot({
            level: nextState.level,
            rarity: u.rarity,
            random: createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 113 + (u.gold || 7)),
          });
          const gold = u.gold || loot.gold || 0;
          nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: lootTxId, source: 'scene_loot', gold, items: loot.items });
          for (const item of loot.items) nextState = applyEvent(nextState, events, 'ADD_ITEM', item);
          if (gold > 0) nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: gold });
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
            text: `Found: ${loot.items.map(i => lootLabel(i)).join(', ') || 'an unidentified item'}${gold ? ` + ${gold} gold` : ''}`,
          });
          break;
        }
        case 'NPC_MEMORY':
          nextState = applyEvent(nextState, events, 'NPC_MEMORY', { name: u.name, text: u.knowledge || '', knowledge: u.knowledge, location: nextState.currentLocation });
          if (u.relationship) nextState = applyEvent(nextState, events, 'UPDATE_NPC_RELATIONSHIP', { name: u.name, delta: u.relationship });
          break;
        case 'PLAYER_CHOICE':
          nextState = applyEvent(nextState, events, 'RECORD_CHOICE', { choice: u.choice, consequence: u.consequence });
          break;
        case 'TWIST':
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `Twist: ${u.description}` });
          break;
        case 'CRAFT':
          nextState = applyEvent(nextState, events, 'ADD_CRAFTING_MATERIAL', { name: u.component, description: u.component });
          break;
        case 'LORE_PIECE':
          nextState = applyEvent(nextState, events, 'REVEAL_LORE_PIECE', { id: u.id, text: u.text });
          break;
        case 'LORE_FRAGMENT':
          if (u.id) nextState = applyEvent(nextState, events, 'ADD_LORE_FRAGMENT', { id: u.id, theme: u.theme || 'general', text: u.text || '', pieces: u.pieces || 3 });
          break;
        case 'GOAL_UPDATE':
          if (u.id && u.status) nextState = applyEvent(nextState, events, 'UPDATE_GOAL_STATUS', { id: u.id, status: u.status, resolution: u.resolution || '' });
          break;
        case 'RULE':
          if (u.key && u.rule) nextState = applyEvent(nextState, events, 'SET_RULE', { key: u.key, rule: u.rule });
          break;
        case 'MORALE':
          if (u.name) nextState = applyEvent(nextState, events, 'SET_MORALE', { name: u.name, morale: u.morale ?? 10, disposition: u.disposition || 'neutral' });
          break;
        case 'READY_ACTION':
          if (u.action) nextState = applyEvent(nextState, events, 'SET_READY_ACTION', { action: u.action, trigger: u.trigger || '' });
          break;
        case 'ADD_FEAT':
          if (u.feat) nextState = applyEvent(nextState, events, 'ADD_FEAT', u.feat);
          break;
        case 'ADD_SKILL_PROFICIENCY':
          if (u.skill) nextState = applyEvent(nextState, events, 'ADD_SKILL_PROFICIENCY', u.skill);
          break;
        case 'SET_EXHAUSTION':
          if (Number.isFinite(Number(u.level))) nextState = applyEvent(nextState, events, 'SET_EXHAUSTION', Number(u.level));
          break;
        case 'MOOD':
          if (u.value) nextState = applyEvent(nextState, events, 'SET_MOOD', u.value);
          break;
        case 'GRUDGE':
          if (u.name) nextState = applyEvent(nextState, events, 'RECORD_GRUDGE', u);
          break;
        case 'VOW': {
          const existingVow = (nextState.vows || []).find(v =>
            (u.id && v.id === u.id)
            || (u.title && v.title?.toLowerCase() === u.title.toLowerCase()),
          );
          if (existingVow) {
            nextState = applyEvent(nextState, events, 'ADVANCE_VOW', { id: existingVow.id, boxes: u.boxes || 2 });
          } else if (u.title) {
            nextState = applyEvent(nextState, events, 'ADD_VOW', { id: u.id || `vow_${Date.now().toString(36)}`, title: u.title, progress: u.boxes || 0, max: 10 });
          }
          break;
        }
        case 'NPC_REFUSAL':
          if (u.npc) nextState = applyEvent(nextState, events, 'RECORD_NPC_REFUSAL', u);
          break;
        default:
          break;
      }
    }
  }

  if (!choicesApplied && cleanProse) {
    nextState = applyEvent(nextState, events, 'SET_ACTION_CHOICES', fallbackActionChoices(nextState, cleanProse, nextState.actionChoices || []));
  }

  // Pass-4 Zone Chemistry during active combat
  if (nextState.combat?.active) {
    let nextChem = tickZoneChemistry(nextState.zoneChemistry);
    const chemTag = inferChemistryTagFromCommand(draft.command);
    if (chemTag) {
      const chemRes = applyZoneChemistry(nextChem, 'near', chemTag);
      nextChem = chemRes.state;
      if (chemRes.reaction) {
        nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
          text: `⚗ Zone Chemistry (${chemRes.reaction.lane.toUpperCase()}): ${chemRes.reaction.summary}`,
        });
      }
    }
    nextState = applyEvent(nextState, events, 'SET_ZONE_CHEMISTRY', nextChem);
  }

  // Failed check during an active threat encounter triggers defended threat progression if GM omitted it
  const threatHandled = updates.some(u => u.type === 'THREAT_STAGE' || u.type === 'COMBAT_END');
  if (!threatHandled && nextState.combat?.active && nextState.combat?.threatTrait && draft.check?.success === false) {
    threatShift = applyThreatShift(true);
  }

  // Advance combat telemetry (Escalation Die, next telegraphed Intent, Boss Villain Actions, Companion Gambit)
  if (nextState.combat?.active && !updates.some(u => u.type === 'COMBAT_END' || u.type === 'ENEMY_DAMAGE')) {
    const nextRound = (nextState.combat.round || 1) + 1;
    const activeFoe = (nextState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
    const nextIntent = activeFoe ? getEnemyNextIntent(activeFoe, nextRound, nextState.combat.threatTrait) : null;
    nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', {
      round: nextRound,
      escalation: Math.min(6, (nextState.combat.escalation ?? 0) + 1),
      ...(nextIntent ? { nextIntent } : {}),
    });
    const bossLine = activeFoe ? getBossVillainAction(nextRound, activeFoe) : null;
    if (bossLine) nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚠ Boss Action: ${bossLine}` });
    if ((nextState.companions || []).length > 0 && nextState.combat?.active) {
      const compRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 179 + 5);
      const act = executeCompanionGambit(nextState.companions[0], nextState, compRand);
      if (act) {
        if (act.kind === 'heal' && act.heal > 0) {
          const newHp = Math.min(nextState.character?.maxHp || 10, (nextState.character?.hp || 0) + act.heal);
          nextState = applyEvent(nextState, events, 'UPDATE_CHARACTER', { hp: newHp });
        } else if (act.kind === 'relieve_strain' && act.track) {
          nextState = applyEvent(nextState, events, 'ADJUST_STRAIN', { track: act.track, delta: act.delta || -1 });
        } else if (act.kind === 'guard_strike') {
          nextState = applyEvent(nextState, events, 'ADD_BUFF', { id: `comp_guard_${nextState.turn}`, name: `${act.companion}'s Guard`, ac: act.acBonus || 2, rounds: 1 });
        }
        if (act.damage > 0 && act.targetId) {
          const enemies = (nextState.combat.enemies || []).map(e => {
            if (e.id !== act.targetId) return e;
            const nhp = Math.max(0, e.hp - act.damage);
            return { ...e, hp: nhp, defeated: nhp <= 0, ...(act.stripGuard ? { guarding: false } : {}) };
          });
          nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', { enemies });
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚔ Gambit: ${act.summary}` });
          if (enemies.every(e => e.defeated || e.hp <= 0)) {
            nextState = settleCombatVictoryDraft(nextState, events, { random: compRand });
            unlockedAchievements.push('first_blood');
          }
        } else {
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚔ Gambit: ${act.summary}` });
        }
      }
    }
  }

  // Scene type fallback
  const sceneSet = updates.find(u => u.type === 'SCENE_TYPE');
  if (!sceneSet) {
    const nextSceneType = nextState.combat?.active ? 'combat' : detectSceneType(cleanProse, draft.command);
    nextState = applyEvent(nextState, events, 'SET_SCENE_TYPE', nextSceneType);
  }

  // Narrative prose fallback scanning (items, NPCs, locations, deduplicated non-quoted gold, strict form detection)
  // Scripted scenes declare their rewards. A clue in the prose is not an inventory item.
  const scripted = Boolean(nextState.guidedMode);
  const acquired = scripted ? [] : detectAcquiredItems(cleanProse, nextState.inventory, declaredItems);
  for (const found of acquired) {
    nextState = applyEvent(nextState, events, 'ADD_ITEM', { ...found.item, identified: false });
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `Acquired: ${lootLabel({ ...found.item, identified: false })}` });
  }
  const used = scripted ? [] : detectUsedItems(cleanProse, nextState.inventory);
  for (const itemName of used) {
    const found = (nextState.inventory || []).find(i => i?.id && i.name?.toLowerCase() === itemName.toLowerCase());
    if (found) nextState = applyEvent(nextState, events, 'REMOVE_ITEM', found.id);
  }
  const npcMentions = detectNpcMentions(cleanProse, nextState.codex?.npcs || []);
  for (const mention of npcMentions) {
    const existing = (nextState.codex?.npcs || []).find(n => n.name.toLowerCase() === mention.name.toLowerCase());
    if (!existing) {
      const desc = mention.context || extractEntityContext(cleanProse, mention.name) || `Met near ${nextState.currentLocation}`;
      nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'npcs', entry: { name: mention.name, description: desc } });
    }
  }
  if (!scripted && !updates.some(u => u.type === 'LOCATION')) {
    const newLocation = detectLocationChange(cleanProse);
    if (newLocation && newLocation !== nextState.currentLocation && newLocation !== 'Unknown') {
      locationChanged = true;
      const locSummary = extractEntityContext(cleanProse, newLocation, 'Charted during your travels.');
      nextState = applyEvent(nextState, events, 'SET_LOCATION', { name: newLocation, summary: locSummary });
      const exists = (nextState.codex?.locations || []).find(l => l.name.toLowerCase() === newLocation.toLowerCase());
      if (!exists) {
        nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'locations', entry: { name: newLocation, description: locSummary } });
      }
    }
  }

  // Deduplicated prose gold fallback (only if JSON didn't already grant gold/loot, and guarded against repeated prose)
  const goldHandled = updates.some(u => (u.type === 'RESOURCE' && u.name === 'gold') || (u.type === 'LOOT' && Number(u.gold) > 0));
  if (!scripted && !goldHandled) {
    const proseGold = detectAcquiredGold(cleanProse);
    const proseGoldTx = `prose_gold_${cleanProse.slice(0, 64).toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${proseGold}`;
    if (proseGold > 0 && !nextState.claimedRewards?.[proseGoldTx]) {
      nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: proseGoldTx, source: 'prose_gold', gold: proseGold });
      nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: proseGold });
      nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `💰 Gained ${proseGold} gold.` });
    }
  }

  const formHandled = Boolean(updates.some(u => u.type === 'CHARACTER_FORM') || threatShift?.form);
  if (!scripted && !formHandled) {
    const detectedForm = detectCharacterForm(cleanProse, nextState.character?.form);
    if (detectedForm && detectedForm !== nextState.character?.form) {
      nextState = applyFormAndAnatomyEvents(nextState, events, {
        nextForm: detectedForm,
        description: '',
        witnessed: isPopulatedTown(),
      });
      formChanged = true;
    }
  }

  // NPC memory, voices & favor tracking for present NPCs
  for (const npc of (nextState.codex?.npcs || [])) {
    if (npc.name && cleanProse.toLowerCase().includes(npc.name.toLowerCase())) {
      if (!nextState.npcMemory?.[npc.name]) {
        nextState = applyEvent(nextState, events, 'NPC_MEMORY', {
          name: npc.name,
          text: `Met at ${nextState.currentLocation}`,
          knowledge: `met at ${nextState.currentLocation}`,
          location: nextState.currentLocation,
        });
      }
      if (!nextState.npcVoices?.[npc.name]) {
        const voice = getRandomVoice(npc.name);
        nextState = applyEvent(nextState, events, 'SET_NPC_VOICE', {
          name: npc.name,
          tone: voice.tone,
          vocabulary: voice.vocabulary,
          mannerisms: voice.mannerisms,
        });
      }
      const favorDelta = detectFavorChange(draft.command, npc.name);
      if (favorDelta !== 0) nextState = applyEvent(nextState, events, 'UPDATE_NPC_RELATIONSHIP', { name: npc.name, delta: favorDelta });
      if (favorDelta < 0) nextState = applyEvent(nextState, events, 'RECORD_GRUDGE', { name: npc.name, delta: favorDelta, scar: draft.command.slice(0, 48) });
    }
  }

  // Refresh structured recap after commit (§2D)
  const recap = buildStructuredRecap(nextState);
  if (recap) nextState = applyEvent(nextState, events, 'SET_SESSION_RECAP', recap);

  // Single undo snapshot + single patchTimeline entry spanning committedState -> nextState (§2A)
  if (!options.isOpening) {
    nextState = applyEvent(nextState, events, 'PUSH_UNDO_STATE', { state: draft.committedState });
    nextState = applyEvent(nextState, events, 'COMMIT_TURN_PATCH', {
      beforeState: draft.committedState,
      label: (draft.command || 'Turn').slice(0, 48),
    });
  }

  if (nextState.level >= 5) unlockedAchievements.push('champion');
  if (nextState.level >= 10) unlockedAchievements.push('legend');
  if ((nextState.resources?.gold || 0) >= 500) unlockedAchievements.push('wealthy');

  const rollDetails = draft.check
    ? {
      check: draft.check.label || draft.check.skill || 'Check',
      roll: draft.check.natural ?? draft.check.total,
      modifier: draft.check.modifier ?? 0,
      dc: draft.check.dc,
      result: draft.check.success === true ? 'success' : draft.check.success === false ? 'failure' : '',
    }
    : null;

  return {
    committedState: nextState,
    cleanProse,
    updates,
    events,
    rollDetails,
    locationChanged,
    formChanged,
    clockClimax,
    imageTags: imageTagsUpdate?.value || '',
    imageMode: imageMetaUpdate?.mode || '',
    imageChanged: imageMetaUpdate?.changed,
    imageNegTags: imageMetaUpdate?.negTags || '',
    unlockedAchievements: [...new Set(unlockedAchievements)],
  };
}

/**
 * Deterministic short local fallback reply for offline/timeout recovery using the EXACT same draft & dice (§2A).
 */
export function buildLocalFallbackReply(draft) {
  const loc = draft.draftState?.currentLocation || 'Aurelia Crossing';
  const parts = [];
  if (draft.check) {
    const outcome = draft.check.success ? 'succeeds cleanly' : 'meets sharp resistance';
    parts.push(`Your attempt to ${draft.command} ${outcome} (${draft.check.label} ${draft.check.total} vs DC ${draft.check.dc}).`);
  } else {
    parts.push(`You press forward in ${loc}: ${draft.command}.`);
  }
  if (draft.preResolvedPlayerHit) {
    parts.push(`Your blow lands on ${draft.preResolvedPlayerHit.target} for ${draft.preResolvedPlayerHit.damage} damage.`);
  }
  if (draft.resolvedEnemyTurn?.summary) {
    parts.push(`In response, ${draft.resolvedEnemyTurn.summary}.`);
  } else {
    parts.push(`The scene around ${loc} shifts, opening fresh leads ahead.`);
  }
  const choices = fallbackActionChoices(draft.draftState, parts.join(' ')).map(c => ({
    label: c.label,
    command: c.command,
    check: c.skill || c.check || 'investigation',
  }));
  return `${parts.join(' ')}\n\n\`\`\`json\n${JSON.stringify({ location: loc, choices })}\n\`\`\``;
}

export function buildSpellPreEvents(currentState, spellName, castLevel = null, { castSpell, canCastSpell } = {}) {
  const cast = canCastSpell(currentState, spellName);
  if (!cast.ok) return { ok: false, reason: cast.reason };
  const data = cast.data;
  let slotLevel = cast.slotLevel;
  if (castLevel && castLevel > (data.level || 0)) {
    const req = currentState.spellSlots?.[`level${castLevel}`];
    if (!req || req.used >= req.max) return { ok: false, reason: `No level ${castLevel} spell slots left.` };
    slotLevel = castLevel;
  }

  const preEvents = [];
  if (data.effect?.kind === 'identify') {
    const target = [...(currentState.inventory || []), ...Object.values(currentState.equipment || {})]
      .find(it => it && (it.identified === false || (it.curse && !it.curse.removed)));
    if (!target) return { ok: false, reason: 'Nothing here needs identifying.' };
    preEvents.push({ type: 'UPDATE_ITEM', payload: identifyItem(target) });
    if (slotLevel > 0) preEvents.push({ type: 'USE_SPELL_SLOT', payload: slotLevel });
    preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `Identify: ${target.name}.${target.curse ? ` Warning: ${target.warning || target.curse.warning}` : ''}` } });
    return {
      ok: true,
      preEvents,
      actionCommand: `cast Identify on ${target.name}`,
      actionDisplay: `Cast Identify on ${target.name}`,
      spellCast: { summary: `Identify revealed ${target.name}.` },
      skipStateUpdates: true,
    };
  }

  if (data.effect?.kind === 'remove_curse') {
    const curse = (currentState.curses || []).find(c => !c.removed);
    if (!curse) return { ok: false, reason: 'There is no curse to remove.' };
    preEvents.push({ type: 'REMOVE_CURSE', payload: curse.id });
    if (slotLevel > 0) preEvents.push({ type: 'USE_SPELL_SLOT', payload: slotLevel });
    preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `Remove Curse: ${curse.name} is broken.` } });
    return {
      ok: true,
      preEvents,
      actionCommand: 'cast Remove Curse',
      actionDisplay: 'Cast Remove Curse',
      spellCast: { summary: `Broke curse ${curse.name}.` },
      skipStateUpdates: true,
    };
  }

  const result = castSpell({
    spellName: data.name,
    state: currentState,
    character: effectiveCharacter(currentState),
    className: currentState.character.class,
    level: currentState.level,
    proficiencyBonus: currentState.proficiencyBonus,
    slotLevel,
  });
  if (!result.ok) return { ok: false, reason: result.reason };
  if (result.slotLevel > 0) preEvents.push({ type: 'USE_SPELL_SLOT', payload: result.slotLevel });
  if (result.healing) {
    const hp = Math.min(currentState.character.maxHp, currentState.character.hp + result.healing);
    preEvents.push({ type: 'UPDATE_CHARACTER', payload: { hp } });
  }
  if (result.damage && currentState.combat?.active) {
    const target = (currentState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
    if (target) {
      const newHp = Math.max(0, target.hp - result.damage);
      const enemies = currentState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
      preEvents.push({ type: 'UPDATE_COMBAT', payload: { enemies } });
    }
  }
  const summary = [`Cast ${data.name}${result.slotLevel ? ` (Lv${result.slotLevel})` : ''}.`, ...result.messages.filter(Boolean)].join(' ');
  preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `🎲 ${summary}` } });
  return {
    ok: true,
    preEvents,
    actionCommand: `cast ${data.name}`,
    actionDisplay: `Cast ${data.name}`,
    spellCast: { summary },
    skipStateUpdates: true,
  };
}
