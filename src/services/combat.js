// Tactical Turn-Based Combat System
// D&D 5e mechanics for Arcane Text
//
// This module handles all mechanical combat state (HP, initiative, turns, damage)
// while the AI narrator describes combat narratively. The two systems work together:
// combat.js tracks the numbers, the AI describes what those numbers mean in fiction.

import { Dice, getFumbleResult, getBodyPartDamage } from './ai-dice';
import { getProficiencyBonus, getWeaponMastery } from './character-systems';
import { generateItem } from './item-generator';

// ═══════════════════════════════════════════════════════════════
// INTERNAL HELPERS
// ═══════════════════════════════════════════════════════════════

/**
 * Parse a damage expression like '1d6+2' or '2d8+4' and roll it.
 * Returns { dice, modifier, total, rolls }.
 */
function parseAndRollDamage(damageExpr) {
  if (!damageExpr || typeof damageExpr !== 'string') return { total: 0, rolls: [], modifier: 0 };
  const match = damageExpr.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) {
    // Fallback: treat as flat number if parseable
    const num = parseInt(damageExpr, 10);
    return Number.isNaN(num) ? { total: 0, rolls: [], modifier: 0 } : { total: num, rolls: [], modifier: num };
  }
  const count = parseInt(match[1], 10);
  const sides = parseInt(match[2], 10);
  const mod = match[3] ? parseInt(match[3], 10) : 0;
  const rolls = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Dice.roll(sides).result);
  }
  const total = rolls.reduce((a, b) => a + b, 0) + mod;
  return { dice: `${count}d${sides}`, modifier: mod, total, rolls };
}

/**
 * Roll a d20, optionally with advantage or disadvantage.
 * Returns { natural, total, modifier, advantage, disadvantage }.
 */
function rollD20(modifier, { advantage = false, disadvantage = false } = {}) {
  const r1 = Dice.d20().result;
  const r2 = Dice.d20().result;
  let natural, total;
  if (advantage && !disadvantage) {
    natural = Math.max(r1, r2);
  } else if (disadvantage && !advantage) {
    natural = Math.min(r1, r2);
  } else {
    natural = r1;
  }
  total = natural + modifier;
  return { natural, total, modifier, advantage, disadvantage };
}

/**
 * Get ability modifier from a stat score (e.g., 16 -> +3).
 */
function abilityMod(score) {
  return Math.floor(((score || 10) - 10) / 2);
}

/**
 * Apply the Weapon Mastery effect for a given property.
 * Modifies the combat state or the result object directly.
 */
function applyMasteryEffect(mastery, state, result, playerStats, targetId) {
  if (!mastery) return;
  const masteryKey = mastery.key || mastery; // Support both object and string forms

  switch (masteryKey) {
    case 'Graze': {
      // On miss: deal STR mod damage
      if (!result.hit && !result.critical) {
        const strMod = abilityMod(playerStats.str);
        result.damage = strMod;
        result.damageType = 'slashing';
        result.masteryEffect = `Graze — ${strMod} damage on miss`;
        result.hit = true; // Treat as hit for damage purposes
      }
      break;
    }
    case 'Cleave': {
      // On hit: deal STR mod damage to adjacent enemy
      if (result.hit) {
        const strMod = abilityMod(playerStats.str);
        const aliveEnemies = state.enemies.filter(e => !e.defeated && e.id !== targetId);
        if (aliveEnemies.length > 0) {
          const cleaveTarget = aliveEnemies[0];
          cleaveTarget.hp -= strMod;
          result.cleaveDamage = strMod;
          result.cleaveTarget = cleaveTarget.name;
          result.masteryEffect = `Cleave — ${strMod} to adjacent ${cleaveTarget.name}`;
          if (cleaveTarget.hp <= 0) {
            cleaveTarget.hp = 0;
            cleaveTarget.defeated = true;
          }
        }
      }
      break;
    }
    case 'Sap': {
      // On hit: enemy has disadvantage on next attack
      if (result.hit || result.critical) {
        const target = state.enemies.find(e => e.id === targetId);
        if (target) {
          target.sapped = true;
          result.masteryEffect = 'Sap — enemy has disadvantage on next attack';
        }
      }
      break;
    }
    case 'Vex': {
      // On hit: gain advantage on next attack against same target
      if (result.hit || result.critical) {
        state._vexTarget = targetId;
        result.masteryEffect = 'Vex — advantage on next attack vs this target';
      }
      break;
    }
    case 'Push': {
      // On hit: push enemy back (narrative effect)
      if (result.hit || result.critical) {
        result.masteryEffect = 'Push — enemy is knocked back';
      }
      break;
    }
    case 'Slow': {
      // On hit: reduce enemy speed
      if (result.hit || result.critical) {
        const target = state.enemies.find(e => e.id === targetId);
        if (target) {
          target.slowed = true;
          result.masteryEffect = 'Slow — enemy speed reduced';
        }
      }
      break;
    }
    case 'Topple': {
      // On hit: CON save or fall prone (grants advantage to melee attackers)
      if (result.hit || result.critical) {
        const target = state.enemies.find(e => e.id === targetId);
        if (target) {
          // CON save; use CR as rough guide for save modifier (+CR)
          const conSaveBonus = Math.floor(target.cr || 0);
          const saveDc = 8 + abilityMod(playerStats.str) + getProficiencyBonus(playerStats.level || 1);
          const saveRoll = Dice.d20().result + conSaveBonus;
          if (saveRoll < saveDc) {
            target.prone = true;
            result.masteryEffect = 'Topple — enemy knocked prone';
          } else {
            result.masteryEffect = `Topple — enemy saved (${saveRoll} vs DC ${saveDc})`;
          }
        }
      }
      break;
    }
    case 'Nick': {
      // Free bonus action attack with light weapon
      // Mark state so the command handler knows a bonus action attack is available
      if (result.hit || result.critical) {
        state._nickAvailable = true;
        result.masteryEffect = 'Nick — bonus action attack available';
      }
      break;
    }
    default:
      break;
  }
}

