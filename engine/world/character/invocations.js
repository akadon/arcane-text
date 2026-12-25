// --- Eldritch Invocations ---
export const ELDRITCH_INVOCATIONS = {
  agonizing_blast: {
    name: 'Agonizing Blast',
    description: 'Add your Charisma modifier to the damage of your Eldritch Blast.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  armor_of_shadows: {
    name: 'Armor of Shadows',
    description: 'Cast Mage Armor on yourself at will, without expending a spell slot or material components.',
  },
  ascendant_step: {
    name: 'Ascendant Step',
    description: 'Cast Levitate on yourself at will, without expending a spell slot or material components.',
    prerequisite: { level: 9 },
  },
  beast_speech: {
    name: 'Beast Speech',
    description: 'Cast Speak with Animals at will, without expending a spell slot.',
  },
  beguiling_influence: {
    name: 'Beguiling Influence',
    description: 'Gain proficiency in the Deception and Persuasion skills.',
  },
  bewitching_whispers: {
    name: 'Bewitching Whispers',
    description: 'Cast Compulsion once per long rest using a warlock spell slot.',
    prerequisite: { level: 7 },
  },
  book_of_ancient_secrets: {
    name: 'Book of Ancient Secrets',
    description: 'Learn 2 ritual spells from any class list. Add more ritual spells found during adventures. Cast them as rituals.',
    prerequisite: { pact: 'pact_of_the_tome' },
  },
  chains_of_carceri: {
    name: 'Chains of Carceri',
    description: 'Cast Hold Monster at will (targeting a celestial, fiend, or elemental) without expending a spell slot. Once per creature per long rest.',
    prerequisite: { level: 15, pact: 'pact_of_the_chain' },
  },
  cloak_of_flies: {
    name: 'Cloak of Flies',
    description: 'As a bonus action, surround yourself with a 5-foot aura of flies. Creatures in the aura take CHA mod poison damage, and you have advantage on Intimidation. Lasts until dismissed or incapacitated.',
    prerequisite: { level: 5 },
  },
  devils_sight: {
    name: 'Devil\'s Sight',
    description: 'See normally in darkness (both magical and non-magical) to a range of 120 feet.',
  },
  dreadful_word: {
    name: 'Dreadful Word',
    description: 'Cast Confusion once per long rest using a warlock spell slot.',
    prerequisite: { level: 7 },
  },
  eldritch_mind: {
    name: 'Eldritch Mind',
    description: 'You have advantage on Constitution saving throws to maintain concentration on a spell.',
  },
  eldritch_sight: {
    name: 'Eldritch Sight',
    description: 'Cast Detect Magic at will, without expending a spell slot.',
  },
  eldritch_spear: {
    name: 'Eldritch Spear',
    description: 'The range of your Eldritch Blast increases to 300 feet.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  eldritch_smite: {
    name: 'Eldritch Smite',
    description: 'Once per turn when you hit a creature with your pact weapon, expend a warlock spell slot to deal +1d8 force per spell level and knock it prone (Huge or smaller, no save).',
    prerequisite: { level: 5, pact: 'pact_of_the_blade' },
  },
  eyes_of_the_rune_keeper: {
    name: 'Eyes of the Rune Keeper',
    description: 'You can read all writing in any language.',
  },
  far_scribe: {
    name: 'Far Scribe',
    description: 'Write names in your Book of Shadows. While on the same plane, you can cast Sending to a named creature without expending a spell slot or material components.',
    prerequisite: { level: 5, pact: 'pact_of_the_tome' },
  },
  fiendish_vigor: {
    name: 'Fiendish Vigor',
    description: 'Cast False Life on yourself at will as a 1st-level spell, without expending a spell slot or material components.',
  },
  gaze_of_two_minds: {
    name: 'Gaze of Two Minds',
    description: 'Use your action to touch a willing humanoid and perceive through their senses until the end of your next turn (extendable each turn). You are blinded and deafened to your own surroundings.',
  },
  ghostly_gaze: {
    name: 'Ghostly Gaze',
    description: 'As an action, gain the ability to see through solid objects to a range of 30 feet (as X-ray vision) until the end of your next turn. Once per short or long rest.',
    prerequisite: { level: 7 },
  },
  gift_of_the_depths: {
    name: 'Gift of the Depths',
    description: 'Breathe underwater. Gain a swimming speed equal to your walking speed. Cast Water Breathing once per long rest.',
    prerequisite: { level: 5 },
  },
  gift_of_the_ever_living_ones: {
    name: 'Gift of the Ever-Living Ones',
    description: 'When your familiar is within 100 feet of you, any healing dice rolled for you are treated as maximum.',
    prerequisite: { pact: 'pact_of_the_chain' },
  },
  gift_of_the_protectors: {
    name: 'Gift of the Protectors',
    description: 'Write names in your Book of Shadows. When a named creature drops to 0 HP but is not killed outright, they drop to 1 HP instead. Once per name per long rest.',
    prerequisite: { level: 9, pact: 'pact_of_the_tome' },
  },
  grasp_of_hadar: {
    name: 'Grasp of Hadar',
    description: 'When you hit with Eldritch Blast, you can pull the target up to 10 feet closer to you.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  improved_pact_weapon: {
    name: 'Improved Pact Weapon',
    description: 'Your pact weapon counts as a +1 magic weapon (if not already magical with a +X bonus). You can use it as a spellcasting focus. You can summon a longbow, shortbow, light crossbow, or heavy crossbow as your pact weapon.',
    prerequisite: { pact: 'pact_of_the_blade' },
  },
  investment_of_the_chain_master: {
    name: 'Investment of the Chain Master',
    description: 'Your familiar gains: flying/swimming speed 40 ft, uses your spell DC for its abilities, damage resistance (reaction), bonus action to command it to Attack. It can attack as a bonus action for you.',
    prerequisite: { pact: 'pact_of_the_chain' },
  },
  lance_of_lethargy: {
    name: 'Lance of Lethargy',
    description: 'When you hit with Eldritch Blast, reduce the target\'s speed by 10 feet until the end of your next turn.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  lifedrinker: {
    name: 'Lifedrinker',
    description: 'When you hit with your pact weapon, deal bonus necrotic damage equal to your CHA modifier (minimum 1).',
    prerequisite: { level: 12, pact: 'pact_of_the_blade' },
  },
  maddening_hex: {
    name: 'Maddening Hex',
    description: 'As a bonus action, cause psychic damage equal to your CHA modifier to a creature under your Hex or curse within 30 feet, and to each creature you choose within 5 feet of it.',
    prerequisite: { level: 5 },
  },
  mask_of_many_faces: {
    name: 'Mask of Many Faces',
    description: 'Cast Disguise Self at will, without expending a spell slot.',
  },
  master_of_myriad_forms: {
    name: 'Master of Myriad Forms',
    description: 'Cast Alter Self at will, without expending a spell slot.',
    prerequisite: { level: 15 },
  },
  minions_of_chaos: {
    name: 'Minions of Chaos',
    description: 'Cast Conjure Elemental once per long rest using a warlock spell slot.',
    prerequisite: { level: 9 },
  },
  mire_the_mind: {
    name: 'Mire the Mind',
    description: 'Cast Slow once per long rest using a warlock spell slot.',
    prerequisite: { level: 5 },
  },
  misty_visions: {
    name: 'Misty Visions',
    description: 'Cast Silent Image at will, without expending a spell slot or material components.',
  },
  one_with_shadows: {
    name: 'One with Shadows',
    description: 'In dim light or darkness, use your action to become invisible until you move, take an action, or use a reaction.',
    prerequisite: { level: 5 },
  },
  otherworldly_leap: {
    name: 'Otherworldly Leap',
    description: 'Cast Jump on yourself at will, without expending a spell slot or material components.',
    prerequisite: { level: 9 },
  },
  protection_of_the_talisman: {
    name: 'Protection of the Talisman',
    description: 'When the wearer of your talisman fails a saving throw, they can add a d4 to the roll. Usable a number of times equal to your proficiency bonus per long rest.',
    prerequisite: { level: 7, pact: 'pact_of_the_talisman' },
  },
  rebuke_of_the_talisman: {
    name: 'Rebuke of the Talisman',
    description: 'When the wearer of your talisman is hit by an attacker you can see within 30 feet, use your reaction to deal psychic damage equal to your proficiency bonus to the attacker and push them 10 feet.',
    prerequisite: { pact: 'pact_of_the_talisman' },
  },
  relentless_hex: {
    name: 'Relentless Hex',
    description: 'As a bonus action, teleport up to 30 feet to an unoccupied space you can see within 5 feet of a creature cursed by your Hex or a warlock feature (such as Hexblade\'s Curse or Sign of Ill Omen).',
    prerequisite: { level: 7 },
  },
  repelling_blast: {
    name: 'Repelling Blast',
    description: 'When you hit a creature with Eldritch Blast, you can push them 10 feet away from you in a straight line.',
    prerequisite: { cantrip: 'eldritch_blast' },
  },
  sculptor_of_flesh: {
    name: 'Sculptor of Flesh',
    description: 'Cast Polymorph once per long rest using a warlock spell slot.',
    prerequisite: { level: 7 },
  },
  shroud_of_shadow: {
    name: 'Shroud of Shadow',
    description: 'Cast Invisibility at will, without expending a spell slot.',
    prerequisite: { level: 15 },
  },
  sign_of_ill_omen: {
    name: 'Sign of Ill Omen',
    description: 'Cast Bestow Curse once per long rest using a warlock spell slot.',
    prerequisite: { level: 5 },
  },
  thief_of_five_fates: {
    name: 'Thief of Five Fates',
    description: 'Cast Bane once per long rest using a warlock spell slot.',
  },
  thirsting_blade: {
    name: 'Thirsting Blade',
    description: 'When you take the Attack action with your pact weapon, you can attack twice instead of once.',
    prerequisite: { level: 5, pact: 'pact_of_the_blade' },
  },
  tomb_of_levistus: {
    name: 'Tomb of Levistus',
    description: 'As a reaction when you take damage, entomb yourself in ice. Gain 10 temporary HP per warlock level, which takes as much of the triggering damage as possible. You are incapacitated and your speed is 0 until the end of your next turn. Once per short or long rest.',
    prerequisite: { level: 5 },
  },
  tricksters_escape: {
    name: 'Trickster\'s Escape',
    description: 'Cast Freedom of Movement once per long rest without expending a spell slot.',
    prerequisite: { level: 7 },
  },
  undying_servitude: {
    name: 'Undying Servitude',
    description: 'Cast Animate Dead once per long rest without expending a spell slot. You can only have one undead from this invocation at a time.',
    prerequisite: { level: 5 },
  },
  visions_of_distant_realms: {
    name: 'Visions of Distant Realms',
    description: 'Cast Arcane Eye at will, without expending a spell slot.',
    prerequisite: { level: 15 },
  },
  voice_of_the_chain_master: {
    name: 'Voice of the Chain Master',
    description: 'Communicate telepathically with your familiar and perceive through its senses as long as you are on the same plane. Speak in your own voice through your familiar.',
    prerequisite: { pact: 'pact_of_the_chain' },
  },
  whispers_of_the_grave: {
    name: 'Whispers of the Grave',
    description: 'Cast Speak with Dead at will, without expending a spell slot.',
    prerequisite: { level: 9 },
  },
  witch_sight: {
    name: 'Witch Sight',
    description: 'See the true form of any shapechanger or creature concealed by illusion or transmutation magic within 30 feet.',
    prerequisite: { level: 15 },
  },
};

