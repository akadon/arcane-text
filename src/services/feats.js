// D&D 5e Feats System and Multiclassing Rules

// --- Feats (30+ D&D 5e feats) ---
export const FEATS = {
  // Combat feats
  alert: {
    name: 'Alert',
    category: 'combat',
    description: '+5 to initiative, can\'t be surprised while conscious, hidden attackers don\'t get advantage',
    effects: { initiative: 5, cannotBeSurprised: true },
  },
  charger: {
    name: 'Charger',
    category: 'combat',
    description: 'When you Dash, you can make one melee attack or shove as a bonus action. +5 damage if you move 10+ feet before the attack.',
    effects: { chargeBonus: 5 },
  },
  crossbow_expert: {
    name: 'Crossbow Expert',
    category: 'combat',
    description: 'Ignore loading property of crossbows. No disadvantage for ranged attacks within 5ft. When you attack with a one-handed weapon, you can fire a hand crossbow as a bonus action.',
    effects: { ignoreLoading: true, noCloseDisadvantage: true, handCrossbowBonus: true },
  },
  defensive_duelist: {
    name: 'Defensive Duelist',
    category: 'combat',
    description: 'When wielding a finesse weapon, use your reaction to add proficiency bonus to AC against one melee attack.',
    prerequisite: { dex: 13 },
    effects: { defensiveDuelist: true },
  },
  dual_wielder: {
    name: 'Dual Wielder',
    category: 'combat',
    description: '+1 AC when dual-wielding. Use two-weapon fighting with non-light weapons. Draw or stow two weapons.',
    effects: { dualWieldAC: 1, dualWieldAny: true },
  },
  great_weapon_master: {
    name: 'Great Weapon Master',
    category: 'combat',
    description: 'On a crit or kill with a heavy melee weapon, make one extra attack as a bonus action. Can take -5 to hit for +10 damage with heavy weapons.',
    effects: { gwmBonusAttack: true, gwmPowerAttack: true },
  },
  heavy_armor_master: {
    name: 'Heavy Armor Master',
    category: 'combat',
    description: '+1 STR. While wearing heavy armor, reduce bludgeoning, piercing, and slashing damage from non-magical weapons by 3.',
    prerequisite: { heavyArmorProficiency: true },
    effects: { strBonus: 1, heavyArmorMaster: true },
  },
  lucky: {
    name: 'Lucky',
    category: 'combat',
    description: '3 luck points per long rest. Spend one to roll an extra d20 on an attack, save, or check and choose which to use. Can also use on enemy attack rolls against you.',
    effects: { luckPoints: 3 },
  },
  mage_slayer: {
    name: 'Mage Slayer',
    category: 'combat',
    description: 'When a creature within 5ft casts a spell, you can use your reaction to attack them. They have disadvantage on concentration saves from your damage.',
    effects: { mageSlayer: true },
  },
  martial_adept: {
    name: 'Martial Adept',
    category: 'combat',
    description: 'Learn 2 maneuvers from the Battle Master list. Gain 1 superiority die (d6).',
    effects: { superiorityDice: 1, superiorityDieSize: 6, maneuvers: 2 },
  },
  polearm_master: {
    name: 'Polearm Master',
    category: 'combat',
    description: 'When you attack with a glaive, halberd, or quarterstaff, make a bonus d4 attack with the butt end. Enemies provoke opportunity attacks when they enter your reach.',
    effects: { pamBonusAttack: true, pamReachOA: true },
  },
  sentinel: {
    name: 'Sentinel',
    category: 'combat',
    description: 'Hitting with an opportunity attack reduces speed to 0. Can make OAs even if enemy Disengages. When adjacent ally is attacked, can use reaction to attack the attacker.',
    effects: { sentinelStop: true, sentinelDisengage: true, sentinelProtect: true },
  },
  sharpshooter: {
    name: 'Sharpshooter',
    category: 'combat',
    description: 'Ranged attacks ignore half and three-quarters cover. No disadvantage at long range. Can take -5 to hit for +10 damage with ranged weapons.',
    effects: { sharpshooterCover: true, sharpshooterRange: true, sharpshooterPower: true },
  },
  shield_master: {
    name: 'Shield Master',
    category: 'combat',
    description: 'Can shove as a bonus action while wielding a shield. Add shield AC to DEX saves vs single-target effects. On successful DEX save for half damage, use reaction to take no damage.',
    effects: { shieldShove: true, shieldDexAC: true, shieldEvasion: true },
  },
  tough: {
    name: 'Tough',
    category: 'combat',
    description: '+2 HP per level. (Retroactive — gains 2 HP for each existing level when taken.)',
    effects: { hpPerLevel: 2 },
  },
  war_caster: {
    name: 'War Caster',
    category: 'combat',
    description: 'Advantage on concentration saves. Can perform somatic components with weapon/shield in hand. Can cast a spell as an opportunity attack instead of a melee attack.',
    prerequisite: { spellcasting: true },
    effects: { concentrationAdvantage: true, somaticWithWeapons: true, spellOA: true },
  },

  // Skill/Utility feats
  actor: {
    name: 'Actor',
    category: 'skill',
    description: '+1 CHA. Advantage on Deception and Performance checks when impersonating another person. Can mimic speech or sounds after 1 minute of listening.',
    effects: { chaBonus: 1, mimicVoice: true },
  },
  dungeon_delver: {
    name: 'Dungeon Delver',
    category: 'skill',
    description: 'Advantage on Perception and Investigation checks to find secret doors. Advantage on saves vs traps. Resistance to trap damage. Can search for traps at normal pace.',
    effects: { trapAdvantage: true, trapResistance: true, fastTrapSearch: true },
  },
  keen_mind: {
    name: 'Keen Mind',
    category: 'skill',
    description: '+1 INT. Always know which way is north. Always know time until next sunrise/sunset. Can accurately recall anything seen or heard in the past month.',
    effects: { intBonus: 1, eideticMemory: true, perfectDirection: true },
  },
  linguist: {
    name: 'Linguist',
    category: 'skill',
    description: '+1 INT. Learn 3 languages. Can create written ciphers (DC = INT + prof bonus to crack).',
    effects: { intBonus: 1, bonusLanguages: 3, ciphers: true },
  },
  observant: {
    name: 'Observant',
    category: 'skill',
    description: '+1 INT or WIS. +5 to passive Perception and passive Investigation. Can read lips if you can see the speaker and know the language.',
    effects: { intOrWisBonus: 1, passivePerceptionBonus: 5, passiveInvestigationBonus: 5, lipReading: true },
  },
  ritual_caster: {
    name: 'Ritual Caster',
    category: 'skill',
    description: 'Learn 2 level 1 ritual spells from one class (INT or WIS 13+). Can cast them as rituals. Find and add more ritual spells.',
    prerequisite: { int_or_wis: 13 },
    effects: { ritualCasting: true, ritualSpells: 2 },
  },
  skilled: {
    name: 'Skilled',
    category: 'skill',
    description: 'Gain proficiency in any 3 skills or tools.',
    effects: { bonusProficiencies: 3 },
  },
  skill_expert: {
    name: 'Skill Expert',
    category: 'skill',
    description: '+1 to any stat. Gain proficiency in one skill. Gain expertise (double proficiency) in one skill you are proficient in.',
    effects: { anyBonus: 1, skillProficiency: 1, skillExpertise: 1 },
  },
  tavern_brawler: {
    name: 'Tavern Brawler',
    category: 'skill',
    description: '+1 STR or CON. Proficient with improvised weapons and unarmed strikes (1d4 damage). When you hit with an unarmed strike or improvised weapon, can grapple as a bonus action.',
    effects: { strOrConBonus: 1, improvisedProficiency: true, unarmedDamage: 4, grappleBonus: true },
  },

  // Magic feats
  elemental_adept: {
    name: 'Elemental Adept',
    category: 'magic',
    description: 'Choose one damage type (acid, cold, fire, lightning, or thunder). Spells you cast ignore resistance to that type. Treat any 1 on damage dice as a 2.',
    prerequisite: { spellcasting: true },
    effects: { ignoreResistance: true, minDamage: 2 },
  },
  magic_initiate: {
    name: 'Magic Initiate',
    category: 'magic',
    description: 'Learn 2 cantrips and 1 first-level spell from any one class. Cast the 1st level spell once per long rest.',
    effects: { bonusCantrips: 2, bonusFirstLevelSpell: 1 },
  },
  spell_sniper: {
    name: 'Spell Sniper',
    category: 'magic',
    description: 'Double the range of ranged spell attacks. Ignore half and three-quarters cover for spell attacks. Learn one cantrip that requires an attack roll.',
    prerequisite: { spellcasting: true },
    effects: { spellRangeDouble: true, spellIgnoreCover: true, bonusAttackCantrip: 1 },
  },
  warcaster: {
    name: 'War Caster',  // alias
    category: 'magic',
    description: 'Advantage on concentration saves. Somatic components with weapons/shields. Spell as opportunity attack.',
    prerequisite: { spellcasting: true },
    effects: { concentrationAdvantage: true, somaticWithWeapons: true, spellOA: true },
  },

  // Racial feats
  elven_accuracy: {
    name: 'Elven Accuracy',
    category: 'racial',
    description: '+1 DEX, INT, WIS, or CHA. When you have advantage on an attack using DEX, INT, WIS, or CHA, reroll one of the dice.',
    prerequisite: { race: ['Elf', 'Half-Elf'] },
    effects: { elvenAccuracy: true, dexIntWisChaBonus: 1 },
  },
  dwarven_fortitude: {
    name: 'Dwarven Fortitude',
    category: 'racial',
    description: '+1 CON. When you take the Dodge action, you can spend one Hit Die to heal. Roll the die, add CON modifier, regain that many HP.',
    prerequisite: { race: ['Dwarf'] },
    effects: { conBonus: 1, dodgeHeal: true },
  },
};

