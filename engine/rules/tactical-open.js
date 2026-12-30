// Tactical Open Combat helpers: Position/Effect, Devil's Bargain, Escalation Die,
// Telegraphed Intents, Boss Villain Actions, and 4-Track Strain -> Fallout.

import { getMonster } from '../world/systems';
import { rollD20, rollExpression } from './dice-engine';

export function createCombatEnemy(spec = {}, level = 1, random = Math.random) {
  const bestiary = spec.monsterId ? getMonster(spec.monsterId) : getMonster(spec.name);
  const cr = Math.max(0.25, Number(spec.cr ?? bestiary?.cr ?? Math.max(1, level)));
  const baseHp = Number(spec.hp ?? bestiary?.hp ?? (16 + Math.round(cr * 8) + Math.floor(random() * 6)));
  const maxHp = Math.max(6, Math.round(baseHp));
  const ac = Math.max(10, Math.min(22, Number(spec.ac ?? bestiary?.ac ?? (11 + Math.min(6, Math.floor(cr))))));
  const primaryAttack = (bestiary?.attacks || []).find(a => Number(a.hit) > 0 && /\d*d\d+/i.test(String(a.damage || ''))) || bestiary?.attacks?.[0];
  const attackBonus = Number(spec.attackBonus ?? primaryAttack?.hit ?? bestiary?.attackBonus ?? (2 + Math.floor(cr / 2)));
  const damage = spec.damage || primaryAttack?.damage || bestiary?.damage || `1d6+${Math.floor(cr / 2)}`;
  const damageType = spec.damageType || primaryAttack?.type || bestiary?.damageType || 'bludgeoning';
  return {
    id: spec.id || `enemy_${Date.now().toString(36)}_${Math.floor(random() * 9999)}`,
    monsterId: spec.monsterId || (bestiary ? String(spec.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_') : null),
    name: spec.name || bestiary?.name || 'Frontier Raider',
    hp: maxHp,
    maxHp,
    ac,
    cr,
    attackBonus,
    damage,
    damageType,
    abilities: spec.abilities || bestiary?.abilities || [],
    morale: spec.morale || 'steady',
    guarding: Boolean(spec.guarding),
    intent: spec.intent || 'Aggressive strike',
    defeated: false,
  };
}

export function derivePositionAndEffect(command = '', state = {}) {
  const lower = String(command || '').toLowerCase();
  const inCombat = Boolean(state.combat?.active);
  const enemy = (state.combat?.enemies || []).find(e => !e.defeated && e.hp > 0);
  const hpPct = (state.character?.hp || 10) / Math.max(1, state.character?.maxHp || 10);

  let position = 'risky';
  let effect = 'standard';

  if (/\b(stealth|slip|careful|ambush|cover|flank|scout)\b/.test(lower)) {
    position = inCombat ? 'risky' : 'controlled';
  } else if (/\b(charge|confront|force|rush|dare|lean into|overclock)\b/.test(lower) || hpPct <= 0.35 || (enemy?.cr || 1) >= (state.level || 1) + 2) {
    position = 'desperate';
    effect = 'great';
  }

  if (/\b(improvis|exploit|shatter|surge|critical)\b/.test(lower)) {
    effect = 'great';
  } else if (/\b(disengage|retreat|stall)\b/.test(lower)) {
    position = 'controlled';
    effect = 'limited';
  }

  const bargains = [
    'Tick an active World Clock +1 segment for Roll Advantage',
    'Draw +1 Strain (Exposure) for Roll Advantage',
    'Burn 1 Torch or 1 Ration for Roll Advantage',
  ];
  const bargain = bargains[(state.turn || 0) % bargains.length];
  return { position, effect, bargain };
}

export function getEnemyNextIntent(enemy = {}, round = 1, trait = null) {
  if (trait && (round % 2 === 0)) {
    const icon = trait.id === 'chrome_nanite_bloom' ? '⚡'
      : trait.id === 'collar_of_binding' ? '⛓'
      : trait.id === 'feral_fox_hex' ? '🦊'
      : trait.id === 'feline_velvet_curse' ? '🐱'
      : trait.id === 'draconic_ember_scale' ? '🐉'
      : '⚠';
    return {
      icon,
      label: `${trait.name} (+1 Stage)`,
      dc: 12 + Math.min(4, Math.floor(round / 2)),
    };
  }
  const mod = round % 3;
  if (mod === 1) {
    return { icon: '⚔', label: `Strike ${4 + (enemy.cr || 1) * 3} dmg`, dc: null };
  }
  if (mod === 2) {
    return { icon: '🕸', label: 'Flank & Corner (-1 Position)', dc: 12 };
  }
  return { icon: '🛡', label: 'Guard (+2 AC until broken)', dc: null };
}

function lookupEnemyAttack(enemy = {}) {
  const baseName = String(enemy.monsterId || enemy.key || enemy.name || '')
    .replace(/\(.*?\)/g, '')
    .trim();
  const monster = getMonster(baseName);
  const attack = (monster?.attacks || []).find(a => Number(a.hit) > 0 && /\d*d\d+/i.test(String(a.damage || '')));
  if (attack) {
    return { name: attack.name, hit: Number(attack.hit), damage: attack.damage, type: String(attack.type || '').split(' ')[0] };
  }
  const cr = Math.max(0, Number(enemy.cr) || 1);
  return {
    name: 'Strike',
    hit: Math.max(3, 2 + Math.floor(cr)),
    damage: `1d6+${Math.floor(cr)}`,
    type: '',
  };
}

function adjustForDefenses(amount, type, state = {}) {
  if (!type) return amount;
  const has = (list) => (list || []).some(entry => String(entry?.type || entry?.name || entry || '').toLowerCase() === type.toLowerCase());
  if (has(state.damageImmunities)) return 0;
  if (has(state.damageVulnerabilities)) return amount * 2;
  if (has(state.damageResistances)) return Math.floor(amount / 2);
  return amount;
}

/**
 * Engine-owned enemy turn. Resolves the intent the player saw telegraphed before acting.
 * Only "Strike" intents deal HP damage here; hex/flank/guard intents stay narrative pressure.
 * Returns { hits: [{ enemy, attack, roll, damage, crit }], totalDamage, summary } or null.
 */
export function resolveEnemyTurn(state = {}, intent = null, random = Math.random) {
  const combat = state.combat;
  if (!combat?.active || !intent || !/^strike/i.test(String(intent.label || ''))) return null;
  const foes = (combat.enemies || []).filter(e => !e.defeated && e.hp > 0).slice(0, 3);
  if (foes.length === 0) return null;
  const baseAc = Number(state.armorClass) || 10;
  const coverBonus = Math.max(0, Math.min(5, Number(state.cover) || 0));
  const guardBonus = (state.buffs || []).some(b => /guard|dodge|defend|parry/i.test(b?.name || '')) ? 2 : 0;
  const playerAc = baseAc + coverBonus + guardBonus;
  const guardian = (state.companions || []).find(c =>
    /vanguard|guard|warden|shield|paladin|knight/i.test(`${c?.role || ''} ${c?.class || ''} ${c?.description || ''}`)
    || (c?.gambits || []).some(g => /intercept|guard/i.test(`${g?.action || ''}`)),
  );
  let interceptUsed = false;
  const results = [];
  for (const enemy of foes) {
    if (enemy.intentDisrupted) {
      results.push({ enemy: enemy.name, attack: 'Disrupted', type: '', roll: { total: 0 }, hit: false, crit: false, damage: 0, disrupted: true });
      continue;
    }
    const attack = lookupEnemyAttack(enemy);
    const roll = rollD20({ mode: enemy.sapped ? 'disadvantage' : 'normal', modifier: attack.hit, random });
    const hit = !roll.fumble && (roll.critical || roll.total >= playerAc);
    let damage = 0;
    let interceptedBy = null;
    if (hit) {
      const dmgRoll = rollExpression(attack.damage, random);
      const critBonus = roll.critical ? rollExpression(attack.damage, random).total - dmgRoll.modifier : 0;
      damage = adjustForDefenses(Math.max(1, dmgRoll.total + critBonus), attack.type, state);
      if (guardian && !interceptUsed && damage > 0) {
        const block = Math.min(damage - 1, 3 + Math.floor((state.level || 1) / 2));
        if (block > 0) {
          damage -= block;
          interceptUsed = true;
          interceptedBy = `${guardian.name} (-${block})`;
        }
      }
    }
    results.push({ enemy: enemy.name, attack: attack.name, type: attack.type, roll, hit, crit: roll.critical, damage, interceptedBy });
  }
  const totalDamage = results.reduce((sum, r) => sum + r.damage, 0);
  const summary = results.map(r => (r.hit
    ? `${r.enemy} ${r.crit ? 'CRITS' : 'hits'} you with ${r.attack} (${r.roll.total} vs AC ${playerAc}) for ${r.damage}${r.type ? ` ${r.type}` : ''} damage${r.interceptedBy ? ` [${r.interceptedBy}]` : ''}`
    : `${r.enemy}'s ${r.attack} misses (${r.roll.total} vs AC ${playerAc})`)).join('; ');
  return { hits: results, totalDamage, anyCrit: results.some(r => r.crit && r.hit), summary };
}

export function rollReaction2d6(random = Math.random) {
  const d1 = Math.floor(random() * 6) + 1;
  const d2 = Math.floor(random() * 6) + 1;
  const total = d1 + d2;
  const attitude = total <= 5 ? 'hostile' : total <= 8 ? 'wary_negotiable' : 'friendly_curious';
  return { total, dice: [d1, d2], attitude };
}

/**
 * Battle Brothers-inspired Squad Morale Cascade.
 * Surviving foes roll resolve when allies fall or when bloodied (< 50% HP).
 */
export function evaluateEnemyMorale(enemies = [], defeatedThisTurn = 0, random = Math.random) {
  const list = Array.isArray(enemies) ? enemies : [];
  const messages = [];
  const updated = list.map(enemy => {
    if (!enemy || enemy.defeated || enemy.hp <= 0) return enemy;
    const hpRatio = (enemy.hp || 0) / Math.max(1, enemy.maxHp || 1);
    const shouldCheck = defeatedThisTurn > 0 || hpRatio <= 0.5;
    if (!shouldCheck) return enemy;
    const current = enemy.morale || 'steady';
    const dc = 10 + defeatedThisTurn * 3 + (hpRatio <= 0.35 ? 3 : 0);
    const roll = Math.floor(random() * 20) + 1 + Math.floor((Number(enemy.cr) || 1));
    if (roll >= dc) return enemy;
    const ladder = ['steady', 'wavering', 'breaking', 'surrendered'];
    const nextIdx = Math.min(ladder.length - 1, ladder.indexOf(current) + 1);
    const nextMorale = ladder[nextIdx] || 'wavering';
    if (nextMorale !== current) {
      messages.push(`${enemy.name} morale drops → ${nextMorale.toUpperCase()}${nextMorale === 'surrendered' ? ' (yields!)' : ''}`);
    }
    return {
      ...enemy,
      morale: nextMorale,
      ...(nextMorale === 'surrendered' ? { defeated: true } : {}),
    };
  });
  return { enemies: updated, messages };
}

/**
 * Kenshi-style Non-Lethal Defeat Pivot.
 * Converts catastrophic defeat into a living story consequence (capture, toll, or hex) instead of a dead end.
 */
export function resolveNonLethalDefeat(combat = {}, state = {}) {
  const gold = Number(state.resources?.gold) || 0;
  const goldLost = Math.min(gold, Math.max(0, Math.floor(gold * 0.25)));
  const trait = combat?.threatTrait;
  const foeName = (combat?.enemies || []).find(e => !e.defeated)?.name || 'your foes';
  const hook = trait
    ? `${foeName} overpowers you and stamps you with ${trait.name} before leaving you bound at the edge of the clearing.`
    : `${foeName} beats you unconscious, strips ${goldLost} gp from your pack, and leaves you battered beside the road.`;
  return {
    hp: 1,
    goldLost,
    clockTick: 1,
    narrativeHook: hook,
  };
}

export function getBossVillainAction(round = 1, enemy = {}) {
  if ((enemy.cr || 1) < 3) return null;
  if (round === 1) return `${enemy.name} seals an exit and claims the high ground!`;
  if (round === 2) return `${enemy.name} unleashes a sweeping hazard across the chamber!`;
  if (round === 3) return `${enemy.name} rallies for an all-out finishing gambit!`;
  return null;
}

const FALLOUT_TABLES = {
  body: [
    { tier: 'Minor', name: 'Bruised Ribs', note: 'Minor ache (-1 Athletics/Acrobatics until healed)', duration: 2 },
    { tier: 'Moderate', name: 'Deep Gash', note: 'Bleeding (-1 CON/STR saves until rested)', duration: 4 },
    { tier: 'Severe', name: 'Crippled Stance', note: 'Severe injury (-2 AC until treated at Safe Haven)', duration: 8 },
  ],
  mind: [
    { tier: 'Minor', name: 'Rattled Nerves', note: '-1 Investigation until calmed', duration: 2 },
    { tier: 'Moderate', name: 'Paranoia', note: 'Disadvantage on Insight vs strangers until rested', duration: 4 },
    { tier: 'Severe', name: 'Shattered Focus', note: 'Drops Concentration and adds Dread +1', duration: 6 },
  ],
  hex: [
    { tier: 'Minor', name: 'Arcane Shiver', note: 'Skin tingles with latent magic (+1 Threat Stage risk)', duration: 2 },
    { tier: 'Moderate', name: 'Sympathetic Mark', note: 'Shrines and Rift-tech lock onto your aura', duration: 4 },
    { tier: 'Severe', name: 'Polymorph Surge', note: 'Immediate transformation step or volatile hex flare', duration: 6 },
  ],
  standing: [
    { tier: 'Minor', name: 'Whispered Gossip', note: 'Local shop prices bump +10%', duration: 2 },
    { tier: 'Moderate', name: 'Marked Outsider', note: 'Faction patrols challenge you on sight', duration: 4 },
    { tier: 'Severe', name: 'City Bounty', note: 'Guild/Directorate bounty posted (-2 regional Standing)', duration: 6 },
  ],
};

export function resolveStrainFallout(track = 'body', currentStrain = 0, random = Math.random) {
  if (currentStrain < 3) return null;
  const roll = Math.floor(random() * 10) + 1;
  if (roll > currentStrain + 2) return null;
  const idx = currentStrain >= 6 ? 2 : currentStrain >= 4 ? 1 : 0;
  const tpl = FALLOUT_TABLES[track]?.[idx] || FALLOUT_TABLES.body[0];
  return {
    id: `fallout_${track}_${idx}_${Date.now().toString(36)}`,
    track,
    roll,
    ...tpl,
     strainCleared: idx === 2 ? currentStrain : Math.min(currentStrain, 3),
  };
}