// ═══════════════════════════════════════════════════════════════
// OPPORTUNITY ATTACK
// ═══════════════════════════════════════════════════════════════

function opportunityAttack(attacker, state) {
  const playerEntry = state.initiativeOrder.find(e => e.type === 'player');
  const targetAc = playerEntry?.ac || state.playerAC;
  const d20Result = Dice.d20().result;
  const total = d20Result + attacker.attackBonus;
  const hit = total >= targetAc && d20Result !== 1;

  let damage = 0;
  if (hit) {
    const parsed = parseAndRollDamage(attacker.damage);
    damage = parsed.total;
    if (d20Result === 20) {
      damage = parsed.rolls.reduce((a, b) => a + b, 0) * 2 + parsed.modifier;
    }
  }

  return {
    hit,
    critical: d20Result === 20,
    roll: d20Result,
    total,
    damage,
    damageType: attacker.damageType || 'piercing',
    narrative: hit
      ? `${attacker.name} makes an opportunity attack! (${total} vs AC) — ${damage} ${attacker.damageType || 'piercing'} damage.`
      : `${attacker.name} swipes as you move — but misses! (${total} vs AC)`,
  };
}

// ═══════════════════════════════════════════════════════════════
// CORE COMBAT STATE
// ═══════════════════════════════════════════════════════════════

/**
 * Initialize a new combat encounter.
 *
 * @param {Object[]} party - Player (first element) and allies.
 *   Each: { name, type: 'player'|'ally', stats: {str,dex,con,int,wis,cha},
 *           hp, maxHp, ac, level, className }
 * @param {Object[]} enemies - Hostile creatures.
 *   Each: { id, name, cr, hp, maxHp, ac, attackBonus, damage, damageType,
 *           abilities: string[], lootTier: string }
 * @param {Object} context - { location, weather, lighting }
 * @returns {Object} CombatState
 */