// --- Feat Categories ---
export const FEAT_CATEGORIES = ['combat', 'skill', 'magic', 'racial'];

export function getFeatsByCategory(category) {
  return Object.entries(FEATS).filter(([, f]) => f.category === category);
}

export function getAvailableFeats(character, level) {
  const { race, class: className, stats, knownSpells, equipment } = character;
  const hasSpellcasting = className === 'Mage' || className === 'Cleric' || className === 'Warlock' ||
    (className === 'Ranger' && level >= 2) || (knownSpells?.length > 0);
  const hasHeavyArmor = className === 'Warrior' || (equipment && Object.values(equipment).some(e => e?.stats?.armor >= 14));

  return Object.entries(FEATS).filter(([, f]) => {
    if (!f.prerequisite) return true;

    // Stat prerequisites
    if (f.prerequisite.str && (stats.str || 10) < f.prerequisite.str) return false;
    if (f.prerequisite.dex && (stats.dex || 10) < f.prerequisite.dex) return false;
    if (f.prerequisite.int && (stats.int || 10) < f.prerequisite.int) return false;
    if (f.prerequisite.wis && (stats.wis || 10) < f.prerequisite.wis) return false;
    if (f.prerequisite.cha && (stats.cha || 10) < f.prerequisite.cha) return false;
    if (f.prerequisite.int_or_wis && (stats.int || 10) < f.prerequisite.int_or_wis && (stats.wis || 10) < f.prerequisite.int_or_wis) return false;

    // Race prerequisites
    if (f.prerequisite.race && !f.prerequisite.race.includes(race)) return false;

    // Class prerequisites
    if (f.prerequisite.spellcasting && !hasSpellcasting) return false;
    if (f.prerequisite.heavyArmorProficiency && !hasHeavyArmor) return false;

    return true;
  });
}

