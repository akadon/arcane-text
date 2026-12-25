import { SUBCLASSES } from './subclasses.js';

// --- Fighting Styles ---
export const FIGHTING_STYLES = {
  archery: { name: 'Archery', description: '+2 bonus to attack rolls with ranged weapons', bonus: { rangedAttack: 2 } },
  defense: { name: 'Defense', description: '+1 bonus to AC while wearing armor', bonus: { ac: 1 } },
  dueling: { name: 'Dueling', description: '+2 damage when wielding one one-handed weapon', bonus: { oneHandDamage: 2 } },
  great_weapon_fighting: { name: 'Great Weapon Fighting', description: 'Reroll 1s and 2s on damage dice with two-handed weapons', bonus: { rerollOnes: true } },
  protection: { name: 'Protection', description: 'Use shield to impose disadvantage on attacks against adjacent allies', bonus: { protection: true } },
  two_weapon_fighting: { name: 'Two-Weapon Fighting', description: 'Add ability modifier to off-hand weapon damage', bonus: { offHandMod: true } },
  blind_fighting: { name: 'Blind Fighting', description: 'Blindsight 10 feet, see invisible creatures within that range', bonus: { blindsight: 10 } },
  interception: { name: 'Interception', description: 'Use reaction to reduce damage to ally within 5 feet by 1d10+prof', bonus: { interception: true } },
  superior_technique: { name: 'Superior Technique', description: 'Learn one Battle Master maneuver, gain 1d6 superiority die', bonus: { maneuver: 1 } },
  thrown_weapon_fighting: { name: 'Thrown Weapon Fighting', description: '+2 damage with thrown weapons, draw as part of attack', bonus: { thrownDamage: 2 } },
  unarmed_fighting: { name: 'Unarmed Fighting', description: 'Unarmed strikes deal 1d6+STR (1d8 if both hands free)', bonus: { unarmedDie: 6 } },
};

// --- Sneak Attack Scaling ---
export const SNEAK_ATTACK_DICE = {
  1: '1d6', 2: '1d6', 3: '2d6', 4: '2d6', 5: '3d6', 6: '3d6', 7: '4d6', 8: '4d6', 9: '5d6', 10: '5d6',
  11: '6d6', 12: '6d6', 13: '7d6', 14: '7d6', 15: '8d6', 16: '8d6', 17: '9d6', 18: '9d6', 19: '10d6', 20: '10d6',
};

// --- Channel Divinity Options ---
export const CHANNEL_DIVINITY = {
  turn_undead: { name: 'Turn Undead', description: 'Undead within 30 feet make WIS save or flee for 1 minute', uses: 'scaling' },
  preserve_life: { name: 'Preserve Life', description: 'Restore 5 x cleric level HP to creatures within 30 feet (max half HP each)', uses: 1 },
  guided_strike: { name: 'Guided Strike', description: '+10 bonus to an attack roll', uses: 1 },
  war_gods_blessing: { name: 'War God\'s Blessing', description: 'Grant +10 to an ally\'s attack roll as a reaction', uses: 1 },
  knowledge_of_the_ages: { name: 'Knowledge of the Ages', description: 'Gain proficiency in one skill or tool for 10 minutes', uses: 1 },
  read_thoughts: { name: 'Read Thoughts', description: 'Read surface thoughts of one creature, may cast Suggestion', uses: 1 },
};

// --- Ritual Spells ---
export const RITUAL_SPELLS = new Set([
  'alarm', 'comprehend_languages', 'detect_magic', 'detect_poison_and_disease', 'find_familiar', 'identify',
  'illusory_script', 'purify_food_and_drink', 'speak_with_animals', 'tensor\'s_floating_disk', 'unseen_servant',
  'animal_messenger', 'augury', 'beast_sense', 'gentle_repose', 'locate_animals_or_plants', 'magic_mouth',
  'silence', 'skywrite', 'feign_death', 'leomund\'s_tiny_hut', 'meld_into_stone', 'phantom_steed',
  'water_breathing', 'water_walk', 'divination', 'commune', 'commune_with_nature', 'contact_other_plane',
  'forbiddance', 'telepathic_bond', 'drawmij\'s_instant_summons',
]);

// --- Subclass Helper Functions ---
export function getSubclassForClass(className, subclassId) {
  const classKey = className.toLowerCase();
  const subclasses = SUBCLASSES[classKey];
  if (!subclasses) return null;
  return subclasses[subclassId] || null;
}

export function getSubclassFeature(className, subclassId, level) {
  const subclass = getSubclassForClass(className, subclassId);
  if (!subclass) return [];
  return Object.entries(subclass.features)
    .filter(([lvl]) => Number(lvl) <= level)
    .sort(([a], [b]) => Number(a) - Number(b))
    .flatMap(([lvl, feature]) =>
      (Array.isArray(feature) ? feature : [feature]).map(f => ({ level: Number(lvl), ...f }))
    );
}

export function getSubclassesForClass(className) {
  const classKey = className.toLowerCase();
  const subclasses = SUBCLASSES[classKey];
  if (!subclasses) return [];
  return Object.entries(subclasses).map(([id, data]) => ({ id, ...data }));
}

export function isRitualSpell(spellName) {
  if (!spellName) return false;
  return RITUAL_SPELLS.has(spellName.toLowerCase());
}

export function getFightingStyleBonus(styleName) {
  const style = FIGHTING_STYLES[styleName];
  return style ? style.bonus : null;
}

export function channelDivinityUses(level) {
  if (level >= 18) return 3;
  if (level >= 6) return 2;
  return 1;
}
