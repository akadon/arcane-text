import { buildDawnEvents } from '../dawn';
import { applyEvent, applyClockTickDraft } from './events.js';
import { advanceThreatStage } from '../director';
import { createSeededRng } from '../../services/prng';
import { evaluateTransformationDefense, applyFormAndAnatomyEvents } from './transformation.js';
import { describeCheck } from '../../services/dice-engine';
import { findTransformationStage } from '../../services/transformations';
import { buildActionChoices, fallbackActionChoices } from '../../services/action-choices';
import { extractEntityContext } from '../../services/chronicle-memory';
import { evaluateEnemyMorale, getEnemyNextIntent, resolveStrainFallout } from '../../services/tactical-open';
import { settleCombatVictoryDraft } from './rewards.js';
import { generateLoot, lootLabel } from '../../services/item-generator';
import { tickZoneChemistry, inferChemistryTagFromCommand, applyZoneChemistry } from '../../services/zone-chemistry';
import { isCalmAction } from '../director';
import { classifyPlayerSpeechAct, isTransformationExposureAllowed } from './delta-policies.js';

function resolveDelta({ nextState, events, draft, options, updates, cleanProse }) {
  let choicesApplied = false;
  let threatShift = null;
  let clockClimax = Boolean(draft.clockClimax);
  let locationChanged = Boolean(draft.locationChanged);
  let formChanged = false;
  let dawnRan = false;
  let hazardDamageApplied = false;
  let goldSettledThisTurn = false;
  const declaredItems = [];
  const intent = draft.command || '';
  const scriptedScene = Boolean(nextState.guidedMode);
  const speechAct = classifyPlayerSpeechAct(intent, { isOpening: Boolean(options.isOpening), guidedMode: scriptedScene });
  const { acceptsWork, smallTalk } = speechAct;
  const changeAllowed = isTransformationExposureAllowed({ command: intent, isOpening: Boolean(options.isOpening), guidedMode: scriptedScene, committedState: draft.committedState });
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
    if (formChanged || !combat?.active || !combat.threatTrait || !changeAllowed || nextState.character.hp <= 0 || threatShift?.form) return null;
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
        case 'QUEST_UPDATE': {
          const isActive = Boolean(nextState.quests?.active?.some(q => q.title === u.title));
          if ((!u.status || u.status === 'active') && !acceptsWork && !isActive) break;
          if (u.status === 'completed' && !scriptedScene && !isActive) break;
          nextState = applyEvent(nextState, events, 'ADD_QUEST', {
            title: u.title, status: u.status,
            objectives: u.detail ? [{ text: u.detail, done: u.status === 'completed' }] : [],
          });
          if (u.title && (nextState.worldOffers || []).some(o => String(o.title || '').toLowerCase() === String(u.title).toLowerCase())) {
            nextState = applyEvent(nextState, events, 'UPSERT_OFFER', { title: u.title, status: u.status === 'completed' ? 'fulfilled' : 'accepted' });
          }
          if (u.status === 'completed' && (nextState.quests?.completed?.length || 0) >= 5) unlockedAchievements.push('savior');
          break;
        }
        case 'OFFER': {
          const st = u.status || 'offered';
          if (st === 'accepted' && !acceptsWork) break;
          nextState = applyEvent(nextState, events, 'UPSERT_OFFER', {
            id: u.id, title: u.title || u.name, payer: u.payer || '', terms: u.terms || u.detail || '',
            rewardGold: u.rewardGold ?? u.reward ?? 0, advanceGold: u.advanceGold ?? u.advance ?? 0,
            status: st, location: u.location || nextState.currentLocation || '',
          });
          break;
        }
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
          if (!scriptedScene && !options.isOpening && !draft.locationChanged && (speechAct.isPureGreeting || speechAct.isQuestion || speechAct.isNegated || !speechAct.hasTravelIntent)) {
            break;
          }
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
          if (nextState.combatStyle === 'story' && !draft.hazardTriggered && !nextState.activeTraps?.length) break;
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
          if (nextState.combatStyle === 'story') break;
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
          if (nextState.combat?.active && !threatShift) threatShift = applyThreatShift(true);
          break;
        case 'COMBAT_END':
          if (nextState.combat?.active) nextState = applyEvent(nextState, events, 'END_COMBAT');
          break;
        case 'CHARACTER_FORM': {
          if (!changeAllowed || threatShift?.form) break;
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
          if (!scriptedScene && !options.isOpening && !draft.locationChanged && speechAct.isPureGreeting) break;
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
          if (u.name === 'gold') {
            if (u.delta > 0 && !scriptedScene && (smallTalk || speechAct.isQuestion || speechAct.isNegated || (isCalmAction(intent) && !speechAct.hasTransferIntent && !speechAct.acceptsWork))) break;
            if (u.delta < 0 && !scriptedScene && !draft.locationChanged && (speechAct.isPureGreeting || speechAct.isQuestion || speechAct.isNegated || !speechAct.hasPaymentSpendIntent)) break;
            if (u.delta > 0 && goldSettledThisTurn && !u.cause && !u.sourceId) break;
          }
          const causeKey = String(u.cause || u.sourceId || 'turn_gold');
          const txId = u.name === 'gold' && Number(u.delta) > 0 ? `res_${causeKey}_t${nextState.turn}_${u.delta}` : null;
          if (txId && nextState.claimedRewards?.[txId]) break;
          if (txId) {
            goldSettledThisTurn = true;
            nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: txId, source: causeKey, gold: u.delta });
          }
          nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: u.name, delta: u.delta });
          break;
        }
        case 'LOOT': {
          if (smallTalk || speechAct.isQuestion || speechAct.isNegated) break;
          const lootTxId = `turn_loot_t${nextState.turn}_${u.item || u.rarity || 'cache'}`;
          if (nextState.claimedRewards?.[lootTxId]) break;
          const loot = generateLoot({
            level: nextState.level,
            rarity: u.rarity,
            random: createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 113 + (u.gold || 7)),
          });
          const rawGold = u.gold || loot.gold || 0;
          const gold = (goldSettledThisTurn && !u.cause && !u.sourceId) ? 0 : rawGold;
          if (gold > 0) goldSettledThisTurn = true;
          nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: lootTxId, source: u.cause || 'scene_loot', gold, items: loot.items });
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
  if (!threatHandled && !formChanged && nextState.combat?.active && nextState.combat?.threatTrait &&
      draft.check?.success === false && /\b(hex|curse|ward|resist|transform|venom|ritual)\b/i.test(intent)) {
    threatShift = applyThreatShift(true);
  }

  return {
  nextState, threatShift, clockClimax, locationChanged, formChanged,
  declaredItems, smallTalk, changeAllowed, unlockedAchievements,
};
}

export { resolveDelta };