// --- Multiclassing ---
export const MULTICLASS_REQUIREMENTS = {
  Warrior:   { str_or_dex: 13 },
  Mage:      { int: 13 },
  Rogue:     { dex: 13 },
  Cleric:    { wis: 13 },
  Ranger:    { dex: 13, wis: 13 },
  Warlock:   { cha: 13 },
};

export const MULTICLASS_PROFICIENCIES = {
  Warrior:   { armor: ['light', 'medium', 'shields'], weapons: ['martial'], skills: 0, tools: 0 },
  Mage:      { armor: [], weapons: [], skills: 0, tools: 0 },
  Rogue:     { armor: ['light'], weapons: [], skills: 1, tools: ['thieves_tools'] },
  Cleric:    { armor: ['light', 'medium', 'shields'], weapons: [], skills: 0, tools: 0 },
  Ranger:    { armor: ['light', 'medium', 'shields'], weapons: [], skills: 1, tools: 0 },
  Warlock:   { armor: ['light'], weapons: ['simple'], skills: 0, tools: 0 },
};

export function canMulticlass(stats, targetClass) {
  const reqs = MULTICLASS_REQUIREMENTS[targetClass];
  if (!reqs) return false;
  if (reqs.str_or_dex && (stats.str || 10) < 13 && (stats.dex || 10) < 13) return false;
  if (reqs.str && (stats.str || 10) < 13) return false;
  if (reqs.dex && (stats.dex || 10) < 13) return false;
  if (reqs.int && (stats.int || 10) < 13) return false;
  if (reqs.wis && (stats.wis || 10) < 13) return false;
  if (reqs.cha && (stats.cha || 10) < 13) return false;
  return true;
}

