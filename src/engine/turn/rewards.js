import { applyEvent } from './events.js';
import { createSeededRng } from '../../services/prng';
import { generateLoot, lootLabel } from '../../services/item-generator';
import { resolveKillCurses } from '../../services/curses';
import { effectiveCharacter, saveBonus } from '../../services/equipment';
import { describeCheck } from '../../services/dice-engine';

/**
 * Single-settlement combat victory handler.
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
 * Claim an eligible, unclaimed reward at the current location.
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
