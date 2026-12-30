// Runtime schema validation & clamping chokepoint for all LLM deltas and external state mutations.

const ALLOWED_WEATHERS = new Set(['clear', 'rain', 'storm', 'fog', 'snow', 'overcast']);
const ALLOWED_TIMES = new Set(['morning', 'afternoon', 'evening', 'night']);
const ALLOWED_SCENES = new Set(['exploration', 'combat', 'dialogue', 'downtime']);
const ALLOWED_ENVS = new Set(['world', 'town', 'cave', 'scifi']);
const ALLOWED_MOODS = new Set(['epic', 'grim', 'lighthearted', 'tense', 'mysterious', 'heroic']);
const ALLOWED_RARITIES = new Set(['common', 'uncommon', 'rare', 'very rare', 'legendary']);
const ALLOWED_RESOURCES = new Set(['gold', 'rations', 'torches', 'ammo', 'components']);
const ALLOWED_OFFER_STATUSES = new Set(['heard', 'offered', 'accepted', 'fulfilled', 'paid', 'declined', 'expired']);

function sanitizeOffer(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const title = clipString(raw.title || raw.name, 90);
  const id = clipString(raw.id, 64);
  if (!title && !id) return null;
  const status = clipString(raw.status, 16).toLowerCase();
  return {
    ...(id ? { id } : {}),
    title: title || id,
    payer: clipString(raw.payer, 60),
    terms: clipString(raw.terms || raw.detail, 160),
    rewardGold: clampInt(raw.rewardGold ?? raw.reward, 0, 5000, 0) ?? 0,
    advanceGold: clampInt(raw.advanceGold ?? raw.advance, 0, 1000, 0) ?? 0,
    status: ALLOWED_OFFER_STATUSES.has(status) ? status : 'offered',
    location: clipString(raw.location, 60),
  };
}

function clipString(val, max = 120) {
  if (val === undefined || val === null) return '';
  return String(val).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function clampInt(val, min, max, fallback = null) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeChoice(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const label = clipString(raw.label || raw.command, 72);
  const command = clipString(raw.command || raw.label, 160);
  if (!label || !command) return null;
  const out = {
    icon: clipString(raw.icon, 4),
    label,
    command,
    check: clipString(raw.check, 32).toLowerCase().replace(/\s+/g, '_'),
  };
  const dc = clampInt(raw.dc, 5, 25, null);
  if (dc !== null) out.dc = dc;
  const pos = clipString(raw.position, 16).toLowerCase();
  if (['controlled', 'risky', 'desperate'].includes(pos)) out.position = pos;
  const eff = clipString(raw.effect, 16).toLowerCase();
  if (['limited', 'standard', 'great'].includes(eff)) out.effect = eff;
  const adv = clipString(raw.advantage, 16).toLowerCase();
  if (['advantage', 'disadvantage', 'normal'].includes(adv)) out.advantage = adv;
  return out;
}

function sanitizeBounded(val, depth = 0) {
  if (val === null || typeof val === 'boolean') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') return clipString(val, 240);
  if (depth >= 2) return undefined;
  if (Array.isArray(val)) {
    return val.slice(0, 8).map(item => sanitizeBounded(item, depth + 1)).filter(v => v !== undefined);
  }
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val).slice(0, 12)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const cleanVal = sanitizeBounded(v, depth + 1);
      if (cleanVal !== undefined) out[clipString(k, 40)] = cleanVal;
    }
    return out;
  }
  return undefined;
}