export function initCombat(party, enemies, context = {}) {
  // Bestiary entries often have no id; without one the initiative entry and
  // the tracked enemy cannot be matched on later turns. Give every enemy a
  // stable unique id before either list is built.
  const preparedEnemies = enemies.map((e, i) => ({
    ...e,
    id: e.id || `enemy_${i}_${String(e.name || 'creature').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
  }));

  // Roll initiative for everyone
  const allParticipants = [
    ...party.filter(p => p.hp > 0),
    ...preparedEnemies.filter(e => e.hp > 0 && !e.defeated),
  ];

  const initiativeOrder = allParticipants.map(p => {
    const dexMod = p.stats ? abilityMod(p.stats.dex) : 0;
    const initRoll = Dice.d20().result + dexMod;
    return {
      id: p.id || p.name,
      name: p.name,
      type: p.type || 'enemy',
      initiative: initRoll,
      dexMod,
      hp: p.hp,
      maxHp: p.maxHp,
      ac: p.ac || 10,
      stats: p.stats || {},
      conditions: [],
      isDown: p.hp <= 0,
      // Per-combatant temp flags
      defending: false,
      dodging: false,
      disengaging: false,
      sapped: false,
      prone: false,
      slowed: false,
    };
  }).sort((a, b) => b.initiative - a.initiative);

  const playerEntry = initiativeOrder.find(e => e.type === 'player');

  // Deep-clone enemies with runtime HP tracking
  const trackedEnemies = preparedEnemies.map(e => ({
    id: e.id,
    name: e.name,
    cr: e.cr || 0,
    hp: e.hp,
    maxHp: e.maxHp || e.hp,
    ac: e.ac || 10,
    attackBonus: e.attackBonus || 0,
    damage: e.damage || '1d4',
    damageType: e.damageType || 'piercing',
    abilities: e.abilities || [],
    lootTier: e.lootTier || 'common',
    defeated: e.defeated || false,
    // AI state
    targetPreference: null,
    morale: 10,
    sapped: false,
    prone: false,
    slowed: false,
  }));

  return {
    active: true,
    round: 1,
    turnIndex: 0,
    initiativeOrder,
    playerAC: playerEntry?.ac || 10,
    playerHp: playerEntry?.hp || 0,
    playerMaxHp: playerEntry?.maxHp || 1,
    playerResistances: playerEntry?.resistances || [],
    playerName: playerEntry?.name || 'Adventurer',
    party: party,
    enemies: trackedEnemies,
    log: [],
    context: { location: context.location || 'unknown', weather: context.weather || 'clear', lighting: context.lighting || 'normal' },
    options: { defending: false, dodging: false },
    // Internal state
    _vexTarget: null,
    _nickAvailable: false,
    _disengageActive: false,
    _fled: false,
  };
}

// ═══════════════════════════════════════════════════════════════
// TURN MANAGEMENT
// ═══════════════════════════════════════════════════════════════

/**
 * Advance to the next combatant in initiative order.
 * Wraps around at end of round. Clears per-turn states.
 */
export function nextTurn(state) {
  if (!state.active) return;

  // Clear per-turn state for the previous combatant
  const prev = state.initiativeOrder[state.turnIndex];
  if (prev && prev.type === 'enemy') {
    prev.sapped = false;
  }

  // Advance, skipping defeated/dead combatants
  const orderLength = state.initiativeOrder.length;
  let attempts = 0;
  do {
    state.turnIndex = (state.turnIndex + 1) % orderLength;
    attempts++;
    if (state.turnIndex === 0) {
      state.round++;
    }

    // Check if combatant is still active
    const current = state.initiativeOrder[state.turnIndex];
    // Sync HP from state
    if (current.type === 'player') {
      current.hp = state.playerHp;
    } else if (current.type === 'enemy') {
      const enemy = state.enemies.find(e => e.id === current.id);
      if (enemy) current.hp = enemy.hp;
    }

    if (current.isDown || current.hp <= 0) {
      continue;
    }
    // Defensive buffs last from the player's action until the start of their
    // next turn, so they are cleared when the turn comes back to the player.
    if (current.type === 'player') {
      state.options.defending = false;
      state.options.dodging = false;
      state._disengageActive = false;
      state._nickAvailable = false;
    }
    break;
  } while (attempts < orderLength * 2); // Guard against infinite loop

  // Check if round is effectively over (everyone down except one side)
  checkCombatEnd(state);

  return state;
}

/**
 * Get the combatant whose turn it currently is.
 */
export function getCurrentCombatant(state) {
  if (!state.initiativeOrder.length) return null;
  return state.initiativeOrder[state.turnIndex];
}

/**
 * Whether it is currently the player's turn.
 */
export function isPlayerTurn(state) {
  const current = getCurrentCombatant(state);
  return current?.type === 'player';
}

// ═══════════════════════════════════════════════════════════════
// PLAYER ACTIONS
// ═══════════════════════════════════════════════════════════════

/**
 * Player attacks a target enemy.
 *
 * @param {Object} state - CombatState
 * @param {Object} weapon - { name, damageDie: '1d8', ability: 'str'|'dex', isRanged: bool, isLight: bool }
 * @param {string} targetId - Enemy ID to attack
 * @param {Object} [opts] - { advantage, disadvantage }
 * @returns {Object} CombatResult
 */
export function playerAttack(state, weapon, targetId, opts = {}) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.', state };
  }

  const playerEntry = state.initiativeOrder.find(e => e.type === 'player');
  if (!playerEntry) return { success: false, narrative: 'You are not in this combat.', state };

  const playerStats = playerEntry.stats || {};
  let target = state.enemies.find(e => e.id === targetId && !e.defeated && e.hp > 0);
  if (!target) {
    target = state.enemies.find(e => !e.defeated && e.hp > 0);
    if (!target) return { success: false, narrative: 'There is nothing left to attack.', state };
  }

  // Determine attack ability and modifier
  const weaponAbility = weapon.ability || 'str';
  const abMod = abilityMod(playerStats[weaponAbility] || 10);
  const profBonus = getProficiencyBonus(playerEntry.level || playerStats.level || 1);
  const attackMod = abMod + profBonus + (weapon.attackBonus || 0);

  // Advantage / Disadvantage
  let advantage = opts.advantage || false;
  let disadvantage = opts.disadvantage || false;
  if (state.options.dodging) disadvantage = true; // Cannot gain advantage if dodging
  if (state._vexTarget === targetId) advantage = true; // Vex from previous round
  if (target.prone) advantage = true; // Melee advantage vs prone

  // Roll
  const attackRoll = rollD20(attackMod, { advantage, disadvantage });
  const targetAc = target.ac + (state.options.defending ? 2 : 0);
  const hit = attackRoll.total >= targetAc && attackRoll.natural !== 1;
  const isCrit = attackRoll.natural === 20;
  const isFumble = attackRoll.natural === 1;

  // Damage roll
  const weaponDamageExpr = weapon.damageDie
    || (weapon.stats?.damage ? `1d${Math.min(12, Math.max(4, weapon.stats.damage))}` : '1d6');
  const damageParse = parseAndRollDamage(weaponDamageExpr);
  let damage = damageParse.total + abMod;
  if (isCrit) {
    // Double the dice, not the modifier
    const critParse = parseAndRollDamage(weaponDamageExpr);
    damage = critParse.rolls.reduce((a, b) => a + b, 0) * 2 + abMod;
  }
  let extraDamage = 0;
  for (const extra of weapon.extraDamage || []) {
    const roll = parseAndRollDamage(extra.dice);
    extraDamage += isCrit ? roll.rolls.reduce((a, b) => a + b, 0) * 2 : roll.total;
  }
  damage += extraDamage;

  // Build result
  const result = {
    success: true,
    action: 'attack',
    actor: playerEntry.name,
    target: target.name,
    targetId: target.id,
    roll: { d20: attackRoll.natural, modifier: attackMod, total: attackRoll.total },
    hit: hit && !isFumble,
    critical: isCrit,
    fumble: isFumble,
    damage: hit ? damage : 0,
    damageType: weapon.damageType || 'slashing',
    weaponMastery: null,
    masteryEffect: null,
    targetHp: { before: target.hp, after: target.hp },
    targetDefeated: false,
    narrative: '',
  };

  // Resolve attack
  if (isFumble) {
    result.hit = false;
    result.critical = false;
    result.damage = 0;
    const fumbleText = getFumbleResult(Dice.d20().result);
    const bodyDamage = getBodyPartDamage();
    result.fumbleDetails = { text: fumbleText, bodyDamage };
    result.narrative = `Fumble! (rolled 1) ${fumbleText} Affected: ${bodyDamage.part} — ${bodyDamage.effect}.`;
  } else if (isCrit) {
    result.narrative = `Critical hit! (${attackRoll.total} vs AC ${targetAc}) You deal ${damage} ${result.damageType}${extraDamage ? ` (including ${extraDamage} extra)` : ''} damage to ${target.name}!`;
    target.hp -= damage;
  } else if (hit) {
    result.narrative = `Hit! (${attackRoll.total} vs AC ${targetAc}) You deal ${damage} ${result.damageType} damage to ${target.name}.`;
    target.hp -= damage;
  } else {
    result.narrative = `Miss! (${attackRoll.total} vs AC ${targetAc}) Your attack fails to connect.`;
  }

  // Weapon Mastery
  const mastery = getWeaponMastery(weapon.name || weaponDamageExpr);
  if (mastery) {
    result.weaponMastery = mastery.name || mastery;
    applyMasteryEffect(mastery, state, result, playerStats, targetId);
    // Recheck target HP after mastery effects
    if (result.damage > 0 && !isFumble) {
      target.hp = Math.max(0, target.hp - (result.damage - (hit ? damage : 0)));
    }
  }

  // Enemy defeated
  if (target.hp <= 0) {
    target.hp = 0;
    target.defeated = true;
    result.targetDefeated = true;
    result.narrative += ` ${target.name} is defeated!`;
    // Update initiative order
    const ioEntry = state.initiativeOrder.find(e => e.id === target.id);
    if (ioEntry) { ioEntry.isDown = true; ioEntry.hp = 0; }
  }

  result.targetHp.after = target.hp;

  // Log the action
  state.log.push({
    round: state.round,
    actor: playerEntry.name,
    action: 'attack',
    target: target.name,
    roll: attackRoll.natural,
    total: attackRoll.total,
    result: isFumble ? 'fumble' : isCrit ? 'crit' : hit ? 'hit' : 'miss',
    damage: result.damage,
    narrative: result.narrative,
  });

  nextTurn(state);
  return { ...result, state };
}

/**
 * Player takes the Defend action. +2 AC until start of next turn.
 */
export function playerDefend(state) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.', state };
  }
  state.options.defending = true;
  state.log.push({
    round: state.round,
    actor: state.playerName,
    action: 'defend',
    result: 'success',
    narrative: `${state.playerName} takes a defensive stance (+2 AC until next turn).`,
  });
  nextTurn(state);
  return {
    success: true,
    action: 'defend',
    actor: state.playerName,
    narrative: 'You raise your guard. +2 AC until your next turn.',
    state,
  };
}

/**
 * Player takes the Dodge action. Attacks against you have disadvantage.
 */
export function playerDodge(state) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.', state };
  }
  state.options.dodging = true;
  state.log.push({
    round: state.round,
    actor: state.playerName,
    action: 'dodge',
    result: 'success',
    narrative: `${state.playerName} focuses on evasion (disadvantage on incoming attacks until next turn).`,
  });
  nextTurn(state);
  return {
    success: true,
    action: 'dodge',
    actor: state.playerName,
    narrative: 'You focus on evasion. Attacks against you have disadvantage until your next turn.',
    state,
  };
}

/**
 * Player takes the Disengage action. Movement does not provoke opportunity attacks.
 */
export function playerDisengage(state) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.', state };
  }
  state._disengageActive = true;
  state.log.push({
    round: state.round,
    actor: state.playerName,
    action: 'disengage',
    result: 'success',
    narrative: `${state.playerName} disengages carefully.`,
  });
  nextTurn(state);
  return {
    success: true,
    action: 'disengage',
    actor: state.playerName,
    narrative: 'You move carefully. Opportunity attacks will not trigger against you.',
    state,
  };
}

/**
 * Player takes the Dash action. Double movement for one turn.
 */
export function playerDash(state) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.', state };
  }
  state.log.push({
    round: state.round,
    actor: state.playerName,
    action: 'dash',
    result: 'success',
    narrative: `${state.playerName} dashes, doubling movement speed.`,
  });
  nextTurn(state);
  return {
    success: true,
    action: 'dash',
    actor: state.playerName,
    narrative: 'You break into a sprint. Your movement is doubled this turn.',
    state,
  };
}

/**
 * Player takes the Help action. Grant advantage to an ally's next attack against a target.
 */
export function playerHelp(state, targetId) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.' };
  }
  const target = state.enemies.find(e => e.id === targetId && !e.defeated);
  if (!target) return { success: false, narrative: 'That target is not available.' };

  // Grant advantage to the next ally who attacks this enemy
  state._helpTargetId = targetId;

  state.log.push({
    round: state.round,
    actor: state.playerName,
    action: 'help',
    target: target.name,
    result: 'success',
    narrative: `${state.playerName} distracts ${target.name}, granting advantage to the next ally's attack.`,
  });
  return {
    success: true,
    action: 'help',
    actor: state.playerName,
    target: target.name,
    narrative: `You distract ${target.name}. The next ally to attack them gains advantage.`,
  };
}

// ═══════════════════════════════════════════════════════════════
// SPELL CASTING
// ═══════════════════════════════════════════════════════════════

/**
 * Player casts a spell in combat. Consumes a spell slot.
 *
 * @param {Object} state - CombatState
 * @param {Object} spell - { name, level: 0-9, damage: 'XdY+Z', damageType, attackRoll: bool, saveType: 'dex'|'con'|'wis', spellcastingMod: 'int'|'wis'|'cha' }
 * @param {string} targetId - Enemy ID to target
 * @returns {Object} CombatResult
 */
export function playerCastSpell(state, spell, targetId) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.' };
  }

  const playerEntry = state.initiativeOrder.find(e => e.type === 'player');
  if (!playerEntry) return { success: false, narrative: 'You are not in this combat.' };

  const playerStats = playerEntry.stats || {};
  const target = state.enemies.find(e => e.id === targetId);
  if (!target || target.defeated) {
    return { success: false, narrative: 'That target is not available.' };
  }

  const spellLevel = spell.level || 0;
  const spellcastingAbility = spell.spellcastingMod || 'int';
  const castMod = abilityMod(playerStats[spellcastingAbility] || 10);
  const profBonus = getProficiencyBonus(playerEntry.level || playerStats.level || 1);
  const saveDC = 8 + castMod + profBonus;

  const result = {
    success: true,
    action: 'spell',
    actor: playerEntry.name,
    target: target.name,
    targetId: target.id,
    spell: spell.name,
    spellLevel,
    hit: false,
    critical: false,
    damage: 0,
    damageType: spell.damageType || 'force',
    saveRoll: null,
    saveDC,
    targetHp: { before: target.hp, after: target.hp },
    targetDefeated: false,
    narrative: '',
  };

  if (spell.attackRoll) {
    // Spell attack roll vs AC
    const attackMod = castMod + profBonus;
    const attackRoll = rollD20(attackMod, {});
    const targetAc = target.ac;
    const hit = attackRoll.total >= targetAc && attackRoll.natural !== 1;
    const isCrit = attackRoll.natural === 20;

    result.roll = { d20: attackRoll.natural, modifier: attackMod, total: attackRoll.total };
    result.hit = hit;
    result.critical = isCrit;

    if (hit) {
      const damageParse = parseAndRollDamage(spell.damage || '1d6');
      let spellDamage = damageParse.total;
      if (isCrit) {
        const critParse = parseAndRollDamage(spell.damage || '1d6');
        spellDamage = critParse.rolls.reduce((a, b) => a + b, 0) * 2;
      }
      result.damage = spellDamage;
      target.hp -= spellDamage;
      result.narrative = `${spell.name} hits! (${attackRoll.total} vs AC) — ${spellDamage} ${result.damageType} damage.`;
    } else if (attackRoll.natural === 1) {
      result.narrative = `${spell.name} fizzles! Critical miss.`;
    } else {
      result.narrative = `${spell.name} misses ${target.name}. (${attackRoll.total} vs AC)`;
    }
  } else {
    // Saving throw spell
    const saveType = spell.saveType || 'dex';
    const targetSaveBonus = Math.floor(target.cr || 0); // Rough estimate
    const saveRoll = Dice.d20().result + targetSaveBonus;
    const passed = saveRoll >= saveDC;
    result.saveRoll = { d20: saveRoll - targetSaveBonus, modifier: targetSaveBonus, total: saveRoll, type: saveType, dc: saveDC, passed };

    const damageParse = parseAndRollDamage(spell.damage || '1d6');
    const fullDamage = damageParse.total;
    const spellDamage = passed ? Math.floor(fullDamage / 2) : fullDamage;
    result.damage = spellDamage;
    result.hit = true; // Save spells always "hit" but may do half damage
    target.hp -= spellDamage;

    if (passed) {
      result.narrative = `${target.name} saves (${saveRoll} vs DC ${saveDC}). ${spell.name} deals half damage: ${spellDamage} ${result.damageType}.`;
    } else {
      result.narrative = `${target.name} fails the save (${saveRoll} vs DC ${saveDC}). ${spell.name} deals ${spellDamage} ${result.damageType} damage!`;
    }
  }

  // Enemy defeated
  if (target.hp <= 0) {
    target.hp = 0;
    target.defeated = true;
    result.targetDefeated = true;
    result.narrative += ` ${target.name} is defeated!`;
    const ioEntry = state.initiativeOrder.find(e => e.id === target.id);
    if (ioEntry) { ioEntry.isDown = true; ioEntry.hp = 0; }
  }

  result.targetHp.after = target.hp;

  // Track spell slot usage (caller should manage this, but we note it)
  state.log.push({
    round: state.round,
    actor: playerEntry.name,
    action: 'spell',
    spell: spell.name,
    target: target.name,
    roll: result.roll?.d20 || result.saveRoll?.d20,
    result: result.critical ? 'crit' : result.hit ? 'hit' : 'miss',
    damage: result.damage,
    narrative: result.narrative,
  });

  return result;
}

