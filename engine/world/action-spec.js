// Unified Action Description & Intent Interpreter
// Calculates skill/attack, DC, modifier, advantage, position/effect and costs ONCE
// so ActionChoices display, 1-3 hotkeys, execution, and GM narration always agree 100%.

import { SKILLS, getSkillModifier } from '../rules/character-systems';
import { inferCheck } from '../rules/dice-engine';
import { effectiveCharacter, effectiveStats, skillBonus } from '../rules/equipment';
import { curseForCheck } from '../rules/curses';
import { getTransformationSkillBonus } from './transformations';
import { derivePositionAndEffect } from '../rules/tactical-open';

const SKILL_ALIASES = {
  social: 'persuasion',
  exploration: 'survival',
  lore: 'history',
  magic: 'arcana',
  track_contact: 'persuasion',
};

const FREE_ACTION_RE = /^(?:nod|smile|shrug|sigh|breathe|sit|stand|wave|wink|chuckle|laugh|bow|greet|listen quietly|say hello|step aside|look up|pause|stretch|lean back)\b/i;
const PREP_THEN_ATTACK_RE = /^(?:draw|unsheathe|ready|raise|grip|heft|pull|aim)\b[^,.;]{0,40}\band\s+(?:attack|strike|slash|stab|shoot|swing|charge|cleave|lunge)\b/i;
const SOCIAL_CONTACT_RE = /\b(?:track down|find|seek out|contact|meet|speak with|talk to|question|ask)\b[^.!?]{0,40}\b(?:contact|informant|courier|broker|clerk|guild|merchant|envoy|faction|witness|concord|vanguard|syndicate|directorate)\b/i;

function slugify(value = '') {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28) || 'act';
}

function difficultyDcOffset(difficulty = 'Medium') {
  if (difficulty === 'Easy') return -2;
  if (difficulty === 'Hard') return 2;
  return 0;
}

export function normalizeSkillKey(rawCheck = '') {
  const key = String(rawCheck || '').toLowerCase().trim().replace(/\s+/g, '_');
  if (!key) return null;
  if (SKILLS[key]) return key;
  if (SKILL_ALIASES[key] && SKILLS[SKILL_ALIASES[key]]) return SKILL_ALIASES[key];
  if (['attack', 'defense', 'flee', 'free'].includes(key)) return key;
  // Handle synthetic emergency suffixes like survival_advance -> survival
  const base = key.replace(/_advance$/, '');
  if (SKILLS[base]) return base;
  return null;
}

export function computeActionModifier(checkKind, skill, state = {}) {
  const effChar = effectiveCharacter(state);
  const stats = effChar?.stats || state.character?.stats || {};
  const prof = Number(state.proficiencyBonus) || 2;
  const skillProfs = state.skillProficiencies || [];
  const expertise = state.skillExpertise || [];

  if (checkKind === 'free' || !skill) return null;
  if (checkKind === 'attack' || skill === 'attack') {
    const effStats = effectiveStats(state);
    const strMod = Math.floor(((effStats.str || 10) - 10) / 2);
    const dexMod = Math.floor(((effStats.dex || 10) - 10) / 2);
    const atkStat = /rogue|ranger/i.test(state.character?.class || '') ? Math.max(strMod, dexMod) : strMod;
    const esc = state.combat?.active ? Math.min(6, Number(state.combat.escalation) || 0) : 0;
    return atkStat + prof + esc;
  }
  if (skill === 'flee') {
    return Math.floor(((stats.dex || 10) - 10) / 2) + getTransformationSkillBonus(state.character, 'acrobatics');
  }
  if (skill === 'defense') {
    return Math.floor(((stats.con || 10) - 10) / 2);
  }
  if (SKILLS[skill]) {
    return getSkillModifier(skill, stats, prof, skillProfs, expertise)
      + skillBonus(state, skill)
      + getTransformationSkillBonus(state.character, skill);
  }
  return null;
}

export function computeActionDc(checkKind, skill, command = '', state = {}) {
  if (checkKind === 'free') return null;
  if (checkKind === 'attack' || skill === 'attack') {
    const enemy = (state.combat?.enemies || []).find(e => !e.defeated && e.hp > 0);
    return Number(enemy?.ac) || 12;
  }
  const lower = String(command || '').toLowerCase();
  let dc = 14 + difficultyDcOffset(state.difficulty);
  if (/\b(reckless|desperate|impossible|vault|warded|heavily guarded|elite)\b/.test(lower)) dc += 3;
  else if (/\b(careful|simple|routine|quiet|basic)\b/.test(lower)) dc -= 2;
  if (state.difficulty === 'Hard' && /\b(force|breach|reckless)\b/.test(lower)) dc = Math.max(dc, 18);
  return Math.max(8, Math.min(25, dc));
}

