// --- Scene Framing presets (#14) ---
export const SCENE_FRAMES = [
  { id: 'confront', label: 'Confrontation', prompt: 'I want a tense confrontation scene.' },
  { id: 'investigate', label: 'Investigation', prompt: 'I want to investigate and uncover clues.' },
  { id: 'travel', label: 'Journey', prompt: 'I want a travel scene — the road, the weather, what we encounter.' },
  { id: 'social', label: 'Social', prompt: 'I want to meet people, talk, learn rumors and make connections.' },
  { id: 'camp', label: 'Campfire', prompt: 'I want a quiet campfire scene — rest, reflection, companion talk.' },
  { id: 'action', label: 'Action', prompt: 'I want pulse-pounding action and danger.' },
  { id: 'mystery', label: 'Mystery', prompt: 'I want something strange and unexplained to happen.' },
  { id: 'shopping', label: 'Market', prompt: 'I want to browse shops, trade, and equip for what is ahead.' },
];

// --- D&D 5e Conditions reference (#4) ---
export const CONDITIONS_REF = {
  blinded: 'Cannot see. Auto-fail checks requiring sight. Attacks against you have advantage. Your attacks have disadvantage.',
  charmed: 'Cannot harm the charmer. Charmer has advantage on social checks against you.',
  deafened: 'Cannot hear. Auto-fail checks requiring hearing.',
  frightened: 'Disadvantage on checks/attacks while source of fear is in sight. Cannot willingly move closer.',
  grappled: 'Speed is 0. Cannot move. Ends if grappler is incapacitated.',
  incapacitated: 'Cannot take actions or reactions.',
  invisible: 'Cannot be seen. Attacks against you have disadvantage. Your attacks have advantage.',
  paralyzed: 'Incapacitated. Auto-fail STR/DEX saves. Attacks against you have advantage and auto-crit within 5ft.',
  petrified: 'Turned to stone. Incapacitated. Resist all damage. Immune to poison/disease.',
  poisoned: 'Disadvantage on attack rolls and ability checks.',
  prone: 'Crawling (speed halved). Attacks against you within 5ft have advantage. Your attacks have disadvantage.',
  restrained: 'Speed is 0. Attacks against you have advantage. Your attacks have disadvantage. Disadvantage on DEX saves.',
  stunned: 'Incapacitated. Auto-fail STR/DEX saves. Attacks against you have advantage.',
  unconscious: 'Incapacitated. Auto-fail STR/DEX saves. Attacks against you have advantage and auto-crit within 5ft. Drop what you are holding.',
  exhausted: 'Stacking: 1=disadv on checks, 2=speed halved, 3=disadv on attacks/saves, 4=HP halved, 5=speed 0, 6=death.',
};

// --- Spell Lists by Class (#6) ---
export { SPELL_LISTS, getSpellsForClass, getSpellSlotsForLevel } from '../../services/class-spells';

// --- NPC Voice Presets (#8) ---
export const NPC_VOICE_PRESETS = [
  { tone: 'gruff', vocabulary: 'short words, contractions, military terms', mannerisms: 'scratches chin, spits when annoyed, calls everyone "kid"', topics: ['war stories', 'honor', 'past battles'] },
  { tone: 'scholarly', vocabulary: 'precise, multisyllabic, academic references', mannerisms: 'adjusts spectacles, pauses mid-sentence, cites obscure texts', topics: ['ancient history', 'arcane theory', 'forgotten lore'] },
  { tone: 'mysterious', vocabulary: 'cryptic, elliptical, poetic', mannerisms: 'speaks in riddles, never gives a straight answer, vanishes mid-conversation', topics: ['prophecy', 'the old ways', 'hidden truths'] },
  { tone: 'cheerful', vocabulary: 'upbeat, folksy, rapid-fire', mannerisms: 'laughs easily, claps people on the back, offers food constantly', topics: ['local gossip', 'festivals', 'family'] },
  { tone: 'menacing', vocabulary: 'slow, deliberate, threatening subtext', mannerisms: 'never blinks, toys with a weapon, speaks too quietly', topics: ['power', 'loyalty', 'consequences'] },
  { tone: 'eccentric', vocabulary: 'nonsensical, inventive words, tangents', mannerisms: 'talks to inanimate objects, collects weird things, forgets personal space', topics: ['inventions', 'collections', 'conspiracies'] },
  { tone: 'noble', vocabulary: 'formal, eloquent, status-conscious', mannerisms: 'never speaks first, expects proper titles, turns away from rudeness', topics: ['lineage', 'politics', 'alliances'] },
  { tone: 'weary', vocabulary: 'resigned, minimal, dry humor', mannerisms: 'heavy sighs, thousand-yard stare, dark one-liners', topics: ['past failures', 'lost friends', 'the futility of it all'] },
];