// ═══════════════════════════════════════════════════════════════
// ITEM USE
// ═══════════════════════════════════════════════════════════════

/**
 * Player uses a consumable item in combat.
 *
 * @param {Object} state - CombatState
 * @param {Object} item - { name, type: 'consumable', stats: { healing: 15, damage: 5 } }
 * @returns {Object} CombatResult
 */
export function playerUseItem(state, item) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.' };
  }

  const result = {
    success: true,
    action: 'item',
    actor: state.playerName,
    item: item.name,
    damage: item.stats?.damage || 0,
    healing: item.stats?.healing || 0,
    narrative: '',
  };

  if (item.stats?.healing) {
    const healed = item.stats.healing;
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + healed);
    const playerEntry = state.initiativeOrder.find(e => e.type === 'player');
    if (playerEntry) playerEntry.hp = state.playerHp;
    result.healing = healed;
    result.narrative = `You use ${item.name} and recover ${healed} HP. (${state.playerHp}/${state.playerMaxHp})`;
  }

  if (item.stats?.damage) {
    // Damage-dealing item (bomb, poison coating, etc.)
    const target = state.enemies.find(e => !e.defeated);
    if (target) {
      target.hp -= item.stats.damage;
      result.damage = item.stats.damage;
      result.target = target.name;
      result.narrative += ` ${item.name} deals ${item.stats.damage} damage to ${target.name}.`;
      if (target.hp <= 0) {
        target.hp = 0;
        target.defeated = true;
        result.targetDefeated = true;
        result.narrative += ` ${target.name} is defeated!`;
        const ioEntry = state.initiativeOrder.find(e => e.id === target.id);
        if (ioEntry) { ioEntry.isDown = true; ioEntry.hp = 0; }
      }
    } else {
      result.narrative = `You use ${item.name}, but there are no targets.`;
    }
  }

  if (!result.narrative) {
    result.narrative = `You use ${item.name}.`;
  }

  state.log.push({
    round: state.round,
    actor: state.playerName,
    action: 'item',
    item: item.name,
    result: 'success',
    healing: result.healing,
    damage: result.damage,
    narrative: result.narrative,
  });

  return result;
}

