// SRD 5.2.1 (2024 / 5.5e) rules helpers under Creative Commons Attribution 4.0 (CC-BY-4.0).

export const SRD_52_ATTRIBUTION =
  'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License (CC-BY-4.0).';

export const WEAPON_MASTERIES = {
  cleave: {
    id: 'cleave',
    name: 'Cleave',
    summary: 'On a hit, make an extra melee attack against a second creature within 5 ft (ability mod not added to damage).',
  },
  graze: {
    id: 'graze',
    name: 'Graze',
    summary: 'On a miss, deal damage equal to the ability modifier used for the attack roll.',
  },
  nick: {
    id: 'nick',
    name: 'Nick',
    summary: 'Make the extra Light-weapon attack as part of the Attack action instead of using a Bonus Action.',
  },
  push: {
    id: 'push',
    name: 'Push',
    summary: 'On a hit, push a Large or smaller target up to 10 ft straight away from you.',
  },
  sap: {
    id: 'sap',
    name: 'Sap',
    summary: 'On a hit, the target has Disadvantage on its next attack roll before your next turn.',
  },
  slow: {
    id: 'slow',
    name: 'Slow',
    summary: 'On a hit, reduce the target’s Speed by 10 ft until your next turn.',
  },
  topple: {
    id: 'topple',
    name: 'Topple',
    summary: 'On a hit, force a Constitution save (DC 8 + Prof + ability mod) or knock the target Prone.',
  },
  vex: {
    id: 'vex',
    name: 'Vex',
    summary: 'On a hit, gain Advantage on your next attack roll against that target before the end of your next turn.',
  },
};

const MASTERY_PATTERNS = [
  { id: 'graze', re: /\b(greatswords?|glaives?)\b/i },
  { id: 'cleave', re: /\b(greataxes?|halberds?)\b/i },
  { id: 'nick', re: /\b(daggers?|scimitars?|sickles?|knives|knife|light hammers?)\b/i },
  { id: 'push', re: /\b(warhammers?|pikes?|heavy crossbows?|greatclubs?)\b/i },
  { id: 'slow', re: /\b(longbows?|clubs?|whips?|muskets?|javelins?|slings?)\b/i },
  { id: 'topple', re: /\b(quarterstaffs?|quarterstaves|staffs?|staves|battleaxes?|mauls?|tridents?|lances?)\b/i },
  { id: 'vex', re: /\b(rapiers?|shortbows?|shortswords?|handaxes?|pistols?|darts?|blowguns?)\b/i },
  { id: 'sap', re: /\b(longswords?|maces?|morningstars?|spears?|war picks?)\b/i },
];

export function inferWeaponMastery(item = null) {
  if (!item || typeof item !== 'object') return null;
  if (item.mastery) {
    const key = String(item.mastery).trim().toLowerCase();
    if (WEAPON_MASTERIES[key]) return WEAPON_MASTERIES[key];
  }
  const isWeapon = item.type === 'weapon' || item.slot === 'mainhand' || item.slot === 'offhand';
  if (!isWeapon) return null;
  const label = `${item.name || ''} ${item.key || ''} ${item.category || ''}`;
  for (const entry of MASTERY_PATTERNS) {
    if (entry.re.test(label)) return WEAPON_MASTERIES[entry.id];
  }
  return null;
}

export function resolveWeaponMasteryEffect(weapon, { hit = false, abilityMod = 0, profBonus = 2, targetName = 'the foe' } = {}) {
  const mastery = inferWeaponMastery(weapon);
  if (!mastery) return null;

  if (!hit) {
    if (mastery.id === 'graze') {
      const grazeDamage = Math.max(0, Math.floor(Number(abilityMod) || 0));
      return {
        mastery,
        extraDamage: 0,
        grazeDamage,
        note: grazeDamage > 0 ? `Graze deals ${grazeDamage} damage to ${targetName} on the miss.` : '',
      };
    }
    return null;
  }

  const toppleDc = 8 + (Number(profBonus) || 2) + Math.max(0, Number(abilityMod) || 0);
  const notes = {
    cleave: `Cleave: you may strike a second foe within 5 ft.`,
    graze: `Graze: solid contact (would deal ${Math.max(0, Number(abilityMod) || 0)} on a miss).`,
    nick: `Nick: follow-up light attack costs no Bonus Action.`,
    push: `Push: ${targetName} is shoved back 10 ft.`,
    sap: `Sap: ${targetName} has Disadvantage on its next attack.`,
    slow: `Slow: ${targetName}'s Speed drops by 10 ft.`,
    topple: `Topple: ${targetName} makes a CON save DC ${toppleDc} or falls Prone.`,
    vex: `Vex: Advantage on your next attack vs ${targetName}.`,
  };

  return {
    mastery,
    extraDamage: 0,
    grazeDamage: 0,
    note: notes[mastery.id] || mastery.summary,
  };
}