function formatOddsLabel(checkKind, skill, modifier, cursed = false) {
  if (checkKind === 'free' || !skill) return 'Free';
  const label = SKILLS[skill]?.name || skill.replace(/_/g, ' ');
  if (modifier === null || modifier === undefined) return cursed ? `${label} · Disadv` : label;
  const sign = modifier >= 0 ? `+${modifier}` : `${modifier}`;
  return `${label} ${sign}${cursed ? ' · Disadv' : ''}`;
}

function extractTarget(command = '') {
  const m = String(command || '').match(/\b(?:the|a|an)\s+([a-z0-9' -]{3,42})/i);
  return m ? m[1].trim() : '';
}

/**
 * Build ONE authoritative action specification for a suggested choice.
 * Preserves the choice's declared skill so clicking or pressing 1-3 ALWAYS executes
 * the exact skill and modifier shown on the button.
 */
export function buildActionSpec(rawChoice = {}, state = {}, index = 0) {
  const label = String(rawChoice.label || rawChoice.command || '').trim();
  const command = String(rawChoice.command || rawChoice.label || '').trim();
  const rawKey = normalizeSkillKey(rawChoice.check);
  const posEff = derivePositionAndEffect(command, state);

  let checkKind = 'free';
  let skill = null;

  if (rawKey === 'attack') {
    checkKind = 'attack';
    skill = 'attack';
  } else if (rawKey === 'free') {
    checkKind = 'free';
    skill = null;
  } else if (rawKey) {
    checkKind = 'skill';
    skill = rawKey;
  } else if (rawChoice.check === undefined || rawChoice.check === '') {
    // Only infer when no explicit check was declared on the choice
    const interpreted = interpretFreeTextIntent(command, state);
    checkKind = interpreted.checkKind;
    skill = interpreted.skill;
  }

  const modifier = computeActionModifier(checkKind, skill, state);
  const dc = rawChoice.dc !== undefined && rawChoice.dc !== null
    ? Number(rawChoice.dc)
    : computeActionDc(checkKind, skill, command, state);
  const cursed = Boolean(skill && curseForCheck(state, skill));
  const advantage = cursed ? 'disadvantage' : (rawChoice.advantage || 'normal');
  const turn = Number(state.turn) || 0;
  const location = String(state.currentLocation || 'Aurelia Crossing');
  const id = rawChoice.id || `act_t${turn}_${index}_${slugify(label || command)}`;

  return {
    id,
    turn,
    location,
    icon: rawChoice.icon || '',
    label,
    command,
    target: rawChoice.target || extractTarget(command),
    check: skill || rawChoice.check || '',
    checkKind,
    skill,
    dc,
    modifier,
    advantage,
    costs: rawChoice.costs || null,
    intent: rawChoice.intent || (checkKind === 'attack' ? 'combat_attack' : skill || 'free_action'),
    oddsLabel: formatOddsLabel(checkKind, skill, modifier, cursed),
    position: rawChoice.position || posEff.position,
    effect: rawChoice.effect || posEff.effect,
    bargain: posEff.bargain,
    followUpIntents: Array.isArray(rawChoice.followUpIntents) ? rawChoice.followUpIntents : [],
  };
}

/**
 * Look up a structured ActionSpec by ID on current state and reject stale actions
 * if the turn or location changed since the choices were generated.
 */
export function resolveActionSpecById(state = {}, actionId = '') {
  if (!actionId) return { ok: false, stale: false, spec: null };
  const list = Array.isArray(state.actionChoices) ? state.actionChoices : [];
  const found = list.find(c => c?.id === actionId);
  if (!found) return { ok: false, stale: true, spec: null, reason: 'That option is no longer current for this scene.' };
  if (found.turn !== undefined && Number(found.turn) !== (Number(state.turn) || 0)) {
    return { ok: false, stale: true, spec: null, reason: 'The scene moved on since that suggestion was offered.' };
  }
  if (found.location && state.currentLocation && found.location !== state.currentLocation) {
    return { ok: false, stale: true, spec: null, reason: 'You are no longer in the place where that action applied.' };
  }
  return { ok: true, stale: false, spec: found };
}

/**
 * Interpret unstructured free-text player input cleanly without penalizing natural prose.
 * - "Draw my sword and attack" -> single attack, zero hidden penalty.
 * - "Pick the lock, empty the chest and flee" -> resolves first uncertain step + followUpIntents.
 * - "Track down a contact from Silver Concord" -> Persuasion (social inquiry, not Nature).
 * - Pure roleplay gestures -> Free action (no invented modifier).
 */
export function interpretFreeTextIntent(rawCommand = '', state = {}) {
  const command = String(rawCommand || '').trim();
  const posEff = derivePositionAndEffect(command, state);
  const turn = Number(state.turn) || 0;
  const location = String(state.currentLocation || 'Aurelia Crossing');

  if (!command || FREE_ACTION_RE.test(command)) {
    return {
      id: `free_t${turn}_${slugify(command)}`,
      turn,
      location,
      label: command,
      command,
      target: extractTarget(command),
      check: '',
      checkKind: 'free',
      skill: null,
      dc: null,
      modifier: null,
      advantage: 'normal',
      costs: null,
      intent: 'free_action',
      oddsLabel: 'Free',
      position: 'controlled',
      effect: 'standard',
      bargain: posEff.bargain,
      followUpIntents: [],
    };
  }

  // "Draw my sword and attack" -> single unified attack intent, not two actions.
  if (PREP_THEN_ATTACK_RE.test(command)) {
    const modifier = computeActionModifier('attack', 'attack', state);
    const dc = computeActionDc('attack', 'attack', command, state);
    return {
      id: `free_t${turn}_${slugify(command)}`,
      turn,
      location,
      label: command,
      command,
      target: extractTarget(command),
      check: 'attack',
      checkKind: 'attack',
      skill: 'attack',
      dc,
      modifier,
      advantage: 'normal',
      costs: null,
      intent: 'combat_attack',
      oddsLabel: formatOddsLabel('attack', 'attack', modifier, false),
      position: posEff.position,
      effect: posEff.effect,
      bargain: posEff.bargain,
      followUpIntents: [],
    };
  }

  // Split chained multi-step plans ("Pick the lock, empty the chest and flee")
  // into primary uncertain step + offered follow-ups (no hidden multi-action penalty).
  let primaryClause = command;
  let followUpIntents = [];
  if (/,/.test(command) || /\b(?:then|and then)\b/i.test(command)) {
    const clauses = command
      .split(/\s*(?:,|;\s*|\band\s+then\b|\bthen\b)\s*/i)
      .flatMap(part => {
        const sub = part.split(/\s+\band\b\s+(?=(?:empty|grab|take|loot|flee|run|escape|hide|open|search|attack|cast|bolt|leave)\b)/i);
        return sub;
      })
      .map(s => s.trim())
      .filter(Boolean);
    if (clauses.length >= 2) {
      primaryClause = clauses[0];
      followUpIntents = clauses.slice(1, 3);
    }
  }

  // Prevent "track down a contact" from collapsing to Nature/Survival.
  let checkKind = 'free';
  let skill = null;
  let dc = null;

  if (SOCIAL_CONTACT_RE.test(primaryClause)) {
    checkKind = 'skill';
    skill = 'persuasion';
    dc = computeActionDc('skill', 'persuasion', primaryClause, state);
  } else if (state.combat?.active && /\b(strike|attack|hit|slash|stab|shoot|swing|cleave)\b/i.test(primaryClause)) {
    checkKind = 'attack';
    skill = 'attack';
    dc = computeActionDc('attack', 'attack', primaryClause, state);
  } else if (/\b(pick\s+(?:the\s+)?lock|unlock|lockpick)\b/i.test(primaryClause)) {
    checkKind = 'skill';
    skill = 'sleight_of_hand';
    dc = computeActionDc('skill', 'sleight_of_hand', primaryClause, state);
  } else if (/\b(disengage|retreat|flee|escape|run away)\b/i.test(primaryClause) && state.combat?.active) {
    checkKind = 'skill';
    skill = 'acrobatics';
    dc = computeActionDc('skill', 'acrobatics', primaryClause, state);
  } else {
    const inferred = inferCheck(primaryClause, { difficulty: state.difficulty });
    if (inferred?.skill) {
      const norm = normalizeSkillKey(inferred.skill);
      if (norm && SKILLS[norm]) {
        checkKind = 'skill';
        skill = norm;
        dc = Number(inferred.dc) || computeActionDc('skill', norm, primaryClause, state);
      }
    }
  }

  const modifier = computeActionModifier(checkKind, skill, state);
  const cursed = Boolean(skill && curseForCheck(state, skill));
  return {
    id: `free_t${turn}_${slugify(primaryClause)}`,
    turn,
    location,
    label: primaryClause,
    command,
    primaryClause,
    target: extractTarget(primaryClause),
    check: skill || '',
    checkKind,
    skill,
    dc,
    modifier,
    advantage: cursed ? 'disadvantage' : 'normal',
    costs: null,
    intent: checkKind === 'attack' ? 'combat_attack' : skill || 'free_action',
    oddsLabel: formatOddsLabel(checkKind, skill, modifier, cursed),
    position: posEff.position,
    effect: posEff.effect,
    bargain: posEff.bargain,
    followUpIntents,
  };
}
