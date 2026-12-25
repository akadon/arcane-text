// Resource, loot, quest & flag delta handlers extracted from resolve-delta.js.

import { applyEvent } from './events.js';
import { createSeededRng } from '../rules/prng';
import { generateLoot, lootLabel } from '../world/item-generator';
import { isCalmAction } from '../core/director';

export function resolveQuestUpdateDelta(ctx, u) {
  let { nextState } = ctx;
  const { events, acceptsWork, scriptedScene, unlockedAchievements } = ctx;
  const isActive = Boolean(nextState.quests?.active?.some(q => q.title === u.title));
  if ((!u.status || u.status === 'active') && !acceptsWork && !isActive) return;
  if (u.status === 'completed' && !scriptedScene && !isActive) return;
  nextState = applyEvent(nextState, events, 'ADD_QUEST', {
    title: u.title,
    status: u.status,
    objectives: u.detail ? [{ text: u.detail, done: u.status === 'completed' }] : [],
  });
  if (u.title && (nextState.worldOffers || []).some(o => String(o.title || '').toLowerCase() === String(u.title).toLowerCase())) {
    nextState = applyEvent(nextState, events, 'UPSERT_OFFER', {
      title: u.title,
      status: u.status === 'completed' ? 'fulfilled' : 'accepted',
    });
  }
  if (u.status === 'completed' && (nextState.quests?.completed?.length || 0) >= 5) unlockedAchievements.push('savior');
  ctx.nextState = nextState;
}

export function resolveFlagDelta(ctx, u) {
  let { nextState } = ctx;
  const { events } = ctx;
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
  ctx.nextState = nextState;
}

export function resolveResourceDelta(ctx, u) {
  let { nextState } = ctx;
  const { events, draft, intent, scriptedScene, speechAct, smallTalk } = ctx;
  if (u.name === 'gold') {
    if (u.delta > 0 && !scriptedScene && (smallTalk || speechAct.isQuestion || speechAct.isNegated || (isCalmAction(intent) && !speechAct.hasTransferIntent && !speechAct.acceptsWork))) return;
    if (u.delta < 0 && !scriptedScene && !draft.locationChanged && (speechAct.isPureGreeting || speechAct.isQuestion || speechAct.isNegated || !speechAct.hasPaymentSpendIntent)) return;
    if (u.delta > 0 && ctx.goldSettledThisTurn && !u.cause && !u.sourceId) return;
  }
  const causeKey = String(u.cause || u.sourceId || 'turn_gold');
  const txId = u.name === 'gold' && Number(u.delta) > 0 ? `res_${causeKey}_t${nextState.turn}_${u.delta}` : null;
  if (txId && nextState.claimedRewards?.[txId]) return;
  if (txId) {
    ctx.goldSettledThisTurn = true;
    nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: txId, source: causeKey, gold: u.delta });
  }
  ctx.nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: u.name, delta: u.delta });
}

export function resolveLootDelta(ctx, u) {
  let { nextState } = ctx;
  const { events, speechAct, smallTalk } = ctx;
  if (smallTalk || speechAct.isQuestion || speechAct.isNegated) return;
  const lootTxId = `turn_loot_t${nextState.turn}_${u.item || u.rarity || 'cache'}`;
  if (nextState.claimedRewards?.[lootTxId]) return;
  const loot = generateLoot({
    level: nextState.level,
    rarity: u.rarity,
    random: createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 113 + (u.gold || 7)),
  });
  const rawGold = u.gold || loot.gold || 0;
  const gold = (ctx.goldSettledThisTurn && !u.cause && !u.sourceId) ? 0 : rawGold;
  if (gold > 0) ctx.goldSettledThisTurn = true;
  nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: lootTxId, source: u.cause || 'scene_loot', gold, items: loot.items });
  for (const item of loot.items) nextState = applyEvent(nextState, events, 'ADD_ITEM', item);
  if (gold > 0) nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: gold });
  nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
    text: `Found: ${loot.items.map(i => lootLabel(i)).join(', ') || 'an unidentified item'}${gold ? ` + ${gold} gold` : ''}`,
  });
  ctx.nextState = nextState;
}