export function sanitizeStateDelta(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};

  if (typeof raw.location === 'string' && clipString(raw.location, 60)) {
    clean.location = clipString(raw.location, 60);
  }
  const weather = clipString(raw.weather, 20).toLowerCase();
  if (ALLOWED_WEATHERS.has(weather)) clean.weather = weather;

  const timeOfDay = clipString(raw.timeOfDay, 20).toLowerCase();
  if (ALLOWED_TIMES.has(timeOfDay)) clean.timeOfDay = timeOfDay;

  const sceneType = clipString(raw.sceneType, 20).toLowerCase();
  if (ALLOWED_SCENES.has(sceneType)) clean.sceneType = sceneType;

  const mood = clipString(raw.mood || raw.narrativeMood, 24).toLowerCase();
  if (ALLOWED_MOODS.has(mood)) clean.mood = mood;

  const act = clampInt(raw.act, 1, 3, null);
  if (act !== null) clean.act = act;

  if (Array.isArray(raw.choices)) {
    const valid = raw.choices.map(sanitizeChoice).filter(Boolean).slice(0, 4);
    if (valid.length > 0) clean.choices = valid;
  }

  if (typeof raw.characterForm === 'string') {
    clean.characterForm = clipString(raw.characterForm, 60);
  }
  if (typeof raw.characterAppearance === 'string') {
    clean.characterAppearance = clipString(raw.characterAppearance, 260);
  }
  if (typeof raw.imageTags === 'string' && clipString(raw.imageTags, 280)) {
    clean.imageTags = clipString(raw.imageTags, 280);
  }
  if (typeof raw.imageMode === 'string') {
    const mode = raw.imageMode.trim().toLowerCase();
    if (['default', 'feral', 'duo', 'scifi'].includes(mode)) clean.imageMode = mode;
  }
  if (typeof raw.imageChanged === 'boolean') {
    clean.imageChanged = raw.imageChanged;
  }
  if (typeof raw.imageNegTags === 'string' && clipString(raw.imageNegTags, 160)) {
    clean.imageNegTags = clipString(raw.imageNegTags, 160);
  }

  if (typeof raw.dayBreak === 'boolean') clean.dayBreak = raw.dayBreak;
  if (typeof raw.endGame === 'boolean') clean.endGame = raw.endGame;

  const xp = clampInt(raw.xp, 0, 500, null);
  if (xp !== null && xp > 0) clean.xp = xp;

  const enemyDamage = clampInt(raw.enemyDamage, 0, 200, null);
  if (enemyDamage !== null && enemyDamage > 0) clean.enemyDamage = enemyDamage;

  const playerDamage = clampInt(raw.playerDamage, 0, 30, null);
  if (playerDamage !== null && playerDamage > 0) clean.playerDamage = playerDamage;

  if (raw.sceneBlocks && typeof raw.sceneBlocks === 'object' && !Array.isArray(raw.sceneBlocks)) {
    const place = clipString(raw.sceneBlocks.place, 120);
    const weather = clipString(raw.sceneBlocks.weather, 120);
    const event = clipString(raw.sceneBlocks.event, 200);
    if (place || weather || event) clean.sceneBlocks = { place, weather, event };
  }

  const corruptionDelta = clampInt(raw.corruptionDelta, -2, 3, null);
  if (corruptionDelta !== null && corruptionDelta !== 0) clean.corruptionDelta = corruptionDelta;

  const churchNotorietyDelta = clampInt(raw.churchNotorietyDelta, -2, 3, null);
  if (churchNotorietyDelta !== null && churchNotorietyDelta !== 0) clean.churchNotorietyDelta = churchNotorietyDelta;

  if (raw.threatStage === true) clean.threatStage = true;
  if (raw.combatEnd === true) clean.combatEnd = true;

  if (raw.strain && typeof raw.strain === 'object') {
    const track = clipString(raw.strain.track || raw.strain.kind, 24).toLowerCase();
    const delta = clampInt(raw.strain.delta ?? raw.strain.amount, -3, 4, null);
    if (['body', 'mind', 'hex', 'standing'].includes(track) && delta !== null && delta !== 0) {
      clean.strain = { track, delta, reason: clipString(raw.strain.reason, 80) };
    }
  }

  if (raw.hp !== undefined && raw.hp !== null && raw.hp !== '') {
    const h = clampInt(raw.hp, -500, 500, 0);
    if (h !== 0) clean.hp = h;
  }
  if (raw.gold !== undefined && raw.gold !== null && raw.gold !== '') {
    const g = clampInt(raw.gold, -500, 500, 0);
    if (g !== 0) clean.gold = g;
  }
  if (raw.sparkDelta !== undefined && raw.sparkDelta !== null && raw.sparkDelta !== '') {
    const sd = clampInt(raw.sparkDelta, -3, 3, 0);
    if (sd !== 0) clean.sparkDelta = sd;
  }
  if (raw.dreadDelta !== undefined && raw.dreadDelta !== null && raw.dreadDelta !== '') {
    const dd = clampInt(raw.dreadDelta, -5, 5, 0);
    if (dd !== 0) clean.dreadDelta = dd;
  }

  if (Array.isArray(raw.rumors)) {
    const rumors = raw.rumors
      .filter(r => r && typeof r === 'object' && clipString(r.name, 60))
      .slice(0, 3)
      .map(r => {
        const env = clipString(r.environment, 16).toLowerCase();
        return {
          name: clipString(r.name, 60),
          summary: clipString(r.summary, 180),
          environment: ALLOWED_ENVS.has(env) ? env : null,
        };
      });
    if (rumors.length > 0) clean.rumors = rumors;
  }

  if (raw.clock && typeof raw.clock === 'object' && clipString(raw.clock.id, 60)) {
    clean.clock = {
      id: clipString(raw.clock.id, 60),
      delta: clampInt(raw.clock.delta, 1, 3, 1),
    };
  }

  if (Array.isArray(raw.quests)) {
    clean.quests = raw.quests
      .filter(q => q && typeof q === 'object' && clipString(q.title, 80))
      .slice(0, 3)
      .map(q => ({
        title: clipString(q.title, 80),
        status: ['active', 'completed', 'failed'].includes(q.status) ? q.status : 'active',
        detail: clipString(q.detail, 140),
      }));
  }
  if (raw.offer && typeof raw.offer === 'object') {
    const off = sanitizeOffer(raw.offer);
    if (off) clean.offer = off;
  }
  if (Array.isArray(raw.offers)) {
    const offers = raw.offers.map(sanitizeOffer).filter(Boolean).slice(0, 3);
    if (offers.length > 0) clean.offers = offers;
  }

  if (Array.isArray(raw.npcs)) {
    clean.npcs = raw.npcs
      .filter(n => n && typeof n === 'object' && clipString(n.name, 50))
      .slice(0, 4)
      .map(n => ({ name: clipString(n.name, 50), description: clipString(n.description, 160) }));
  }

  if (raw.npcMemory && typeof raw.npcMemory === 'object' && clipString(raw.npcMemory.name, 50)) {
    const knowledge = clipString(raw.npcMemory.knowledge, 140);
    clean.npcMemory = {
      name: clipString(raw.npcMemory.name, 50),
      relationship: clampInt(raw.npcMemory.relationship, -5, 5, 0),
      ...(knowledge ? { knowledge } : {}),
    };
  }

  if (raw.faction && typeof raw.faction === 'object' && clipString(raw.faction.name, 60)) {
    clean.faction = {
      name: clipString(raw.faction.name, 60),
      delta: clampInt(raw.faction.delta, -4, 4, 0),
    };
  }

  if (raw.loot && typeof raw.loot === 'object' && !Array.isArray(raw.loot)) {
    const rawRarity = clipString(raw.loot.rarity, 20).toLowerCase();
    const rarity = rawRarity === 'epic' ? 'very rare' : rawRarity;
    clean.loot = {
      rarity: ALLOWED_RARITIES.has(rarity) ? rarity : 'common',
      item: clipString(raw.loot.item, 80),
      gold: clampInt(raw.loot.gold, 0, 500, 0) ?? 0,
    };
  }

  if (raw.resource && typeof raw.resource === 'object' && !Array.isArray(raw.resource)) {
    const name = clipString(raw.resource.name, 24).toLowerCase();
    const delta = clampInt(raw.resource.delta, -200, 200, 0);
    if (ALLOWED_RESOURCES.has(name) && delta !== 0) {
      clean.resource = { name, delta };
    }
  }

  if (Array.isArray(raw.items)) {
    const items = raw.items.filter(it => typeof it === 'string').map(it => clipString(it, 80)).filter(Boolean).slice(0, 4);
    if (items.length > 0) clean.items = items;
  }

  if (Array.isArray(raw.flags)) {
    const flags = raw.flags
      .filter(f => f && typeof f === 'object' && clipString(f.key, 48))
      .slice(0, 6)
      .map(f => ({
        key: clipString(f.key, 48),
        value: typeof f.value === 'boolean' || typeof f.value === 'number' ? f.value : clipString(f.value, 120),
      }));
    if (flags.length > 0) clean.flags = flags;
  }

  if (Array.isArray(raw.reputation)) {
    const reps = raw.reputation
      .filter(r => r && typeof r === 'object' && clipString(r.faction, 60))
      .slice(0, 3)
      .map(r => ({ faction: clipString(r.faction, 60), delta: clampInt(r.delta, -5, 5, 0) }));
    if (reps.length > 0) clean.reputation = reps;
  }

  if (Array.isArray(raw.companions)) {
    const comps = raw.companions
      .filter(c => c && typeof c === 'object' && clipString(c.name, 50))
      .slice(0, 3)
      .map(c => ({ name: clipString(c.name, 50), bond: clampInt(c.bond, -3, 5, 0) }));
    if (comps.length > 0) clean.companions = comps;
  }

  if (raw.condition && typeof raw.condition === 'object' && clipString(raw.condition.name, 40)) {
    clean.condition = {
      name: clipString(raw.condition.name, 40),
      add: raw.condition.add !== false,
      duration: clampInt(raw.condition.duration, 1, 10, 2),
    };
  }

  if (raw.grudge && typeof raw.grudge === 'object' && clipString(raw.grudge.name, 50)) {
    clean.grudge = {
      name: clipString(raw.grudge.name, 50),
      scar: clipString(raw.grudge.scar, 80),
      counter: clipString(raw.grudge.counter, 80),
      delta: clampInt(raw.grudge.delta, -4, 4, 0),
    };
  }

  if (raw.progress && typeof raw.progress === 'object' && clipString(raw.progress.id, 60)) {
    clean.progress = {
      id: clipString(raw.progress.id, 60),
      progress: clampInt(raw.progress.progress, 0, 100, 0),
      max: clampInt(raw.progress.max, 1, 100, 10),
    };
  }

  if (raw.vow && typeof raw.vow === 'object' && (clipString(raw.vow.title, 80) || clipString(raw.vow.id, 60))) {
    clean.vow = {
      id: clipString(raw.vow.id, 60),
      title: clipString(raw.vow.title, 80),
      boxes: clampInt(raw.vow.boxes, 1, 4, 2),
    };
  }

  if (raw.npcRefusal && typeof raw.npcRefusal === 'object' && clipString(raw.npcRefusal.npc, 50)) {
    clean.npcRefusal = {
      npc: clipString(raw.npcRefusal.npc, 50),
      topic: clipString(raw.npcRefusal.topic || 'request', 40),
      reason: clipString(raw.npcRefusal.reason, 120),
      requiredLeverage: clipString(raw.npcRefusal.requiredLeverage, 100),
    };
  }

  // Forward remaining bounded scalar/structured engine fields cleanly
  for (const passKey of [
    'crafting', 'deathSaves', 'rest', 'twist', 'achievement', 'roll',
    'conditionTick', 'deathSavesStart', 'stable', 'npcVoice', 'readyAction',
    'downtime', 'downtimeComplete', 'morale', 'socialCombatStart', 'socialCombat',
    'socialCombatEnd', 'loreFragment', 'lorePiece', 'loreComplete', 'trap',
    'trapDetect', 'trapDisarm', 'arcTension', 'arcMilestone', 'playerChoice',
    'choiceConsequence', 'rule', 'companionReaction', 'legacy', 'puzzle', 'beat',
    'nearDeath', 'skillProficiency', 'damageResistance', 'damageVulnerability',
    'damageImmunity', 'concentrationCheck', 'cover', 'feat', 'language',
    'armorType', 'shield', 'concentrating',
  ]) {
    if (raw[passKey] !== undefined) {
      const bounded = sanitizeBounded(raw[passKey]);
      if (bounded !== undefined) clean[passKey] = bounded;
    }
  }

  if (typeof raw.proficiencyBonus === 'number') {
    const pb = clampInt(raw.proficiencyBonus, 2, 6, null);
    if (pb !== null) clean.proficiencyBonus = pb;
  }
  if (typeof raw.exhaustion === 'number') {
    const ex = clampInt(raw.exhaustion, 0, 6, null);
    if (ex !== null) clean.exhaustion = ex;
  }
  if (typeof raw.armorClass === 'number') {
    const ac = clampInt(raw.armorClass, 5, 30, null);
    if (ac !== null) clean.armorClass = ac;
  }
  if (typeof raw.hitDiceSpent === 'number') {
    const hd = clampInt(raw.hitDiceSpent, 1, 5, null);
    if (hd !== null) clean.hitDiceSpent = hd;
  }

  return clean;
}