export function getMulticlassSpellSlots(classes) {
  // Calculate combined caster level for multiclass spell slots
  let fullCasterLevels = 0;
  let halfCasterLevels = 0;
  let pactMagicLevels = 0;

  Object.entries(classes || {}).forEach(([className, classLevel]) => {
    if (['Mage', 'Cleric'].includes(className)) {
      fullCasterLevels += classLevel;
    } else if (['Ranger'].includes(className)) {
      halfCasterLevels += classLevel;
    } else if (['Warlock'].includes(className)) {
      pactMagicLevels += classLevel;
    }
  });

  const combinedLevel = fullCasterLevels + Math.floor(halfCasterLevels / 2);
  return { combinedLevel, pactMagicLevels };
}

// --- Feat Ability Score Modifiers ---
export function applyFeatStatBonuses(feats, stats) {
  const newStats = { ...stats };
  const featList = Array.isArray(feats) ? feats : [];

  for (const featKey of featList) {
    const feat = FEATS[featKey];
    if (!feat?.effects) continue;
    const e = feat.effects;

    if (e.strBonus) newStats.str = (newStats.str || 10) + e.strBonus;
    if (e.dexBonus) newStats.dex = (newStats.dex || 10) + e.dexBonus;
    if (e.conBonus) newStats.con = (newStats.con || 10) + e.conBonus;
    if (e.intBonus) newStats.int = (newStats.int || 10) + e.intBonus;
    if (e.wisBonus) newStats.wis = (newStats.wis || 10) + e.wisBonus;
    if (e.chaBonus) newStats.cha = (newStats.cha || 10) + e.chaBonus;
  }

  return newStats;
}

