import { splitDelimitedReply } from '../../../ai/routing/ai-adapters';
import { parseLooseJson, TAG_RE, stripNarrativeArtifacts } from './artifacts.js';
import { sanitizeStateDelta } from '../schema-gate';
import { parseLegacyBlock } from './legacy.js';

function dedupeUpdates(updates) {
  const seen = new Set();
  return updates.filter(u => {
    const key = JSON.stringify(u);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// --- parseStateBlock ---
export function parseStateBlock(text) {
  const source = String(text || '');
  const delimited = splitDelimitedReply(source);
  let prose = delimited.prose;
  let updates = [];
  let truncated = false;
  let conflict = false;
  const hasCanonical = Boolean(delimited.hasDelimiter);

  if (hasCanonical && delimited.deltaRaw) {
    const parsedDelta = parseLooseJson(delimited.deltaRaw);
    if (parsedDelta) {
      updates.push(...jsonToUpdates(sanitizeStateDelta(parsedDelta)));
    } else {
      truncated = true;
    }
  }

  // 1. A complete fenced JSON state block.
  const fenced = prose.match(/```json\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      const fencedUpdates = jsonToUpdates(sanitizeStateDelta(JSON.parse(fenced[1])));
      if (hasCanonical) {
        if (JSON.stringify(fencedUpdates) !== JSON.stringify(updates)) conflict = true;
      } else {
        updates.push(...fencedUpdates);
      }
    } catch {
      truncated = true;
    }
    prose = prose.replace(/```json[\s\S]*?```/i, '');
  } else {
    // 1b. A fence that never closed: the reply hit the token cap. Salvage the
    // JSON object if its final brace made it, and never show the raw block.
    const openFence = prose.search(/```json/i);
    if (openFence >= 0) {
      truncated = true;
      const raw = prose.slice(openFence).replace(/^```json\s*/i, '');
      const loose = parseLooseJson(raw);
      if (loose && !hasCanonical) updates.push(...jsonToUpdates(sanitizeStateDelta(loose)));
      prose = prose.slice(0, openFence);
    }
  }

  // 2. Legacy <state> block (also used on its own by the tag parser).
  const closedState = prose.match(/<state>([\s\S]*?)<\/state>/i);
  if (closedState) {
    updates.push(...parseLegacyBlock(closedState[1]));
    prose = prose.replace(/<state>[\s\S]*?<\/state>/gi, '');
  } else {
    const openState = prose.search(/<state>/i);
    if (openState >= 0) {
      truncated = true;
      updates.push(...parseLegacyBlock(prose.slice(openState + 7)));
      prose = prose.slice(0, openState);
    }
  }

  // 3. Bare [TAG] lines the model still emits from older story prompts.
  const tagSegments = prose.match(TAG_RE) || [];
  if (tagSegments.length > 0) {
    updates.push(...parseLegacyBlock(tagSegments.join('\n')));
  }

  // 4. A trailing, unfenced JSON object that looks like state.
  if (updates.length === 0) {
    const tail = prose.match(/(\{\s*"(?:location|weather|timeOfDay|sceneType|mood|narrativeMood|choices|characterForm|quests|npcs|items|xp|beat|flags|condition|resource|loot|enemyDamage|rumors|clock|strain|sparkDelta|dreadDelta|grudge|imageTags|imageMode|imageChanged|imageNegTags)"[\s\S]*\})\s*$/i);
    if (tail) {
      try {
        updates.push(...jsonToUpdates(sanitizeStateDelta(JSON.parse(tail[1]))));
        prose = prose.slice(0, tail.index);
      } catch { /* not JSON after all */ }
    }
  }

  return {
    prose: stripNarrativeArtifacts(prose),
    updates: dedupeUpdates(updates),
    truncated,
    ...(conflict ? { conflict: true } : {}),
  };
}

export function jsonToUpdates(json) {
  const updates = [];
  if (!json) return updates;

  if (json.location) updates.push({ type: 'LOCATION', value: json.location });
  if (json.weather) updates.push({ type: 'WEATHER', value: json.weather });
  if (json.timeOfDay) updates.push({ type: 'TIME', value: json.timeOfDay });
  if (json.sceneType) updates.push({ type: 'SCENE_TYPE', value: json.sceneType });
  if (json.mood || json.narrativeMood) updates.push({ type: 'MOOD', value: json.mood || json.narrativeMood });
  if (json.act) {
    const actNum = parseInt(json.act, 10);
    if (actNum >= 1 && actNum <= 3) updates.push({ type: 'ACT', value: actNum });
  }
  if (Array.isArray(json.choices)) updates.push({ type: 'CHOICES', choices: json.choices });
  if (json.imageTags) updates.push({ type: 'IMAGE_TAGS', value: json.imageTags });
  if (json.imageMode || typeof json.imageChanged === 'boolean' || json.imageNegTags) {
    updates.push({
      type: 'IMAGE_META',
      mode: json.imageMode || '',
      changed: typeof json.imageChanged === 'boolean' ? json.imageChanged : undefined,
      negTags: json.imageNegTags || '',
    });
  }
  if (json.characterForm) updates.push({ type: 'CHARACTER_FORM', form: json.characterForm, description: json.characterAppearance || '' });
  if (json.dayBreak) updates.push({ type: 'DAY_BREAK' });
  if (json.endGame) updates.push({ type: 'END_GAME' });

  if (json.xp) updates.push({ type: 'XP', amount: json.xp });
  if (json.puzzle) updates.push({ type: 'PUZZLE', value: json.puzzle });
  if (json.beat) updates.push({ type: 'BEAT', value: json.beat });
  if (json.nearDeath) updates.push({ type: 'NEAR_DEATH', consequence: json.nearDeath });
  if (Number(json.enemyDamage) > 0) updates.push({ type: 'ENEMY_DAMAGE', amount: Math.round(Number(json.enemyDamage)) });
  if (Number(json.playerDamage) > 0) updates.push({ type: 'PLAYER_DAMAGE', amount: Math.round(Number(json.playerDamage)) });
  if (json.sceneBlocks) updates.push({ type: 'SCENE_BLOCKS', value: json.sceneBlocks });
  if (json.corruptionDelta || json.churchNotorietyDelta) {
    updates.push({
      type: 'CORRUPTION',
      delta: Number(json.corruptionDelta) || 0,
      churchNotorietyDelta: Number(json.churchNotorietyDelta) || 0,
    });
  }
  if (json.threatStage) updates.push({ type: 'THREAT_STAGE' });
  if (json.combatEnd) updates.push({ type: 'COMBAT_END' });
  if (Array.isArray(json.rumors)) {
    json.rumors.forEach(r => {
      if (r?.name) updates.push({ type: 'RUMOR', name: r.name, summary: r.summary || '', environment: r.environment || null });
    });
  }
  if (json.clock?.id) {
    updates.push({ type: 'CLOCK_TICK', id: json.clock.id, delta: Number(json.clock.delta) || 1 });
  }
  if (json.strain?.track) {
    updates.push({ type: 'STRAIN', track: json.strain.track, delta: json.strain.delta || 1, reason: json.strain.reason || '' });
  }
  if (json.sparkDelta) updates.push({ type: 'SPARK_DELTA', delta: json.sparkDelta });
  if (json.dreadDelta) updates.push({ type: 'DREAD_DELTA', delta: json.dreadDelta });
  if (json.grudge?.name) updates.push({ type: 'GRUDGE', ...json.grudge });
  const goldDelta = Number(json.gold);
  if (Number.isFinite(goldDelta) && goldDelta !== 0) updates.push({ type: 'RESOURCE', name: 'gold', delta: Math.round(goldDelta) });

  if (Array.isArray(json.flags)) {
    json.flags.forEach(f => updates.push({ type: 'FLAG', key: f.key, value: f.value }));
  }
  if (Array.isArray(json.quests)) {
    json.quests.forEach(q => updates.push({ type: 'QUEST_UPDATE', title: q.title, status: q.status, detail: q.detail || '' }));
  }
  if (json.offer && typeof json.offer === 'object') {
    updates.push({ type: 'OFFER', ...json.offer });
  }
  if (Array.isArray(json.offers)) {
    json.offers.forEach(o => { if (o && typeof o === 'object') updates.push({ type: 'OFFER', ...o }); });
  }
  if (Array.isArray(json.npcs)) {
    json.npcs.forEach(n => updates.push({ type: 'NPC', name: n.name, description: n.description || '' }));
  }
  if (Array.isArray(json.items)) {
    json.items.forEach(d => updates.push({ type: 'ITEM', description: d }));
  }
  if (Array.isArray(json.companions)) {
    json.companions.forEach(c => updates.push({ type: 'COMPANION', name: c.name, bond: c.bond || 0 }));
  }
  if (Array.isArray(json.reputation)) {
    json.reputation.forEach(r => updates.push({ type: 'REPUTATION', faction: r.faction, delta: r.delta || 0 }));
  }
  if (Array.isArray(json.crafting)) {
    json.crafting.forEach(c => updates.push({ type: 'CRAFT', component: c }));
  }

  // New JSON fields
  if (json.deathSaves) updates.push({ type: 'DEATH_SAVES_RESULT', success: json.deathSaves.success ? 1 : 0, failure: json.deathSaves.success ? 0 : 1 });
  if (json.loot) updates.push({ type: 'LOOT', rarity: json.loot.rarity || 'common', item: json.loot.item || '', gold: json.loot.gold || 0 });
  if (json.condition) updates.push({ type: 'CONDITION', name: json.condition.name, add: json.condition.add !== false, remove: json.condition.add === false, duration: json.condition.duration || 1 });
  if (json.resource) updates.push({ type: 'RESOURCE', name: json.resource.name, delta: json.resource.delta || 0 });
  if (json.rest) updates.push({ type: 'REST', restType: json.rest.type || 'short', interrupted: json.rest.interrupted || false });
  if (json.faction) updates.push({ type: 'FACTION', name: json.faction.name, delta: json.faction.delta || 0 });
  if (json.progress) updates.push({ type: 'PROGRESS', id: json.progress.id, progress: json.progress.progress, max: json.progress.max });
  if (json.vow) updates.push({ type: 'VOW', id: json.vow.id, title: json.vow.title, boxes: json.vow.boxes || 2 });
  if (json.npcRefusal) updates.push({ type: 'NPC_REFUSAL', ...json.npcRefusal });
  if (json.twist) updates.push({ type: 'TWIST', description: json.twist });
  if (json.achievement) updates.push({ type: 'ACHIEVEMENT', id: json.achievement.id, name: json.achievement.name });
  if (json.roll) updates.push({ type: 'ROLL', check: json.roll.check, dc: json.roll.dc, roll: json.roll.roll, modifier: json.roll.modifier, result: json.roll.result });

  // Handle condition_tick array
  if (json.conditionTick) updates.push({ type: 'CONDITION_TICK' });

  // Handle deathSavesStart
  if (json.deathSavesStart) updates.push({ type: 'DEATH_SAVES_START' });

  // Handle stable
  if (json.stable) updates.push({ type: 'STABLE' });

  // New fields for 15-feature expansion
  if (json.npcMemory) {
    const memUpdate = { type: 'NPC_MEMORY', name: json.npcMemory.name, relationship: json.npcMemory.relationship || 0 };
    if (typeof json.npcMemory.knowledge === 'string' && json.npcMemory.knowledge.trim()) {
      memUpdate.knowledge = json.npcMemory.knowledge.trim();
    }
    updates.push(memUpdate);
  }
  if (json.npcVoice) updates.push({ type: 'NPC_VOICE', name: json.npcVoice.name, tone: json.npcVoice.tone, vocabulary: json.npcVoice.vocabulary, mannerisms: json.npcVoice.mannerisms });
  if (json.readyAction) updates.push({ type: 'READY_ACTION', action: json.readyAction.action, trigger: json.readyAction.trigger });
  if (json.downtime) updates.push({ type: 'DOWNTIME', activity: json.downtime.activity, progress: json.downtime.progress, target: json.downtime.target });
  if (json.downtimeComplete) updates.push({ type: 'DOWNTIME_COMPLETE', activity: json.downtimeComplete.activity, reward: json.downtimeComplete.reward });
  if (json.morale) updates.push({ type: 'MORALE', name: json.morale.name, morale: json.morale.morale, disposition: json.morale.disposition });
  if (json.socialCombatStart) updates.push({ type: 'SOCIAL_COMBAT_START', opponent: json.socialCombatStart.opponent, stakes: json.socialCombatStart.stakes });
  if (json.socialCombat) updates.push({ type: 'SOCIAL_COMBAT', delta: json.socialCombat.delta || 0 });
  if (json.socialCombatEnd) updates.push({ type: 'SOCIAL_COMBAT_END', result: json.socialCombatEnd.result });
  if (json.loreFragment) updates.push({ type: 'LORE_FRAGMENT', id: json.loreFragment.id, theme: json.loreFragment.theme, pieces: json.loreFragment.pieces });
  if (json.lorePiece) updates.push({ type: 'LORE_PIECE', id: json.lorePiece.id, text: json.lorePiece.text });
  if (json.loreComplete) updates.push({ type: 'LORE_COMPLETE', id: json.loreComplete.id });
  if (json.trap) updates.push({ type: 'TRAP', id: json.trap.id, name: json.trap.name, trapType: json.trap.type, dc: json.trap.dc });
  if (json.trapDetect) updates.push({ type: 'TRAP_DETECT', id: json.trapDetect.id, method: json.trapDetect.method });
  if (json.trapDisarm) updates.push({ type: 'TRAP_DISARM', id: json.trapDisarm.id, success: json.trapDisarm.success });
  if (json.arcTension) updates.push({ type: 'ARC_TENSION', tension: json.arcTension.tension, reason: json.arcTension.reason });
  if (json.arcMilestone) updates.push({ type: 'ARC_MILESTONE', description: json.arcMilestone.description });
  if (json.playerChoice) updates.push({ type: 'PLAYER_CHOICE', choice: json.playerChoice.choice, consequence: json.playerChoice.consequence });
  if (json.choiceConsequence) updates.push({ type: 'CHOICE_CONSEQUENCE', turn: json.choiceConsequence.turn, description: json.choiceConsequence.description });
  if (json.rule) updates.push({ type: 'RULE', key: json.rule.key, rule: json.rule.rule });
  if (json.companionReaction) updates.push({ type: 'COMPANION_REACT', name: json.companionReaction.name, reaction: json.companionReaction.reaction });
  if (json.legacy) updates.push({ type: 'LEGACY', key: json.legacy.key, value: json.legacy.value });

  // D&D 5e core character fields
  if (json.proficiencyBonus) updates.push({ type: 'SET_PROFICIENCY_BONUS', payload: json.proficiencyBonus });
  if (json.skillProficiency) updates.push({ type: 'ADD_SKILL_PROFICIENCY', payload: json.skillProficiency });
  if (json.exhaustion) updates.push({ type: 'SET_EXHAUSTION', payload: json.exhaustion });
  if (json.damageResistance) updates.push({ type: 'ADD_DAMAGE_RESISTANCE', payload: json.damageResistance });
  if (json.damageVulnerability) updates.push({ type: 'ADD_DAMAGE_VULNERABILITY', payload: json.damageVulnerability });
  if (json.damageImmunity) updates.push({ type: 'ADD_DAMAGE_IMMUNITY', payload: json.damageImmunity });
  if (json.concentrationCheck) updates.push({ type: 'CONCENTRATION_CHECK', dc: json.concentrationCheck.dc, damage: json.concentrationCheck.damage });
  if (json.cover) updates.push({ type: 'COVER', value: json.cover });
  if (json.feat) updates.push({ type: 'ADD_FEAT', payload: json.feat });
  if (json.language) updates.push({ type: 'ADD_LANGUAGE', payload: json.language });
  if (json.armorClass) updates.push({ type: 'SET_ARMOR_CLASS', payload: json.armorClass });
  if (json.armorType) updates.push({ type: 'SET_ARMOR_TYPE', payload: json.armorType });
  if (json.shield) updates.push({ type: 'SET_SHIELD', payload: json.shield });
  if (json.concentrating) updates.push({ type: 'SET_CONCENTRATING', payload: json.concentrating });
  if (json.hitDiceSpent) updates.push({ type: 'SPEND_HIT_DICE', payload: json.hitDiceSpent });

  return updates;
}