// ═══════════════════════════════════════════════════════════════
// MONSTER AI
// ═══════════════════════════════════════════════════════════════

/**
 * Monsters classified as "mindless" — always attack nearest, no tactical thought.
 */
const MINDLESS_MONSTERS = new Set([
  'skeleton', 'zombie', 'golem_stone', 'gelatinous_cube',
]);

function isMindless(name) {
  return MINDLESS_MONSTERS.has(name?.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
}

/**
 * Execute the current monster's turn using AI priorities.
 * Modifies state and returns a CombatResult.
 */
export function executeMonsterTurn(state) {
  if (!state.active) return { state, narrative: '' };
  const current = getCurrentCombatant(state);
  if (!current || current.type !== 'enemy') return { state, narrative: '' };

  // Find the actual enemy object
  const enemy = state.enemies.find(e => e.id === current.id);
  if (!enemy || enemy.defeated) {
    nextTurn(state);
    return { state, narrative: '' };
  }

  const result = {
    success: true,
    action: 'attack',
    actor: enemy.name,
    target: null,
    targetId: null,
    roll: null,
    hit: false,
    critical: false,
    fumble: false,
    damage: 0,
    damageType: enemy.damageType || 'piercing',
    targetHp: { before: 0, after: 0 },
    narrative: '',
  };

  // --- AI Priority 1: Wounded creature may flee ---
  const hpPercent = enemy.hp / enemy.maxHp;
  if (hpPercent < 0.3 && !isMindless(enemy.name)) {
    const fleeChance = enemy.cr >= 5 ? 0.1 : 0.2; // Bosses less likely to flee
    if (Math.random() < fleeChance) {
      result.action = 'flee';
      enemy.defeated = true;
      // Check for opportunity attack from player
      const playerEntry = state.initiativeOrder.find(e => e.type === 'player' && !e.isDown);
      if (playerEntry) {
        // Player gets an opportunity attack as the monster flees
        result.narrative = `${enemy.name} attempts to flee!`;
      }
      const ioEntry = state.initiativeOrder.find(e => e.id === enemy.id);
      if (ioEntry) { ioEntry.isDown = true; ioEntry.hp = 0; }
      result.narrative = `${enemy.name} turns and flees, disappearing from combat!`;

      state.log.push({
        round: state.round,
        actor: enemy.name,
        action: 'flee',
        target: null,
        result: 'flee',
        damage: 0,
        narrative: result.narrative,
      });

      nextTurn(state);
      return { ...result, state };
    }
  }

  // --- AI Priority 3-6: Select target ---
  let targetEntry = null;

  // Boss monsters (CR 5+): target biggest threat
  if (enemy.cr >= 5) {
    // Find highest-damage ally (player usually)
    const threats = state.initiativeOrder.filter(e =>
      (e.type === 'player' || e.type === 'ally') && !e.isDown && e.hp > 0
    );
    if (threats.length > 0) {
      // Player is usually the biggest threat
      targetEntry = threats.find(e => e.type === 'player') || threats[0];
    }
  }

  // If player is defending and monster isn't a boss: 30% chance to switch to another target
  if (!targetEntry || (state.options.defending && enemy.cr < 5 && Math.random() < 0.3)) {
    const aliveAllies = state.initiativeOrder.filter(e =>
      (e.type === 'player' || e.type === 'ally') && !e.isDown && e.hp > 0
    );
    if (aliveAllies.length > 0) {
      // Attack lowest-AC target (mindless always attacks nearest = player)
      if (isMindless(enemy.name)) {
        targetEntry = aliveAllies.find(e => e.type === 'player') || aliveAllies[0];
      } else {
        targetEntry = aliveAllies.reduce((lowest, e) =>
          e.ac < lowest.ac ? e : lowest, aliveAllies[0]
        );
      }
    }
  }

  if (!targetEntry) {
    // No valid targets — should not happen if combat is active
    result.narrative = `${enemy.name} looks around but has no targets.`;
    return result;
  }

  result.target = targetEntry.name;
  result.targetId = targetEntry.id;
  result.targetHp.before = targetEntry.hp;
  result.targetHp.after = targetEntry.hp;

  // --- Execute the attack ---
  let attackBonus = enemy.attackBonus;
  let disadvantage = false;
  let advantage = false;

  // Dodge: attacks have disadvantage
  if (state.options.dodging && targetEntry.type === 'player') {
    disadvantage = true;
  }
  // Sap (from weapon mastery): enemy has disadvantage on next attack
  if (enemy.sapped) {
    disadvantage = true;
    enemy.sapped = false;
  }
  // Prone: melee attacks have advantage
  if (targetEntry.prone) {
    advantage = true;
  }

  const targetAc = targetEntry.ac + (targetEntry.type === 'player' && state.options.defending ? 2 : 0);
  const attackRoll = rollD20(attackBonus, { advantage, disadvantage });

  result.roll = { d20: attackRoll.natural, modifier: attackBonus, total: attackRoll.total };
  result.hit = attackRoll.total >= targetAc && attackRoll.natural !== 1;
  result.critical = attackRoll.natural === 20;
  result.fumble = attackRoll.natural === 1;

  if (result.fumble) {
    result.damage = 0;
    result.narrative = `${enemy.name} fumbles the attack!`;
  } else if (result.critical) {
    // Double dice damage
    const damageParse = parseAndRollDamage(enemy.damage);
    result.damage = damageParse.rolls.reduce((a, b) => a + b, 0) * 2 + damageParse.modifier;
    result.narrative = `${enemy.name} lands a critical hit on ${targetEntry.name}! (${attackRoll.total} vs AC ${targetAc}) — ${result.damage} ${result.damageType} damage.`;
  } else if (result.hit) {
    const damageParse = parseAndRollDamage(enemy.damage);
    result.damage = damageParse.total;
    result.narrative = `${enemy.name} hits ${targetEntry.name}! (${attackRoll.total} vs AC ${targetAc}) — ${result.damage} ${result.damageType} damage.`;
  } else {
    result.damage = 0;
    result.narrative = `${enemy.name} misses ${targetEntry.name}. (${attackRoll.total} vs AC ${targetAc})`;
  }

  // Apply damage; equipment resistances halve matching damage against the player.
  if (result.damage > 0) {
    if (targetEntry.type === 'player') {
      if (state.playerResistances?.includes(result.damageType)) {
        result.damage = Math.floor(result.damage / 2);
        result.resisted = true;
        result.narrative += ` Resistance halves the damage to ${result.damage}.`;
      }
      state.playerHp = Math.max(0, state.playerHp - result.damage);
      targetEntry.hp = state.playerHp;
    } else {
      targetEntry.hp = Math.max(0, targetEntry.hp - result.damage);
    }
  }

  result.targetHp.after = targetEntry.hp;

  // Check if target is down
  if (targetEntry.hp <= 0) {
    targetEntry.isDown = true;
    result.targetDown = true;
    result.narrative += ` ${targetEntry.name} falls!`;

    if (targetEntry.type === 'player') {
      result.narrative += ' Death saving throws begin.';
    }
  }

  // Log
  state.log.push({
    round: state.round,
    actor: enemy.name,
    action: result.action,
    target: targetEntry.name,
    roll: attackRoll.natural,
    total: attackRoll.total,
    result: result.fumble ? 'fumble' : result.critical ? 'crit' : result.hit ? 'hit' : 'miss',
    damage: result.damage,
    narrative: result.narrative,
  });

  nextTurn(state);
  return { ...result, state };
}

// ═══════════════════════════════════════════════════════════════
// COMBAT RESOLUTION
// ═══════════════════════════════════════════════════════════════

/**
 * Check if combat has ended.
 * @returns {'victory' | 'defeat' | 'flee' | null}
 */
export function checkCombatEnd(state) {
  // Evaluate the conditions before the active flag: nextTurn() checks the end
  // itself, so a caller that checks again must still see the result.
  const allEnemiesDown = state.enemies.every(e => e.defeated || e.hp <= 0);
  if (allEnemiesDown) {
    state.active = false;
    return 'victory';
  }

  // Check if player is down
  if (state.playerHp <= 0) {
    state.active = false;
    return 'defeat';
  }

  // Check if player fled
  if (state._fled) {
    state.active = false;
    return 'flee';
  }

  if (!state.active) return null;
  return null;
}

/**
 * Get XP, gold, and loot from defeated enemies.
 */
export function getCombatRewards(state) {
  const rewards = {
    xp: 0,
    gold: 0,
    items: [],
  };

  const xpByCr = { 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000 };

  const defeatedEnemies = state.enemies.filter(e => e.defeated || e.hp <= 0);

  for (const enemy of defeatedEnemies) {
    // XP based on CR
    const xp = xpByCr[enemy.cr] || Math.floor(enemy.cr * 200);
    rewards.xp += xp;

    // Gold: random based on CR
    const goldMultiplier = enemy.cr >= 10 ? 5 : enemy.cr >= 5 ? 3 : 1;
    const goldRoll = Dice.d6().result * Dice.d6().result * goldMultiplier * 2;
    rewards.gold += goldRoll;

    // Loot item chance (35% base, higher for boss monsters)
    const lootChance = enemy.cr >= 5 ? 0.7 : 0.35;
    if (Math.random() < lootChance) {
      // Determine loot rarity based on CR
      let rarity = 'common';
      if (enemy.cr >= 15) rarity = 'epic';
      else if (enemy.cr >= 8) rarity = 'rare';
      else if (enemy.cr >= 3) rarity = 'uncommon';

      const lootRarity = rarity === 'epic' ? 'very rare' : rarity;
      rewards.items.push(generateItem({
        rarity: lootRarity,
        level: Math.max(1, Math.floor((enemy.cr || 1) * 2)),
        cursed: Math.random() < 0.12,
      }));
    }
  }

  return rewards;
}

/**
 * Player attempts to flee combat.
 * DC 15 Dexterity check. On failure, enemy gets an opportunity attack.
 */
export function attemptFlee(state) {
  if (!state.active || !isPlayerTurn(state)) {
    return { success: false, narrative: 'It is not your turn.', state };
  }

  const playerEntry = state.initiativeOrder.find(e => e.type === 'player');
  if (!playerEntry) return { success: false, narrative: 'You are not in this combat.', state };

  const dexMod = abilityMod(playerEntry.stats?.dex || 10);
  const fleeRoll = Dice.d20().result;
  const total = fleeRoll + dexMod;
  const dc = 15;
  const success = total >= dc;

  const result = {
    success,
    action: 'flee',
    actor: playerEntry.name,
    roll: { d20: fleeRoll, modifier: dexMod, total, dc },
    narrative: '',
    opportunityAttack: null,
  };

  if (success) {
    state._fled = true;
    state.active = false;
    result.narrative = `You break away and escape! (${total} vs DC ${dc})`;
  } else {
    result.narrative = `You fail to escape! (${total} vs DC ${dc})`;
    // Disengage prevents opportunity attack
    if (!state._disengageActive) {
      // Nearest enemy gets an opportunity attack
      const activeEnemies = state.enemies.filter(e => !e.defeated);
      if (activeEnemies.length > 0) {
        const attacker = activeEnemies[0];
        const opAtk = opportunityAttack(attacker, state);
        result.opportunityAttack = opAtk;
        result.narrative += ` ${opAtk.narrative}`;
        if (opAtk.hit) {
          let opDamage = opAtk.damage;
          if (state.playerResistances?.includes(opAtk.damageType || attacker.damageType)) {
            opDamage = Math.floor(opDamage / 2);
            result.narrative += ` Resistance halves the opportunity attack to ${opDamage}.`;
          }
          state.playerHp = Math.max(0, state.playerHp - opDamage);
          playerEntry.hp = state.playerHp;
          if (state.playerHp <= 0) {
            playerEntry.isDown = true;
            state.active = false;
            result.narrative += ' You collapse from the attack! Death saving throws begin.';
            result.targetDown = true;
          }
        }
      }
    }
  }

  state.log.push({
    round: state.round,
    actor: playerEntry.name,
    action: 'flee',
    roll: fleeRoll,
    result: success ? 'success' : 'fail',
    narrative: result.narrative,
  });

  if (!success && state.active) nextTurn(state);
  return { ...result, state };
}

// ═══════════════════════════════════════════════════════════════
// DISPLAY HELPERS
// ═══════════════════════════════════════════════════════════════

/**
 * Human-readable combat status string.
 */
export function formatCombatStatus(state) {
  if (!state.active) return 'Combat has ended.';

  const current = getCurrentCombatant(state);
  if (!current) return 'No combatants remaining.';

  const lines = [];
  lines.push(`=== Round ${state.round} ===`);
  lines.push(`Current turn: ${current.name} (${current.type})`);
  lines.push('');

  // Player status
  const playerEntry = state.initiativeOrder.find(e => e.type === 'player');
  if (playerEntry) {
    const hpBar = `${state.playerHp}/${state.playerMaxHp}`;
    const defStatus = state.options.defending ? ' [DEFENDING]' : '';
    const dodgeStatus = state.options.dodging ? ' [DODGING]' : '';
    lines.push(`You: ${state.playerName} | HP: ${hpBar} | AC: ${state.playerAC}${defStatus}${dodgeStatus}`);
  }

  // Allies
  const allies = state.initiativeOrder.filter(e => e.type === 'ally');
  for (const ally of allies) {
    const hpBar = `${ally.hp}/${ally.maxHp}`;
    const status = ally.isDown ? ' [DOWN]' : '';
    lines.push(`Ally: ${ally.name} | HP: ${hpBar} | AC: ${ally.ac}${status}`);
  }

  lines.push('');

  // Enemies
  const enemies = state.enemies;
  for (const enemy of enemies) {
    const hpBar = `${enemy.hp}/${enemy.maxHp}`;
    const status = enemy.defeated ? ' [DEFEATED]' : enemy.prone ? ' [PRONE]' : enemy.sapped ? ' [SAPPED]' : '';
    const hpPercent = Math.round((enemy.hp / enemy.maxHp) * 100);
    const healthDesc = hpPercent > 75 ? 'healthy' : hpPercent > 50 ? 'wounded' : hpPercent > 25 ? 'bloodied' : 'near death';
    lines.push(`${enemy.name} (CR ${enemy.cr}) | HP: ${hpBar} | AC: ${enemy.ac} | ${healthDesc}${status}`);
  }

  return lines.join('\n');
}

/**
 * Compact combat summary for AI context injection.
 * Provides the mechanical facts without formatting fluff.
 */
export function getCombatSummary(state) {
  if (!state.active) {
    const endResult = checkCombatEnd(state) || 'ended';
    return `COMBAT ${endResult.toUpperCase()} — Round ${state.round}. ${state.enemies.filter(e => e.defeated).length} enemies defeated. Player HP: ${state.playerHp}/${state.playerMaxHp}.`;
  }

  const current = getCurrentCombatant(state);
  const aliveEnemies = state.enemies.filter(e => !e.defeated);
  const defeatedEnemies = state.enemies.filter(e => e.defeated);

  let summary = `COMBAT ACTIVE — Round ${state.round}, Turn: ${current?.name || 'none'}. `;
  summary += `Player (${state.playerName}): ${state.playerHp}/${state.playerMaxHp} HP, AC ${state.playerAC}. `;

  if (state.options.defending) summary += 'Defending. ';
  if (state.options.dodging) summary += 'Dodging. ';

  summary += `Enemies alive (${aliveEnemies.length}): `;
  summary += aliveEnemies.map(e => `${e.name} (${e.hp}/${e.maxHp} HP, AC ${e.ac})`).join(', ') || 'none';

  if (defeatedEnemies.length > 0) {
    summary += `. Defeated: ${defeatedEnemies.map(e => e.name).join(', ')}`;
  }

  summary += `. Context: ${state.context.location}, ${state.context.weather}, ${state.context.lighting}.`;

  return summary;
}