export function getRandomVoice(name) {
  const idx = Math.abs(name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % NPC_VOICE_PRESETS.length;
  return { ...NPC_VOICE_PRESETS[idx], name };
}

// --- Morale System (#10) ---
export const MORALE_THRESHOLDS = {
  confident: { min: 15, behavior: 'Fights aggressively, uses best abilities, taunts enemies' },
  steady: { min: 10, behavior: 'Fights normally, strategic decisions' },
  shaken: { min: 7, behavior: 'Hesitates, makes suboptimal choices, considers escape' },
  wavering: { min: 4, behavior: 'Looks for exit, may negotiate, half-hearted attacks' },
  fleeing: { min: 0, behavior: 'Panics, runs, surrenders, or begs for mercy' },
};

export function getMoraleBehavior(morale) {
  if (morale >= 15) return MORALE_THRESHOLDS.confident;
  if (morale >= 10) return MORALE_THRESHOLDS.steady;
  if (morale >= 7) return MORALE_THRESHOLDS.shaken;
  if (morale >= 4) return MORALE_THRESHOLDS.wavering;
  return MORALE_THRESHOLDS.fleeing;
}

export function computeInitialMorale(enemyCount, enemyPower, playerPower, difficulty) {
  const diffMod = { Easy: 3, Medium: 0, Hard: -3 };
  const base = 10 + (enemyCount > 3 ? -2 : 0) + (enemyPower > playerPower ? -2 : 2) + (diffMod[difficulty] || 0);
  return Math.max(2, Math.min(18, base));
}

export function checkMoraleBreak(enemyMorale, casualties, totalEnemies) {
  const casualtyThreshold = casualties / Math.max(1, totalEnemies);
  if (enemyMorale <= 4) return { broken: true, action: 'flee', description: 'The enemy breaks and runs for their lives.' };
  if (enemyMorale <= 7 && casualtyThreshold > 0.3) return { broken: true, action: 'retreat', description: 'The enemy begins a tactical retreat, covering their wounded.' };
  if (enemyMorale <= 10 && casualtyThreshold > 0.5) return { broken: true, action: 'surrender', description: 'The enemy throws down their weapons and raises their hands.' };
  return { broken: false };
}

// --- Social Combat Moves (#10) ---
export const SOCIAL_MOVES = {
  charm: { stat: 'cha', description: 'Win them over with warmth and charisma', vs: 'wis' },
  intimidate: { stat: 'cha', description: 'Instill fear to get what you want', vs: 'wis' },
  reason: { stat: 'int', description: 'Use logic and evidence to persuade', vs: 'int' },
  deceive: { stat: 'cha', description: 'Lie convincingly or misdirect', vs: 'wis' },
  bargain: { stat: 'cha', description: 'Offer something they want in exchange', vs: 'cha' },
  appeal: { stat: 'wis', description: 'Appeal to their better nature or values', vs: 'cha' },
  provoke: { stat: 'cha', description: 'Goad them into making a mistake', vs: 'wis' },
};
