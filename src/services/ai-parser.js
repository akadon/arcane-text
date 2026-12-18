import { Dice } from './ai-dice';
import { sanitizeStateDelta } from './schema-gate';
import { splitDelimitedReply, STATE_DELIMITER } from './ai-adapters';

const TAG_NAMES = [
  'NPC', 'VNPC', 'VENDOR', 'LOCATION', 'ITEM', 'QUEST', 'QUEST_UPDATE', 'BEAT', 'REPUTATION',
  'CONDITION', 'RESOURCE', 'LOOT', 'ROLL', 'TWIST', 'REST', 'PROGRESS', 'ACHIEVEMENT', 'FACTION',
  'NPC_MEMORY', 'NPC_VOICE', 'SPELL_SLOT', 'SPELL_PREPARE', 'DEATH_SAVES_START',
  'DEATH_SAVES_RESULT', 'DEATH_SAVES', 'PERCEPTION', 'TIME', 'WEATHER', 'SCENE_TYPE', 'FLAG',
  'CRAFT', 'DAY_BREAK', 'WILD_MAGIC', 'FUMBLE', 'NEAR_DEATH', 'STABLE', 'ARC_TENSION',
  'ARC_MILESTONE', 'SOCIAL_COMBAT_START', 'SOCIAL_COMBAT_END', 'SOCIAL_COMBAT', 'LORE_FRAGMENT',
  'LORE_PIECE', 'LORE_COMPLETE', 'TRAP_DETECT', 'TRAP_DISARM', 'TRAP', 'DOWNTIME_COMPLETE',
  'DOWNTIME', 'MORALE', 'COMPANION_REACT', 'COMPANION', 'LEGACY', 'PLAYER_CHOICE',
  'CHOICE_CONSEQUENCE', 'RULE', 'READY_ACTION', 'XP', 'PUZZLE', 'END_GAME', 'CHOICES',
  'CHARACTER_FORM',
];
const TAG_RE = new RegExp(`[ \\t]*\\[(?:${TAG_NAMES.join('|')})\\][^\\n]*`, 'gi');

