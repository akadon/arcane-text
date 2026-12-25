import { STATE_DELIMITER } from '../../../ai/routing/ai-adapters';
import { parseHealedJson } from '../json-healer.js';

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
  if (end > start) {
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch { /* fall through to balanced self-healer */ }
  }
  const healed = parseHealedJson(raw);
  return healed.ok ? healed.data : null;
}

export { parseLooseJson, TAG_RE };