// --- Attunement ---
export const ATTUNEMENT_ITEMS = new Set([
  'ring_of_protection', 'cloak_of_elvenkind', 'wand_of_magic_missiles', 'amulet_of_health',
  'belt_of_giant_strength', 'boots_of_elvenkind', 'bracers_of_defense', 'cloak_of_displacement',
  'ring_of_evasion', 'ring_of_resistance', 'rod_of_the_pact_keeper', 'staff_of_power',
  'wand_of_web', 'winged_boots', 'headband_of_intellect', 'gauntlets_of_ogre_power',
  'cloak_of_protection', 'ring_of_invisibility', 'ring_of_spell_storing', 'ring_of_regeneration',
  'wand_of_fireballs', 'wand_of_lightning_bolts', 'staff_of_the_magi', 'robe_of_the_archmagi',
  'mantle_of_spell_resistance', 'pearl_of_power', 'rod_of_absorption', 'rod_of_rulership',
  'rod_of_security', 'scarlet_and_blue_ioun_stone', 'pale_green_ioun_stone', 'ring_of_djinni_summoning',
  'ring_of_elemental_command', 'ring_of_telekinesis', 'ring_of_x_ray_vision', 'ring_of_animal_influence',
  'ring_of_mind_shielding', 'ring_of_swimming', 'ring_of_water_walking', 'ring_of_warmth',
  'boots_of_speed', 'boots_of_striding_and_springing', 'boots_of_levitation', 'boots_of_the_winterlands',
  'bracers_of_archery', 'cloak_of_the_bat', 'cloak_of_the_manta_ray', 'cloak_of_arachnida',
  'gloves_of_missile_snaring', 'gloves_of_swimming_and_climbing', 'gloves_of_thievery',
  'hat_of_disguise', 'helm_of_comprehending_languages', 'helm_of_telepathy', 'helm_of_teleportation',
  'medallion_of_thoughts', 'necklace_of_adaptation', 'necklace_of_fireballs', 'periapt_of_health',
  'periapt_of_proof_against_poison', 'periapt_of_wound_closure', 'stone_of_good_luck',
  'weapon_of_warning', 'wand_of_binding', 'wand_of_enemy_detection', 'wand_of_fear',
  'wand_of_paralysis', 'wand_of_polymorph', 'wand_of_secrets', 'wand_of_wonder',
  'candle_of_invocation', 'crystal_ball', 'cubic_gate', 'horn_of_valhalla', 'talisman_of_pure_good',
  'talisman_of_ultimate_evil', 'talisman_of_the_sphere', 'amulet_of_proof_against_detection_and_location',
  'belt_of_dwarvenkind', 'dragon_scale_mail', 'dwarven_thrower', 'hammer_of_thunderbolts',
  'holy_avenger', 'instrument_of_the_bards', 'ioun_stone', 'javelin_of_lightning',
  'mace_of_disruption', 'mace_of_smiting', 'mace_of_terror', 'nine_lives_stealer',
  'oathbow', 'robe_of_scintillating_colors', 'robe_of_stars', 'robe_of_useful_items',
  'rod_of_alertness', 'scarab_of_protection', 'shield_of_missile_attraction', 'sphere_of_annihilation',
  'staff_of_charming', 'staff_of_fire', 'staff_of_frost', 'staff_of_healing', 'staff_of_striking',
  'staff_of_swarming_insects', 'staff_of_the_woodlands', 'staff_of_thunder_and_lightning',
  'staff_of_withering', 'sun_blade', 'sword_of_life_stealing', 'sword_of_wounding',
  'vorpal_sword', 'dagger_of_venom', 'defender', 'dragon_slayer', 'flame_tongue',
  'frost_brand', 'giant_slayer', 'luck_blade', 'nine_lives_stealer_weapon', 'scimitar_of_speed',
]);

export const ATTUNEMENT = {
  MAX_SLOTS: 3,

  requiresAttunement(itemId) {
    if (!itemId) return false;
    return ATTUNEMENT_ITEMS.has(itemId.toLowerCase());
  },

  getAttunedItemCount(character) {
    if (!character?.equipment) return 0;
    let count = 0;
    for (const itemId of Object.keys(character.equipment)) {
      if (this.requiresAttunement(itemId) && character.equipment[itemId]?.attuned) {
        count++;
      }
    }
    return count;
  },

  canAttune(character) {
    return this.getAttunedItemCount(character) < this.MAX_SLOTS;
  },

  getAvailableSlots(character) {
    return Math.max(0, this.MAX_SLOTS - this.getAttunedItemCount(character));
  },
};