export const SRD_52_ORIGIN_FEATS = [
  { id: 'alert', name: 'Alert', desc: 'Add Proficiency Bonus to Initiative; swap Initiative with a willing ally.' },
  { id: 'crafter', name: 'Crafter', desc: '20% discount on nonmagical gear and faster crafting of basic equipment.' },
  { id: 'healer', name: 'Healer', desc: 'Reroll 1s on healing; patch allies using a Healer’s Kit.' },
  { id: 'lucky', name: 'Lucky', desc: 'Spend Luck Points to gain Advantage on a d20 Test or impose Disadvantage.' },
  { id: 'magic_initiate', name: 'Magic Initiate', desc: 'Learn two cantrips and one 1st-level spell usable once per Long Rest.' },
  { id: 'musician', name: 'Musician', desc: 'Grant Heroic Inspiration to allies after a Short or Long Rest.' },
  { id: 'savage_attacker', name: 'Savage Attacker', desc: 'Once per turn, roll weapon damage dice twice and use either result.' },
  { id: 'skilled', name: 'Skilled', desc: 'Gain proficiency in any combination of three skills or tools.' },
  { id: 'tavern_brawler', name: 'Tavern Brawler', desc: 'Enhanced unarmed strikes, push on hit, and improvised weapon mastery.' },
  { id: 'tough', name: 'Tough', desc: 'Your HP maximum increases by 2 for every character level.' },
];

export const POTION_BREWING_RECIPES = [
  {
    id: 'healing',
    name: 'Potion of Healing',
    goldCost: 25,
    days: 1,
    item: {
      name: 'Potion of Healing',
      type: 'consumable',
      slot: 'none',
      stats: { healing: 7 },
      identified: true,
      rarity: 'common',
      description: 'Brewed per SRD 5.2.1 rules. Restores 2d4+2 (avg 7) HP.',
    },
  },
  {
    id: 'greater_healing',
    name: 'Potion of Greater Healing',
    goldCost: 100,
    days: 2,
    item: {
      name: 'Potion of Greater Healing',
      type: 'consumable',
      slot: 'none',
      stats: { healing: 14 },
      identified: true,
      rarity: 'uncommon',
      description: 'Brewed per SRD 5.2.1 rules. Restores 4d4+4 (avg 14) HP.',
    },
  },
  {
    id: 'antitoxin',
    name: 'Antitoxin Vial',
    goldCost: 25,
    days: 1,
    item: {
      name: 'Antitoxin Vial',
      type: 'consumable',
      slot: 'none',
      stats: {},
      identified: true,
      rarity: 'common',
      description: 'Grants Advantage on saves against poison and clears mild toxins.',
    },
  },
];

export const SCROLL_SCRIBING_TABLE = {
  0: { goldCost: 15, days: 1 },
  1: { goldCost: 25, days: 1 },
  2: { goldCost: 100, days: 3 },
  3: { goldCost: 150, days: 5 },
  4: { goldCost: 1000, days: 10 },
  5: { goldCost: 1500, days: 25 },
};

export function getScrollScribingCost(spellLevel = 1) {
  const lvl = Math.max(0, Math.min(5, Math.floor(Number(spellLevel) || 0)));
  return SCROLL_SCRIBING_TABLE[lvl] || SCROLL_SCRIBING_TABLE[1];
}

function isDowntimeSafe(state = {}) {
  if (state.difficulty === 'Easy') return true;
  const loc = state.currentLocation || 'Aurelia Crossing';
  const env = state.locationEnvironment || state.worldGraph?.nodes?.[loc]?.environment || 'world';
  return env === 'town' || env === 'scifi' || /shrine|inn|tavern|sanctuary|temple|aurelia|vespera|helios/i.test(loc) || Boolean(state.safehouse?.owned);
}

export function canBrewPotion(state = {}, recipeId = 'healing') {
  const recipe = POTION_BREWING_RECIPES.find(r => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'Unknown potion recipe.' };
  if (!isDowntimeSafe(state)) return { ok: false, reason: 'Brewing requires a Safe Haven or downtime shelter.' };
  const gold = Number(state.resources?.gold) || 0;
  if (gold < recipe.goldCost) return { ok: false, reason: `Needs ${recipe.goldCost} gp (you have ${gold} gp).` };
  return { ok: true, recipe };
}

export function brewPotion(recipeId = 'healing') {
  const recipe = POTION_BREWING_RECIPES.find(r => r.id === recipeId) || POTION_BREWING_RECIPES[0];
  return {
    goldCost: recipe.goldCost,
    days: recipe.days,
    item: {
      ...recipe.item,
      id: `brew_${recipe.id}_${Date.now().toString(36)}`,
    },
  };
}

export function canScribeScroll(state = {}, spell = null) {
  if (!spell?.name) return { ok: false, reason: 'Choose a known spell to scribe.' };
  if (!isDowntimeSafe(state)) return { ok: false, reason: 'Scribing requires a Safe Haven or quiet desk.' };
  const cost = getScrollScribingCost(spell.level ?? 1);
  const gold = Number(state.resources?.gold) || 0;
  if (gold < cost.goldCost) return { ok: false, reason: `Needs ${cost.goldCost} gp (you have ${gold} gp).` };
  return { ok: true, cost };
}

export function scribeSpellScroll(spell = {}) {
  const cost = getScrollScribingCost(spell.level ?? 1);
  const spellName = String(spell.name || 'Spell').trim();
  return {
    goldCost: cost.goldCost,
    days: cost.days,
    item: {
      id: `scroll_${spellName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`,
      name: `Scroll of ${spellName}`,
      type: 'consumable',
      slot: 'none',
      stats: {},
      spells: [spellName],
      identified: true,
      rarity: (spell.level || 0) >= 3 ? 'rare' : (spell.level || 0) >= 2 ? 'uncommon' : 'common',
      description: `A single-use SRD 5.2.1 spell scroll inscribed with ${spellName} (Lv ${spell.level ?? 1}).`,
    },
  };
}