// --- Eldritch Invocation Helpers ---
export function getInvocationsForLevel(level) {
  // Number of invocations known scales with Warlock level
  if (level >= 17) return 8;
  if (level >= 15) return 7;
  if (level >= 12) return 6;
  if (level >= 9) return 5;
  if (level >= 7) return 4;
  if (level >= 5) return 3;
  if (level >= 2) return 2;
  return 0;
}

export function getAvailableInvocations(character, level) {
  if (!character) return [];
  const hasBlast = character.knownSpells?.includes('eldritch_blast') || character.knownCantrips?.includes('eldritch_blast');
  const pactBoon = character.pactBoon || (character.subclass ? null : null);

  return Object.entries(ELDRITCH_INVOCATIONS).filter(([, inv]) => {
    if (inv.prerequisite) {
      if (inv.prerequisite.level && level < inv.prerequisite.level) return false;
      if (inv.prerequisite.cantrip && inv.prerequisite.cantrip === 'eldritch_blast' && !hasBlast) return false;
      if (inv.prerequisite.pact && inv.prerequisite.pact !== pactBoon) return false;
    }
    return true;
  }).map(([id, data]) => ({ id, ...data }));
}

export function getInvocation(invocationId) {
  return ELDRITCH_INVOCATIONS[invocationId] || null;
}
