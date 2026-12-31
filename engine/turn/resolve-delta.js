import { buildDawnEvents } from '../core/dawn';
import { applyEvent, applyClockTickDraft } from './events.js';
import { createSeededRng } from '../rules/prng';
import { buildActionChoices, fallbackActionChoices } from '../world/action-choices';
import { extractEntityContext } from '../memory/chronicle-memory';
import { resolveStrainFallout } from '../rules/tactical-open';
import { classifyPlayerSpeechAct, isTransformationExposureAllowed } from './delta-policies.js';
import {
  applyThreatShiftDelta, resolveEnemyDamageDelta, resolvePlayerDamageDelta,
  resolveCharacterFormDelta, resolveZoneChemistryTurn,
} from './resolve-combat.js';
import {
  resolveQuestUpdateDelta, resolveFlagDelta, resolveResourceDelta, resolveLootDelta, extractProseGoldDelta,
} from './resolve-resources.js';
import { advanceDaylightClock } from './daylight.js';
import { tickSkillCooldownsAndChannel } from '../rules/skill-costs.js';

function resolveDelta({ nextState, events, draft, options, updates, cleanProse }) {
  const intent = draft.command || '';
  const scriptedScene = Boolean(nextState.guidedMode);
  const speechAct = classifyPlayerSpeechAct(intent, { isOpening: Boolean(options.isOpening), guidedMode: scriptedScene });
  const { acceptsWork, smallTalk } = speechAct;
  const changeAllowed = isTransformationExposureAllowed({
    command: intent,
    isOpening: Boolean(options.isOpening),
    guidedMode: scriptedScene,
    committedState: draft.committedState,
  });

  const ctx = {
    nextState,
    events,
    draft,
    options,
    intent,
    scriptedScene,
    speechAct,
    acceptsWork,
    smallTalk,
    changeAllowed,
    choicesApplied: false,
    threatShift: null,
    clockClimax: Boolean(draft.clockClimax),
    locationChanged: Boolean(draft.locationChanged),
    formChanged: false,
    dawnRan: false,
    hazardDamageApplied: false,
    goldSettledThisTurn: false,
    declaredItems: [],
    unlockedAchievements: [],
    isPopulatedTown: () => ['town', 'scifi'].includes(ctx.nextState.locationEnvironment || ''),
  };

  const runDawnOnce = () => {
    if (ctx.dawnRan) return;
    ctx.dawnRan = true;
    const { events: dawnEvents } = buildDawnEvents(ctx.nextState, { includeWorldTick: true });
    for (const ev of dawnEvents) {
      ctx.nextState = applyEvent(ctx.nextState, events, ev.type, ev.payload);
    }
  };
  ctx.runDawnOnce = runDawnOnce;
  let explicitTimeChanged = false;

  if (!draft.skipStateUpdates) {
    for (const u of updates) {
      switch (u.type) {
        case 'CHOICES': {
          const mergedChoices = Array.isArray(u.choices) ? [...u.choices] : [];
          if ((draft.actionSpec?.followUpIntents?.length || 0) > 0 && mergedChoices.length < 3) {
            for (const fu of draft.actionSpec.followUpIntents) {
              mergedChoices.push({ label: fu, command: fu });
            }
          }
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_ACTION_CHOICES', buildActionChoices(mergedChoices, ctx.nextState, cleanProse));
          ctx.choicesApplied = true;
          break;
        }
        case 'QUEST_UPDATE':
          resolveQuestUpdateDelta(ctx, u);
          break;
        case 'OFFER': {
          const st = u.status || 'offered';
          if (st === 'accepted' && !acceptsWork) break;
          ctx.nextState = applyEvent(ctx.nextState, events, 'UPSERT_OFFER', {
            id: u.id, title: u.title || u.name, payer: u.payer || '', terms: u.terms || u.detail || '',
            rewardGold: u.rewardGold ?? u.reward ?? 0, advanceGold: u.advanceGold ?? u.advance ?? 0,
            status: st, location: u.location || ctx.nextState.currentLocation || '',
          });
          break;
        }
        case 'FLAG':
          resolveFlagDelta(ctx, u);
          break;
        case 'SCENE_TYPE':
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_SCENE_TYPE', u.value);
          break;
        case 'ACT':
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_ACT', u.value);
          break;
        case 'LOCATION': {
          if (!scriptedScene && !options.isOpening && !draft.locationChanged && (speechAct.isPureGreeting || speechAct.isQuestion || speechAct.isNegated || !speechAct.hasTravelIntent)) {
            break;
          }
          const locSummary = extractEntityContext(cleanProse, u.value, 'Charted during your journey.');
          if (u.value && u.value !== ctx.nextState.currentLocation) ctx.locationChanged = true;
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_LOCATION', { name: u.value, summary: locSummary });
          ctx.nextState = applyEvent(ctx.nextState, events, 'RECORD_CAUSAL_EVENT', {
            subject: ctx.nextState.character?.name || 'Hero',
            verb: 'arrived_at',
            object: u.value,
            location: u.value,
            turn: ctx.nextState.turn || 1,
          });
          if (!(ctx.nextState.codex?.locations || []).some(l => l.name?.toLowerCase() === String(u.value).toLowerCase())) {
            ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_CODEX', { category: 'locations', entry: { name: u.value, description: locSummary } });
          }
          break;
        }
        case 'RUMOR':
          ctx.nextState = applyEvent(ctx.nextState, events, 'REVEAL_ATLAS_NODE', { name: u.name, summary: u.summary, environment: u.environment });
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', { text: `Atlas rumor charted: ${u.name}${u.summary ? ` — ${u.summary}` : ''}` });
          break;
        case 'CLOCK_TICK': {
          const ticked = applyClockTickDraft(ctx.nextState, events, u.id, u.delta || 1);
          ctx.nextState = ticked.state;
          if (ticked.climax) ctx.clockClimax = true;
          break;
        }
        case 'ENEMY_DAMAGE':
          resolveEnemyDamageDelta(ctx, u);
          break;
        case 'PLAYER_DAMAGE':
          resolvePlayerDamageDelta(ctx, u);
          break;
        case 'NEAR_DEATH':
          if (ctx.nextState.combatStyle !== 'story') {
            ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
              text: `⚠ Narrow brush: ${u.consequence || 'danger flashes inches away!'}`,
            });
          }
          break;
        case 'XP':
          break;
        case 'CORRUPTION':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADJUST_CORRUPTION', {
            delta: u.delta || 0,
            churchNotorietyDelta: ctx.isPopulatedTown() ? (u.churchNotorietyDelta || 0) : 0,
          });
          break;
        case 'STRAIN': {
          const track = u.track || 'body';
          const delta = Number(u.delta) || 1;
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADJUST_STRAIN', { track, delta });
          const nextStrain = ctx.nextState.strain?.[track] || 0;
          const strainRand = createSeededRng((ctx.nextState.rngSeed || 1337) + (ctx.nextState.turn || 0) * 89 + nextStrain);
          const fo = resolveStrainFallout(track, nextStrain, strainRand);
          if (fo) {
            ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_FALLOUT', fo);
            ctx.nextState = applyEvent(ctx.nextState, events, 'ADJUST_STRAIN', { track, delta: -(fo.strainCleared || 3) });
            ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', { text: `Strain Fallout (${fo.tier}): ${fo.name} — ${fo.note}` });
          }
          break;
        }
        case 'SPARK_DELTA':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADJUST_SPARK', Number(u.delta) || 1);
          break;
        case 'DREAD_DELTA':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADJUST_DREAD', Number(u.delta) || 1);
          break;
        case 'THREAT_STAGE':
          if (ctx.nextState.combat?.active && !ctx.threatShift) ctx.threatShift = applyThreatShiftDelta(ctx, true);
          break;
        case 'COMBAT_END':
          if (ctx.nextState.combat?.active) ctx.nextState = applyEvent(ctx.nextState, events, 'END_COMBAT');
          break;
        case 'CHARACTER_FORM':
          resolveCharacterFormDelta(ctx, u);
          break;
        case 'NPC':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: u.description } });
          break;
        case 'ITEM':
          ctx.declaredItems.push(u.description);
          break;
        case 'REPUTATION':
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_REPUTATION', { faction: u.faction, delta: u.delta });
          break;
        case 'FACTION':
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FACTION_STANDING', { name: u.name, standing: u.delta || 0 });
          break;
        case 'COMPANION':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_COMPANION', { name: u.name, bond: u.bond || 0, description: '' });
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: `Companion (bond ${u.bond || 0})` } });
          break;
        case 'TIME': {
          if (!scriptedScene && !options.isOpening && !draft.locationChanged && speechAct.isPureGreeting) break;
          const prevTime = ctx.nextState.timeOfDay;
          explicitTimeChanged = true;
          if (prevTime === 'night' && u.value === 'morning' && !updates.some(other => other.type === 'DAY_BREAK')) {
            runDawnOnce();
          } else {
            ctx.nextState = applyEvent(ctx.nextState, events, 'SET_TIME', u.value);
          }
          break;
        }
        case 'WEATHER':
          ctx.nextState = applyEvent(ctx.nextState, events, 'SET_WEATHER', u.value);
          break;
        case 'DAY_BREAK':
          runDawnOnce();
          break;
        case 'CONDITION':
          if (u.remove) ctx.nextState = applyEvent(ctx.nextState, events, 'REMOVE_CONDITION', u.name);
          else ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_CONDITION', { name: u.name, source: u.source || 'world', duration: u.duration || 2 });
          break;
        case 'RESOURCE':
          resolveResourceDelta(ctx, u);
          break;
        case 'LOOT':
          resolveLootDelta(ctx, u);
          break;
        case 'NPC_MEMORY': {
          const knowledge = typeof u.knowledge === 'string' ? u.knowledge.trim() : '';
          if (knowledge) {
            ctx.nextState = applyEvent(ctx.nextState, events, 'NPC_MEMORY', {
              name: u.name,
              text: knowledge,
              knowledge,
              location: ctx.nextState.currentLocation,
            });
          }
          if (u.relationship) {
            ctx.nextState = applyEvent(ctx.nextState, events, 'UPDATE_NPC_RELATIONSHIP', {
              name: u.name,
              delta: u.relationship,
            });
          }
          break;
        }
        case 'PLAYER_CHOICE':
          ctx.nextState = applyEvent(ctx.nextState, events, 'RECORD_CHOICE', { choice: u.choice, consequence: u.consequence });
          break;
        case 'TWIST':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', { text: `Twist: ${u.description}` });
          break;
        case 'CRAFT':
          ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_CRAFTING_MATERIAL', { name: u.component, description: u.component });
          break;
        case 'LORE_PIECE':
          ctx.nextState = applyEvent(ctx.nextState, events, 'REVEAL_LORE_PIECE', { id: u.id, text: u.text });
          break;
        case 'LORE_FRAGMENT':
          if (u.id) ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_LORE_FRAGMENT', { id: u.id, theme: u.theme || 'general', text: u.text || '', pieces: u.pieces || 3 });
          break;
        case 'GOAL_UPDATE':
          if (u.id && u.status) ctx.nextState = applyEvent(ctx.nextState, events, 'UPDATE_GOAL_STATUS', { id: u.id, status: u.status, resolution: u.resolution || '' });
          break;
        case 'RULE':
          if (u.key && u.rule) ctx.nextState = applyEvent(ctx.nextState, events, 'SET_RULE', { key: u.key, rule: u.rule });
          break;
        case 'MORALE':
          if (u.name) ctx.nextState = applyEvent(ctx.nextState, events, 'SET_MORALE', { name: u.name, morale: u.morale ?? 10, disposition: u.disposition || 'neutral' });
          break;
        case 'READY_ACTION':
          if (u.action) ctx.nextState = applyEvent(ctx.nextState, events, 'SET_READY_ACTION', { action: u.action, trigger: u.trigger || '' });
          break;
        case 'ADD_FEAT':
          if (u.feat) ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_FEAT', u.feat);
          break;
        case 'ADD_SKILL_PROFICIENCY':
          if (u.skill) ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SKILL_PROFICIENCY', u.skill);
          break;
        case 'SET_EXHAUSTION':
          if (Number.isFinite(Number(u.level))) ctx.nextState = applyEvent(ctx.nextState, events, 'SET_EXHAUSTION', Number(u.level));
          break;
        case 'MOOD':
          if (u.value) ctx.nextState = applyEvent(ctx.nextState, events, 'SET_MOOD', u.value);
          break;
        case 'GRUDGE':
          if (u.name) ctx.nextState = applyEvent(ctx.nextState, events, 'RECORD_GRUDGE', u);
          break;
        case 'VOW': {
          const existingVow = (ctx.nextState.vows || []).find(v =>
            (u.id && v.id === u.id) || (u.title && v.title?.toLowerCase() === u.title.toLowerCase()),
          );
          if (existingVow) ctx.nextState = applyEvent(ctx.nextState, events, 'ADVANCE_VOW', { id: existingVow.id, boxes: u.boxes || 2 });
          else if (u.title) ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_VOW', { id: u.id || `vow_${Date.now().toString(36)}`, title: u.title, progress: u.boxes || 0, max: 10 });
          break;
        }
        case 'NPC_REFUSAL':
          if (u.npc) ctx.nextState = applyEvent(ctx.nextState, events, 'RECORD_NPC_REFUSAL', u);
          break;
        default:
          break;
      }
    }
  }

  if (!ctx.choicesApplied && cleanProse) {
    if (scriptedScene) {
      ctx.nextState = applyEvent(ctx.nextState, events, 'SET_ACTION_CHOICES', fallbackActionChoices(ctx.nextState, cleanProse, ctx.nextState.actionChoices || []));
    } else {
      ctx.nextState = applyEvent(ctx.nextState, events, 'SET_ACTION_CHOICES', []);
    }
  }

  if (!draft.skipStateUpdates && !ctx.goldSettledThisTurn && !options.isOpening && !scriptedScene) {
    const proseGold = extractProseGoldDelta(cleanProse, intent, speechAct);
    if (proseGold && proseGold.delta !== 0) {
      resolveResourceDelta(ctx, { name: 'gold', delta: proseGold.delta, cause: proseGold.cause });
    }
  }

  resolveZoneChemistryTurn(ctx);
  advanceDaylightClock(ctx, { explicitTimeChanged, explicitDawnRan: ctx.dawnRan });
  tickSkillCooldownsAndChannel(ctx);

  const threatHandled = updates.some(u => u.type === 'THREAT_STAGE' || u.type === 'COMBAT_END');
  if (!threatHandled && !ctx.formChanged && ctx.nextState.combat?.active && ctx.nextState.combat?.threatTrait &&
      draft.check?.success === false && /\b(hex|curse|ward|resist|transform|venom|ritual)\b/i.test(intent)) {
    ctx.threatShift = applyThreatShiftDelta(ctx, true);
  }

  return {
    nextState: ctx.nextState,
    threatShift: ctx.threatShift,
    clockClimax: ctx.clockClimax,
    locationChanged: ctx.locationChanged,
    formChanged: ctx.formChanged,
    declaredItems: ctx.declaredItems,
    smallTalk,
    changeAllowed,
    unlockedAchievements: ctx.unlockedAchievements,
  };
}

export { resolveDelta };
