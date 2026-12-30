// Telegraphed Enemy Intents + Counterplay Interrupts, Mook Squad Overflow Kills,
// Dynamic Combat Objectives, Clean Flee Campaign Loss, and Mighty Deed / Stunt Die.

export const TELEGRAPHED_INTENTS = [
  { kind: 'windup_heavy', icon: '🪓', label: 'Heavy Overhead Cleave [Engaged]', counterplay: ['push', 'sap', 'topple'] },
  { kind: 'sound_alarm', icon: '🔔', label: 'Sound Alarm Bell (2-tick -> Reinforcements)', counterplay: ['topple', 'disarm', 'push'] },
  { kind: 'ignite_zone', icon: '🔥', label: 'Ignite Hazard Surface', counterplay: ['push', 'topple'] },
  { kind: 'channel_hex', icon: '🌀', label: 'Channel Hex Ward', counterplay: ['topple', 'sap'] },
  { kind: 'flank_strike', icon: '⚔', label: 'Flanking Strike', counterplay: ['sap', 'slow'] },
];

export function generateTelegraphedIntent(enemy = {}, round = 1, zones = {}) {
  const hasHazard = Object.values(zones || {}).some(z => z?.surface === 'oil' || z?.surface === 'poison');
  if (hasHazard && round % 2 === 0) return TELEGRAPHED_INTENTS[2];
  if (enemy.role === 'scout' || /lookout|runner|sentry/i.test(enemy.name || '')) return TELEGRAPHED_INTENTS[1];
  if (enemy.role === 'caster' || /mage|curate|hex|cultist/i.test(enemy.name || '')) return TELEGRAPHED_INTENTS[3];
  return round % 2 === 1 ? TELEGRAPHED_INTENTS[0] : TELEGRAPHED_INTENTS[4];
}

export function checkIntentDisruption(enemy = {}, disruptionKind = '') {
  const kind = String(disruptionKind || '').toLowerCase();
  const intentKind = enemy.telegraphedIntent?.kind || '';
  if (!intentKind) return { enemy, disrupted: false, note: '' };

  if (kind === 'push' && (intentKind === 'windup_heavy' || intentKind === 'ignite_zone')) {
    return {
      enemy: { ...enemy, intentDisrupted: true, telegraphedIntent: { ...enemy.telegraphedIntent, disrupted: true } },
      disrupted: true,
      note: `Cancelled ${enemy.name}'s ${enemy.telegraphedIntent.label}!`,
    };
  }
  if (kind === 'topple' && (intentKind === 'channel_hex' || intentKind === 'sound_alarm' || intentKind === 'windup_heavy')) {
    return {
      enemy: { ...enemy, intentDisrupted: true, telegraphedIntent: { ...enemy.telegraphedIntent, disrupted: true } },
      disrupted: true,
      note: `Interrupted ${enemy.name}'s ${enemy.telegraphedIntent.label}!`,
    };
  }
  if (kind === 'sap' && (intentKind === 'windup_heavy' || intentKind === 'flank_strike')) {
    return {
      enemy: { ...enemy, sapped: true },
      disrupted: true,
      note: `Blunted ${enemy.name}'s upcoming strike!`,
    };
  }
  return { enemy, disrupted: false, note: '' };
}

export function applyMookOverflowDamage(enemies = [], targetId = '', damage = 0) {
  const list = enemies.map(e => ({ ...e }));
  const idx = list.findIndex(e => e.id === targetId);
  if (idx < 0 || damage <= 0) return { enemies: list, defeatedIds: [] };
  const primary = list[idx];
  const squadId = primary.mookSquadId;
  const defeatedIds = [];
  let remaining = Math.round(damage);

  const hitOne = (unit) => {
    const dealt = Math.min(unit.hp, remaining);
    unit.hp = Math.max(0, unit.hp - dealt);
    remaining -= dealt;
    if (unit.hp <= 0) {
      unit.defeated = true;
      defeatedIds.push(unit.id);
    }
  };

  hitOne(primary);
  if (remaining > 0 && squadId) {
    for (const unit of list) {
      if (remaining <= 0) break;
      if (unit.id !== primary.id && unit.mookSquadId === squadId && !unit.defeated && unit.hp > 0) {
        hitOne(unit);
      }
    }
  }
  return { enemies: list, defeatedIds };
}

export function tickCombatObjective(objective = null, delta = 1) {
  if (!objective) return null;
  const max = Math.max(1, Number(objective.max) || 4);
  const progress = Math.max(0, Math.min(max, (Number(objective.progress) || 0) + (Number(delta) || 0)));
  return { ...objective, progress, max, completed: progress >= max };
}

export function resolveCleanFlee(state = {}) {
  const clocks = (state.worldClocks || []).slice();
  let campaignLoss = 'Forfeited encounter claim and left the field to your foes.';
  let tickedClockId = null;
  const openClock = clocks.find(c => (c.progress || 0) < (c.max || 6));
  if (openClock) {
    tickedClockId = openClock.id;
    campaignLoss = `Campaign Loss: escaped cleanly, advancing "${openClock.name}" (+1 segment).`;
  }
  return {
    escaped: true,
    tickedClockId,
    dreadDelta: 1,
    campaignLoss,
  };
}

export function rollStuntDeed(command = '', level = 1, random = Math.random) {
  const cmd = String(command || '').toLowerCase();
  const isStunt = /\b(kick|slam|shove|trip|disarm|knock|topple|blind|throw|hurl|crate|barrel|oil|conduit|lantern|chandelier|ledge)\b/.test(cmd);
  if (!isStunt) return null;
  const dieSize = level >= 7 ? 8 : level >= 4 ? 6 : 4;
  const roll = Math.floor(random() * dieSize) + 1;
  const succeeded = roll >= 3;
  const effect = /disarm|knock .* away/.test(cmd) ? 'disarm'
    : /oil|fire|conduit|lantern|barrel|crate/.test(cmd) ? 'zone_hazard'
      : /trip|knees|legs/.test(cmd) ? 'prone'
        : 'forced_slam';
  return {
    die: `d${dieSize}`,
    roll,
    succeeded,
    effect,
    note: succeeded
      ? `Mighty Deed (${roll}/d${dieSize}): ${effect.replace('_', ' ')} triggers!`
      : `Mighty Deed (${roll}/d${dieSize}): stunt falls short.`,
  };
}