// Everything that is machine state, not story prose. Used both before parsing a
// finished reply and while streaming one, so the player never sees a raw tag or
// a half-written JSON block.
export function stripNarrativeArtifacts(text) {
  let out = String(text || '');
  out = out.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const openThink = out.search(/<think>/i);
  if (openThink >= 0) out = out.slice(0, openThink);
  const delimIdx = out.indexOf(STATE_DELIMITER);
  if (delimIdx >= 0) out = out.slice(0, delimIdx);
  const partialDelim = out.search(/<<<ARCANE_STATE/i);
  if (partialDelim >= 0) out = out.slice(0, partialDelim);
  out = out.replace(/```json[\s\S]*?```/gi, '');
  const openFence = out.search(/```json/i);
  if (openFence >= 0) out = out.slice(0, openFence);
  out = out.replace(/<state>[\s\S]*?<\/state>/gi, '');
  const openState = out.search(/<state>/i);
  if (openState >= 0) out = out.slice(0, openState);
  out = out.replace(TAG_RE, '');
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function parseLooseJson(raw) {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  const end = raw.lastIndexOf('}');
  if (end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

// --- legacy [TAG] line parser ---
function parseLegacyBlock(block) {
  const updates = [];
  const lines = block.split('\n').map(l => l.trim()).filter(Boolean);

  for (const line of lines) {
    const inner = (prefix) => line.slice(prefix.length).trim();

    if (line.startsWith('[QUEST_UPDATE]')) {
      const parts = inner('[QUEST_UPDATE]').split(':').map(s => s.trim());
      updates.push({ type: 'QUEST_UPDATE', title: parts[0], status: parts[1], detail: parts.slice(2).join(':') });
    } else if (line.startsWith('[FLAG]')) {
      const rest = inner('[FLAG]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'FLAG', key: rest.slice(0, colon).trim(), value: rest.slice(colon + 1).trim() });
    } else if (line.startsWith('[SCENE_TYPE]')) {
      updates.push({ type: 'SCENE_TYPE', value: inner('[SCENE_TYPE]') });
    } else if (line.startsWith('[LOCATION]')) {
      updates.push({ type: 'LOCATION', value: inner('[LOCATION]') });
    } else if (line.startsWith('[NPC]')) {
      const rest = inner('[NPC]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'NPC', name: rest.slice(0, colon).trim(), description: rest.slice(colon + 1).trim() });
    } else if (line.startsWith('[ITEM]')) {
      updates.push({ type: 'ITEM', description: inner('[ITEM]') });
    } else if (line.startsWith('[XP]')) {
      const amt = parseInt(inner('[XP]'), 10);
      if (amt > 0) updates.push({ type: 'XP', amount: amt });
    } else if (line.startsWith('[PUZZLE]')) {
      updates.push({ type: 'PUZZLE', value: inner('[PUZZLE]') });
    } else if (line.startsWith('[END_GAME]')) {
      updates.push({ type: 'END_GAME' });
    } else if (line.startsWith('[BEAT]')) {
      updates.push({ type: 'BEAT', value: inner('[BEAT]') });
    } else if (line.startsWith('[REPUTATION]')) {
      const rest = inner('[REPUTATION]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'REPUTATION', faction: rest.slice(0, colon).trim(), delta: parseInt(rest.slice(colon + 1).trim(), 10) || 0 });
    } else if (line.startsWith('[COMPANION]')) {
      const rest = inner('[COMPANION]');
      const colon = rest.indexOf(':');
      if (colon > 0) {
        const name = rest.slice(0, colon).trim();
        const bondPart = rest.slice(colon + 1).trim();
        const bondMatch = bondPart.match(/bond:\s*(-?\d+)/i);
        updates.push({ type: 'COMPANION', name, bond: bondMatch ? parseInt(bondMatch[1], 10) : 0 });
      } else {
        updates.push({ type: 'COMPANION', name: rest });
      }
    } else if (line.startsWith('[WILD_MAGIC]')) {
      updates.push({ type: 'WILD_MAGIC' });
    } else if (line.startsWith('[FUMBLE]')) {
      const rest = inner('[FUMBLE]');
      const d20Match = rest.match(/d20:\s*(\d+)/i);
      updates.push({ type: 'FUMBLE', roll: d20Match ? parseInt(d20Match[1], 10) : Dice.d20().result });
    } else if (line.startsWith('[NEAR_DEATH]')) {
      updates.push({ type: 'NEAR_DEATH', consequence: inner('[NEAR_DEATH]') });
    } else if (line.startsWith('[DAY_BREAK]')) {
      updates.push({ type: 'DAY_BREAK' });
    } else if (line.startsWith('[CRAFT]')) {
      updates.push({ type: 'CRAFT', component: inner('[CRAFT]') });
    } else if (line.startsWith('[TIME]')) {
      updates.push({ type: 'TIME', value: inner('[TIME]') });
    } else if (line.startsWith('[WEATHER]')) {
      updates.push({ type: 'WEATHER', value: inner('[WEATHER]') });
    } else if (line.startsWith('[DEATH_SAVES_START]')) {
      updates.push({ type: 'DEATH_SAVES_START' });
    } else if (line.startsWith('[DEATH_SAVES_RESULT]')) {
      const rest = inner('[DEATH_SAVES_RESULT]');
      const succMatch = rest.match(/success:\s*(\d+)/i);
      const failMatch = rest.match(/fail:\s*(\d+)/i);
      updates.push({ type: 'DEATH_SAVES_RESULT', success: succMatch ? parseInt(succMatch[1], 10) : 0, failure: failMatch ? parseInt(failMatch[1], 10) : 0 });
    } else if (line.startsWith('[STABLE]')) {
      updates.push({ type: 'STABLE' });
    } else if (line.startsWith('[CONDITION]')) {
      const rest = inner('[CONDITION]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const addMatch = rest.match(/add:/i);
      const removeMatch = rest.match(/remove:/i);
      const durMatch = rest.match(/duration:\s*(\d+)/i);
      updates.push({ type: 'CONDITION', name: nameMatch?.[1] || rest, add: !!addMatch || (!addMatch && !removeMatch), remove: !!removeMatch, duration: durMatch ? parseInt(durMatch[1], 10) : 1 });
    } else if (line.startsWith('[RESOURCE]')) {
      const rest = inner('[RESOURCE]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const deltaMatch = rest.match(/delta:\s*([-\d]+)/i);
      updates.push({ type: 'RESOURCE', name: nameMatch?.[1] || 'rations', delta: deltaMatch ? parseInt(deltaMatch[1], 10) : 0 });
    } else if (line.startsWith('[LOOT]')) {
      const rest = inner('[LOOT]');
      const rarMatch = rest.match(/rarity:\s*(\S+)/i);
      const itemMatch = rest.match(/item:\s*"([^"]+)"/i);
      const goldMatch = rest.match(/gold:\s*(\d+)/i);
      updates.push({ type: 'LOOT', rarity: rarMatch?.[1] || 'common', item: itemMatch?.[1] || '', gold: goldMatch ? parseInt(goldMatch[1], 10) : 0 });
    } else if (line.startsWith('[ROLL]')) {
      const rest = inner('[ROLL]');
      const checkMatch = rest.match(/check:\s*(\S+)/i);
      const dcMatch = rest.match(/dc:\s*(\d+)/i);
      const rollMatch = rest.match(/roll:\s*(\d+)/i);
      const modMatch = rest.match(/modifier:\s*([-\d]+)/i);
      const resultMatch = rest.match(/result:\s*(\S+)/i);
      updates.push({ type: 'ROLL', check: checkMatch?.[1] || '', dc: dcMatch ? parseInt(dcMatch[1], 10) : 10, roll: rollMatch ? parseInt(rollMatch[1], 10) : 0, modifier: modMatch ? parseInt(modMatch[1], 10) : 0, result: resultMatch?.[1] || 'unknown' });
    } else if (line.startsWith('[TWIST]')) {
      updates.push({ type: 'TWIST', description: inner('[TWIST]') });
    } else if (line.startsWith('[REST]')) {
      const rest = inner('[REST]');
      const typeMatch = rest.match(/type:\s*(\S+)/i);
      const intMatch = rest.match(/interrupted:\s*(true|false)/i);
      updates.push({ type: 'REST', restType: typeMatch?.[1] || 'short', interrupted: intMatch?.[1] === 'true' });
    } else if (line.startsWith('[PROGRESS]')) {
      const rest = inner('[PROGRESS]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const progMatch = rest.match(/progress:\s*(\d+)/i);
      const maxMatch = rest.match(/max:\s*(\d+)/i);
      updates.push({ type: 'PROGRESS', id: idMatch?.[1] || '', progress: progMatch ? parseInt(progMatch[1], 10) : 0, max: maxMatch ? parseInt(maxMatch[1], 10) : 10 });
    } else if (line.startsWith('[ACHIEVEMENT]')) {
      const rest = inner('[ACHIEVEMENT]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const nameMatch = rest.match(/name:\s*"([^"]+)"/i);
      updates.push({ type: 'ACHIEVEMENT', id: idMatch?.[1] || '', name: nameMatch?.[1] || '' });
    } else if (line.startsWith('[FACTION]')) {
      const rest = inner('[FACTION]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const deltaMatch = rest.match(/delta:\s*([-\d]+)/i);
      updates.push({ type: 'FACTION', name: nameMatch?.[1] || '', delta: deltaMatch ? parseInt(deltaMatch[1], 10) : 0 });
    } else if (line.startsWith('[NPC_MEMORY]')) {
      const rest = inner('[NPC_MEMORY]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const relMatch = rest.match(/relationship:\s*([-\d]+)/i);
      const knowMatch = rest.match(/knowledge:\s*"([^"]+)"/i);
      updates.push({ type: 'NPC_MEMORY', name: nameMatch?.[1] || '', relationship: relMatch ? parseInt(relMatch[1], 10) : 0, knowledge: knowMatch?.[1] || '' });
    } else if (line.startsWith('[NPC_VOICE]')) {
      const rest = inner('[NPC_VOICE]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const toneMatch = rest.match(/tone:\s*(\S+)/i);
      const vocabMatch = rest.match(/vocabulary:\s*"([^"]+)"/i);
      const mannMatch = rest.match(/mannerisms:\s*"([^"]+)"/i);
      updates.push({ type: 'NPC_VOICE', name: nameMatch?.[1] || '', tone: toneMatch?.[1] || 'neutral', vocabulary: vocabMatch?.[1] || '', mannerisms: mannMatch?.[1] || '' });
    } else if (line.startsWith('[SPELL_SLOT]')) {
      const rest = inner('[SPELL_SLOT]');
      const lvlMatch = rest.match(/level:\s*(\d+)/i);
      const usedMatch = rest.match(/used:\s*(true|false)/i);
      updates.push({ type: 'SPELL_SLOT', level: lvlMatch ? parseInt(lvlMatch[1], 10) : 1, used: usedMatch?.[1] === 'true' });
    } else if (line.startsWith('[SPELL_PREPARE]')) {
      const rest = inner('[SPELL_PREPARE]');
      const spellsMatch = rest.match(/spells:\s*\[(.+)\]/i);
      updates.push({ type: 'SPELL_PREPARE', spells: spellsMatch ? spellsMatch[1].split(',').map(s => s.trim().replace(/"/g, '')) : [] });
    } else if (line.startsWith('[READY_ACTION]')) {
      const rest = inner('[READY_ACTION]');
      const actMatch = rest.match(/action:\s*"([^"]+)"/i);
      const trigMatch = rest.match(/trigger:\s*"([^"]+)"/i);
      updates.push({ type: 'READY_ACTION', action: actMatch?.[1] || '', trigger: trigMatch?.[1] || '' });
    } else if (line.startsWith('[DOWNTIME]')) {
      const rest = inner('[DOWNTIME]');
      const actMatch = rest.match(/activity:\s*(\S+)/i);
      const progMatch = rest.match(/progress:\s*(\d+)/i);
      const tgtMatch = rest.match(/target:\s*(\d+)/i);
      updates.push({ type: 'DOWNTIME', activity: actMatch?.[1] || '', progress: progMatch ? parseInt(progMatch[1], 10) : 0, target: tgtMatch ? parseInt(tgtMatch[1], 10) : 5 });
    } else if (line.startsWith('[DOWNTIME_COMPLETE]')) {
      const rest = inner('[DOWNTIME_COMPLETE]');
      const actMatch = rest.match(/activity:\s*(\S+)/i);
      const rewMatch = rest.match(/reward:\s*"([^"]+)"/i);
      updates.push({ type: 'DOWNTIME_COMPLETE', activity: actMatch?.[1] || '', reward: rewMatch?.[1] || '' });
    } else if (line.startsWith('[MORALE]')) {
      const rest = inner('[MORALE]');
      const nameMatch = rest.match(/name:\s*"([^"]+)"/i);
      const morMatch = rest.match(/morale:\s*(\d+)/i);
      const dispMatch = rest.match(/disposition:\s*(\S+)/i);
      updates.push({ type: 'MORALE', name: nameMatch?.[1] || '', morale: morMatch ? parseInt(morMatch[1], 10) : 10, disposition: dispMatch?.[1] || 'steady' });
    } else if (line.startsWith('[SOCIAL_COMBAT_START]')) {
      const rest = inner('[SOCIAL_COMBAT_START]');
      const oppMatch = rest.match(/opponent:\s*"([^"]+)"/i);
      const stakeMatch = rest.match(/stakes:\s*"([^"]+)"/i);
      updates.push({ type: 'SOCIAL_COMBAT_START', opponent: oppMatch?.[1] || '', stakes: stakeMatch?.[1] || '' });
    } else if (line.startsWith('[SOCIAL_COMBAT]')) {
      const rest = inner('[SOCIAL_COMBAT]');
      const deltaMatch = rest.match(/delta:\s*([-\d]+)/i);
      updates.push({ type: 'SOCIAL_COMBAT', delta: deltaMatch ? parseInt(deltaMatch[1], 10) : 0 });
    } else if (line.startsWith('[SOCIAL_COMBAT_END]')) {
      const rest = inner('[SOCIAL_COMBAT_END]');
      const resMatch = rest.match(/result:\s*(\S+)/i);
      updates.push({ type: 'SOCIAL_COMBAT_END', result: resMatch?.[1] || 'draw' });
    } else if (line.startsWith('[LORE_FRAGMENT]')) {
      const rest = inner('[LORE_FRAGMENT]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const themeMatch = rest.match(/theme:\s*"([^"]+)"/i);
      const piecesMatch = rest.match(/pieces:\s*(\d+)/i);
      updates.push({ type: 'LORE_FRAGMENT', id: idMatch?.[1] || '', theme: themeMatch?.[1] || '', pieces: piecesMatch ? parseInt(piecesMatch[1], 10) : 3 });
    } else if (line.startsWith('[LORE_PIECE]')) {
      const rest = inner('[LORE_PIECE]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const textMatch = rest.match(/text:\s*"([^"]+)"/i);
      updates.push({ type: 'LORE_PIECE', id: idMatch?.[1] || '', text: textMatch?.[1] || '' });
    } else if (line.startsWith('[LORE_COMPLETE]')) {
      updates.push({ type: 'LORE_COMPLETE', id: inner('[LORE_COMPLETE]').replace(/id:\s*/, '') });
    } else if (line.startsWith('[TRAP]')) {
      const rest = inner('[TRAP]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const nameMatch = rest.match(/name:\s*"([^"]+)"/i);
      const typeMatch = rest.match(/type:\s*(\S+)/i);
      const dcMatch = rest.match(/dc:\s*(\d+)/i);
      updates.push({ type: 'TRAP', id: idMatch?.[1] || '', name: nameMatch?.[1] || '', trapType: typeMatch?.[1] || 'mechanical', dc: dcMatch ? parseInt(dcMatch[1], 10) : 12 });
    } else if (line.startsWith('[TRAP_DETECT]')) {
      const rest = inner('[TRAP_DETECT]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      updates.push({ type: 'TRAP_DETECT', id: idMatch?.[1] || '' });
    } else if (line.startsWith('[TRAP_DISARM]')) {
      const rest = inner('[TRAP_DISARM]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const succMatch = rest.match(/success:\s*(true|false)/i);
      updates.push({ type: 'TRAP_DISARM', id: idMatch?.[1] || '', success: succMatch?.[1] === 'true' });
    } else if (line.startsWith('[ARC_TENSION]')) {
      const rest = inner('[ARC_TENSION]');
      const tensMatch = rest.match(/tension:\s*(\d+)/i);
      const reasonMatch = rest.match(/reason:\s*"([^"]+)"/i);
      updates.push({ type: 'ARC_TENSION', tension: tensMatch ? parseInt(tensMatch[1], 10) : 0, reason: reasonMatch?.[1] || '' });
    } else if (line.startsWith('[ARC_MILESTONE]')) {
      const rest = inner('[ARC_MILESTONE]');
      const descMatch = rest.match(/description:\s*"([^"]+)"/i);
      updates.push({ type: 'ARC_MILESTONE', description: descMatch?.[1] || rest });
    } else if (line.startsWith('[CHARACTER_FORM]')) {
      const rest = inner('[CHARACTER_FORM]');
      const formMatch = rest.match(/form:\s*(?:"([^"]+)"|([a-z' -]+?)(?:\s+appearance:|$))/i);
      const appearanceMatch = rest.match(/appearance:\s*"([^"]+)"/i);
      updates.push({
        type: 'CHARACTER_FORM',
        form: formMatch?.[1] || formMatch?.[2]?.trim() || '',
        description: appearanceMatch?.[1] || '',
      });
    } else if (line.startsWith('[CHOICES]')) {
      const rest = inner('[CHOICES]');
      try {
        const parsed = JSON.parse(rest);
        if (Array.isArray(parsed)) updates.push({ type: 'CHOICES', choices: parsed });
      } catch {
        const parts = rest.split(/\s*\|\s*/).map(label => label.trim()).filter(Boolean);
        if (parts.length) updates.push({ type: 'CHOICES', choices: parts.map(label => ({ label, command: label })) });
      }
    } else if (line.startsWith('[PLAYER_CHOICE]')) {
      const rest = inner('[PLAYER_CHOICE]');
      const choiceMatch = rest.match(/choice:\s*"([^"]+)"/i);
      const consMatch = rest.match(/consequence:\s*"([^"]+)"/i);
      updates.push({ type: 'PLAYER_CHOICE', choice: choiceMatch?.[1] || '', consequence: consMatch?.[1] || '' });
    } else if (line.startsWith('[CHOICE_CONSEQUENCE]')) {
      const rest = inner('[CHOICE_CONSEQUENCE]');
      const turnMatch = rest.match(/turn:\s*(\d+)/i);
      const descMatch = rest.match(/description:\s*"([^"]+)"/i);
      updates.push({ type: 'CHOICE_CONSEQUENCE', turn: turnMatch ? parseInt(turnMatch[1], 10) : 0, description: descMatch?.[1] || '' });
    } else if (line.startsWith('[RULE]')) {
      const rest = inner('[RULE]');
      const keyMatch = rest.match(/key:\s*(\S+)/i);
      const ruleMatch = rest.match(/rule:\s*"([^"]+)"/i);
      updates.push({ type: 'RULE', key: keyMatch?.[1] || '', rule: ruleMatch?.[1] || '' });
    } else if (line.startsWith('[COMPANION_REACT]')) {
      const rest = inner('[COMPANION_REACT]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const reactMatch = rest.match(/reaction:\s*"([^"]+)"/i);
      updates.push({ type: 'COMPANION_REACT', name: nameMatch?.[1] || '', reaction: reactMatch?.[1] || '' });
    } else if (line.startsWith('[LEGACY]')) {
      const rest = inner('[LEGACY]');
      const keyMatch = rest.match(/key:\s*(\S+)/i);
      const valMatch = rest.match(/value:\s*"([^"]+)"/i);
      updates.push({ type: 'LEGACY', key: keyMatch?.[1] || '', value: valMatch?.[1] || '' });
    }
  }

  return updates;
}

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

  if (delimited.hasDelimiter && delimited.deltaRaw) {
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
      updates.push(...jsonToUpdates(sanitizeStateDelta(JSON.parse(fenced[1]))));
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
      if (loose) updates.push(...jsonToUpdates(sanitizeStateDelta(loose)));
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
  if (json.npcMemory) updates.push({ type: 'NPC_MEMORY', name: json.npcMemory.name, relationship: json.npcMemory.relationship || 0, knowledge: json.npcMemory.knowledge || '' });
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
