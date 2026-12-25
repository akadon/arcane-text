// --- Subclasses ---
export const SUBCLASSES = {
  warrior: {
    champion: {
      name: 'Champion',
      description: 'The archetypal Champion focuses on raw physical power honed to deadly perfection.',
      features: {
        3: { name: 'Improved Critical', description: 'Your weapon attacks score a critical hit on a roll of 19 or 20.' },
        7: { name: 'Remarkable Athlete', description: 'Add half your proficiency bonus (round up) to any STR/DEX/CON check that doesn\'t already use it.' },
        10: { name: 'Additional Fighting Style', description: 'Choose a second option from the Fighting Style class feature.' },
        15: { name: 'Superior Critical', description: 'Your weapon attacks score a critical hit on a roll of 18-20.' },
        18: { name: 'Survivor', description: 'At the start of each turn, regain 5+CON mod HP if below half HP (min 1).' },
      },
    },
    battle_master: {
      name: 'Battle Master',
      description: 'A student of martial techniques, using combat maneuvers to control the battlefield.',
      features: {
        3: [
          { name: 'Combat Superiority', description: 'Learn 3 Maneuvers. Gain 4 Superiority Dice (d8).' },
          { name: 'Student of War', description: 'Gain proficiency with one type of artisan\'s tools.' },
        ],
        7: { name: 'Know Your Enemy', description: 'Observe a creature for 1 minute to learn if it equals, exceeds, or is below you in two characteristics.' },
        10: { name: 'Improved Combat Superiority', description: 'Superiority dice become d10s. Learn 2 more Maneuvers.' },
        15: { name: 'Relentless', description: 'When you roll initiative with no superiority dice remaining, regain 1.' },
        18: { name: 'Improved Combat Superiority', description: 'Superiority dice become d12s.' },
      },
    },
    eldritch_knight: {
      name: 'Eldritch Knight',
      description: 'Combines martial mastery with arcane magic, weaving spells into combat.',
      features: {
        3: [
          { name: 'Spellcasting', description: 'Learn 2 Wizard cantrips and 3 Wizard spells (Abjuration/Evocation). Gain 2 level-1 spell slots.' },
          { name: 'Weapon Bond', description: 'Bond with up to 2 weapons. Summon bonded weapon as a bonus action.' },
        ],
        7: { name: 'War Magic', description: 'When you use your action to cast a cantrip, make one weapon attack as a bonus action.' },
        10: { name: 'Eldritch Strike', description: 'When you hit with a weapon attack, target has disadvantage on next save vs your spell.' },
        15: { name: 'Arcane Charge', description: 'After using Action Surge, teleport up to 30 feet.' },
        18: { name: 'Improved War Magic', description: 'When using action to cast a spell, make one weapon attack as a bonus action.' },
      },
    },
  },
  mage: {
    evoker: {
      name: 'Evoker (School of Evocation)',
      description: 'Focuses on the raw power of elemental magic, sculpting destructive spells to avoid allies.',
      features: {
        2: [
          { name: 'Evocation Savant', description: 'Time and gold spent to copy Evocation spells into your spellbook is halved.' },
          { name: 'Sculpt Spells', description: 'Create pockets of safety within your evocation spells. Choose 1+spell level creatures to automatically succeed their save and take no damage.' },
        ],
        6: { name: 'Potent Cantrip', description: 'Your damaging cantrips deal half damage even on a successful save (if the spell normally deals half on a save).' },
        10: { name: 'Empowered Evocation', description: 'Add your Intelligence modifier to one damage roll of any evocation spell you cast.' },
        14: { name: 'Overchannel', description: 'When you cast an evocation spell of 5th level or lower, you can deal maximum damage. The first use is free; each subsequent use before a long rest deals 2d12 necrotic damage per spell level.' },
      },
    },
    abjurer: {
      name: 'Abjurer (School of Abjuration)',
      description: 'Masters of protective magic, erecting wards and barriers to shield allies from harm.',
      features: {
        2: [
          { name: 'Abjuration Savant', description: 'Time and gold spent to copy Abjuration spells into your spellbook is halved.' },
          { name: 'Arcane Ward', description: 'Create a magical ward with HP equal to twice your wizard level + INT modifier. When you cast an abjuration spell of 1st level or higher, the ward regains HP equal to twice the spell\'s level.' },
        ],
        6: { name: 'Projected Ward', description: 'When a creature you can see within 30 feet takes damage, use your reaction to have your Arcane Ward absorb that damage instead. Remaining damage carries over if the ward breaks.' },
        10: { name: 'Improved Abjuration', description: 'When you cast an abjuration spell that requires an ability check (such as counterspell or dispel magic), add your proficiency bonus to that check.' },
        14: { name: 'Spell Resistance', description: 'You have advantage on saving throws against spells. You have resistance against damage from spells.' },
      },
    },
    diviner: {
      name: 'Diviner (School of Divination)',
      description: 'Seers who glimpse the future, using foreknowledge to shape fate and guide allies.',
      features: {
        2: [
          { name: 'Divination Savant', description: 'Time and gold spent to copy Divination spells into your spellbook is halved.' },
          { name: 'Portent', description: 'When you finish a long rest, roll 2d20 and record the results. You can replace any attack roll, saving throw, or ability check made by you or a creature you can see with one of these foretelling rolls before the roll is made. Each roll can be used only once.' },
        ],
        6: { name: 'Expert Divination', description: 'When you cast a divination spell of 2nd level or higher, you regain one expended spell slot of a level lower than the spell you cast. The regained slot cannot be higher than 5th level.' },
        10: { name: 'The Third Eye', description: 'Gain one of the following benefits until your next long rest: Darkvision 60 ft, Ethereal Sight 10 ft, See Invisibility 10 ft, or Comprehend Languages (read all languages).' },
        14: { name: 'Greater Portent', description: 'Roll 3d20 for your Portent feature instead of 2d20.' },
      },
    },
  },
  rogue: {
    thief: {
      name: 'Thief',
      description: 'The classic cutpurse and second-story expert, mastering agility, stealth, and the use of any magic item.',
      features: {
        3: [
          { name: 'Fast Hands', description: 'Use the bonus action from Cunning Action to make a Sleight of Hand check, disarm a trap/pick a lock with thieves\' tools, or take the Use an Object action.' },
          { name: 'Second-Story Work', description: 'Climbing no longer costs extra movement. Running jump distance increases by a number of feet equal to your DEX modifier.' },
        ],
        9: { name: 'Supreme Sneak', description: 'Advantage on Dexterity (Stealth) checks if you move no more than half your speed on the same turn.' },
        13: { name: 'Use Magic Device', description: 'You ignore all class, race, and level requirements on the use of magic items.' },
        17: { name: 'Thief\'s Reflexes', description: 'Take two turns during the first round of combat — one at your normal initiative and one at initiative minus 10.' },
      },
    },
    assassin: {
      name: 'Assassin',
      description: 'Masters of infiltration, disguise, and the deadly art of the surprise attack.',
      features: {
        3: [
          { name: 'Assassinate', description: 'Advantage on attack rolls against any creature that hasn\'t taken a turn in combat yet. Any hit against a surprised creature is a critical hit.' },
          { name: 'Bonus Proficiencies', description: 'Gain proficiency with the disguise kit and the poisoner\'s kit.' },
        ],
        9: { name: 'Infiltration Expertise', description: 'Create a false identity over 7 days and 25 gp, complete with history, profession, and affiliations. Others believe you are that person until given obvious proof otherwise.' },
        13: { name: 'Impostor', description: 'Mimic another person\'s speech, writing, and behavior after observing them for 3 hours. Advantage on Deception checks to avoid detection while impersonating them.' },
        17: { name: 'Death Strike', description: 'When you hit a surprised creature, it must make a CON save (DC 8 + DEX mod + prof bonus). On a failure, double the damage of your attack.' },
      },
    },
    arcane_trickster: {
      name: 'Arcane Trickster',
      description: 'Rogues who augment their skills with arcane magic, using an invisible mage hand to enhance their thievery.',
      features: {
        3: [
          { name: 'Spellcasting', description: 'Learn 3 Wizard cantrips (one must be Mage Hand) and 3 Wizard spells (Enchantment/Illusion only, except for certain level-up choices). Gain 2 level-1 spell slots.' },
          { name: 'Mage Hand Legerdemain', description: 'Your Mage Hand is invisible. Use it to pick pockets, disarm traps, or pick locks at range, and control it with your Cunning Action bonus action.' },
        ],
        9: { name: 'Magical Ambush', description: 'If you are hidden from a creature when you cast a spell on it, the creature has disadvantage on any saving throw it makes against the spell this turn.' },
        13: { name: 'Versatile Trickster', description: 'As a bonus action, designate a creature within 5 feet of your Mage Hand. Gain advantage on attack rolls against that creature until the end of your turn.' },
        17: { name: 'Spell Thief', description: 'When a creature casts a spell targeting you, use your reaction to force them to save using your spell DC. On a failure, negate the spell\'s effect against you and steal the knowledge of it for 8 hours (they cannot cast it during that time).' },
      },
    },
  },
  cleric: {
    life_domain: {
      name: 'Life Domain',
      description: 'The Life domain focuses on the vibrant positive energy that sustains all life. Gods of life promote vitality and health, healing the sick and protecting the weak.',
      features: {
        1: [
          { name: 'Disciple of Life', description: 'Your healing spells are more effective. When you use a spell of 1st level or higher to restore HP, the creature regains additional HP equal to 2 + the spell\'s level.' },
          { name: 'Bonus Proficiency', description: 'Gain proficiency with heavy armor.' },
        ],
        2: { name: 'Channel Divinity: Preserve Life', description: 'As an action, restore HP equal to 5 times your cleric level to creatures within 30 feet, divided among them as you choose. Cannot restore a creature above half its HP maximum.' },
        6: { name: 'Blessed Healer', description: 'When you cast a healing spell of 1st level or higher, you regain HP equal to 2 + the spell\'s level.' },
        8: { name: 'Divine Strike', description: 'Once per turn when you hit with a weapon attack, deal an extra 1d8 radiant damage. Increases to 2d8 at 14th level.' },
        17: { name: 'Supreme Healing', description: 'When you roll dice to restore HP with a spell, you always use the maximum possible result for each die.' },
      },
    },
    war_domain: {
      name: 'War Domain',
      description: 'War has many manifestations. Clerics of war gods channel martial prowess and divine fury to smite foes in battle.',
      features: {
        1: [
          { name: 'War Priest', description: 'When you take the Attack action, make one weapon attack as a bonus action. Usable WIS modifier times per long rest (minimum 1).' },
          { name: 'Bonus Proficiencies', description: 'Gain proficiency with martial weapons and heavy armor.' },
        ],
        2: { name: 'Channel Divinity: Guided Strike', description: 'When you make an attack roll, use Channel Divinity to gain a +10 bonus. You can choose to do so after seeing the roll but before the outcome is determined.' },
        6: { name: 'Channel Divinity: War God\'s Blessing', description: 'When an ally within 30 feet makes an attack roll, use your reaction to grant them a +10 bonus, expending your Channel Divinity.' },
        8: { name: 'Divine Strike', description: 'Once per turn when you hit with a weapon attack, deal an extra 1d8 damage of the weapon\'s type. Increases to 2d8 at 14th level.' },
        17: { name: 'Avatar of Battle', description: 'Gain resistance to non-magical bludgeoning, piercing, and slashing damage.' },
      },
    },
    knowledge_domain: {
      name: 'Knowledge Domain',
      description: 'Gods of knowledge value learning, understanding, and the pursuit of wisdom. Clerics of these deities study esoteric lore and collect ancient texts.',
      features: {
        1: [
          { name: 'Blessings of Knowledge', description: 'Learn two additional languages. Gain expertise (double proficiency) in two of: Arcana, History, Nature, or Religion.' },
          { name: 'Bonus Proficiencies', description: 'No additional armor or weapon proficiencies beyond base cleric.' },
        ],
        2: { name: 'Channel Divinity: Knowledge of the Ages', description: 'As an action, gain proficiency in one skill or tool of your choice for 10 minutes.' },
        6: { name: 'Channel Divinity: Read Thoughts', description: 'As an action, read the surface thoughts of a creature within 60 feet. You may also cast Suggestion on the target without expending a spell slot (WIS save negates).' },
        8: { name: 'Potent Spellcasting', description: 'Add your Wisdom modifier to the damage you deal with any cleric cantrip.' },
        17: { name: 'Visions of the Past', description: 'Spend 1 minute meditating near an object or location to see visions of past events there, extending back days, years, or centuries based on the time spent meditating.' },
      },
    },
  },
  ranger: {
    hunter: {
      name: 'Hunter',
      description: 'The Hunter specializes in fighting the threats of the wilds, from rampaging ogres to massing hordes of orcs to towering giants.',
      features: {
        3: { name: 'Hunter\'s Prey', description: 'Choose one: Colossus Slayer (1/turn, +1d8 damage to wounded creature), Giant Killer (reaction to attack Large+ creature that attacks or misses you), or Horde Breaker (extra attack against different adjacent creature 1/turn).' },
        7: { name: 'Defensive Tactics', description: 'Choose one: Escape the Horde (opportunity attacks vs you have disadvantage), Multiattack Defense (+4 AC against subsequent attacks from same creature), or Steel Will (advantage on saves vs frightened).' },
        11: { name: 'Multiattack', description: 'Choose one: Volley (ranged attack against any number of creatures in a 10-foot-radius, one attack per target) or Whirlwind Attack (melee attack against any number of creatures within 5 feet, one attack per target).' },
        15: { name: 'Superior Hunter\'s Defense', description: 'Choose one: Evasion (no damage on successful DEX saves, half on fail), Stand Against the Tide (redirect a missed melee attack to another creature), or Uncanny Dodge (reaction to halve damage from attacker you can see).' },
      },
    },
    beast_master: {
      name: 'Beast Master',
      description: 'The Beast Master forms a mystical bond with a loyal animal companion, fighting alongside it as a deadly pair.',
      features: {
        3: { name: 'Ranger\'s Companion', description: 'Gain a beast companion (CR 1/4 max, Medium or smaller). It obeys your commands and acts on your initiative. Sacrifice one of your attacks to command it to Attack. If it dies, bond with a new beast over 8 hours.' },
        7: { name: 'Exceptional Training', description: 'As a bonus action, command your companion to Dash, Disengage, Dodge, or Help. The companion\'s attacks count as magical for overcoming resistance and immunity.' },
        11: { name: 'Bestial Fury', description: 'When you command your beast companion to take the Attack action, it makes two attacks instead of one.' },
        15: { name: 'Share Spells', description: 'When you cast a spell targeting yourself, it also affects your beast companion if the companion is within 30 feet of you.' },
      },
    },
    gloom_stalker: {
      name: 'Gloom Stalker',
      description: 'Gloom Stalkers are at home in the darkest places, ambushing foes from the shadows with supernatural speed.',
      features: {
        3: [
          { name: 'Dread Ambusher', description: 'Add WIS modifier to initiative rolls. On your first turn of combat, your speed increases by 10 feet, and if you take the Attack action, make one additional weapon attack that deals an extra 1d8 damage on a hit.' },
          { name: 'Umbral Sight', description: 'Gain darkvision out to 60 feet (or extend existing darkvision by 30 feet). While in darkness, you are invisible to any creature that relies on darkvision to see you.' },
        ],
        7: { name: 'Iron Mind', description: 'Gain proficiency in Wisdom saving throws. If already proficient, gain proficiency in Intelligence or Charisma saves instead.' },
        11: { name: 'Stalker\'s Flurry', description: 'Once on each of your turns when you miss with a weapon attack, you can make another weapon attack as part of the same action.' },
        15: { name: 'Shadowy Dodge', description: 'When a creature you can see attacks you, use your reaction to impose disadvantage on the attack roll.' },
      },
    },
  },
  warlock: {
    fiend_patron: {
      name: 'The Fiend',
      description: 'You have made a pact with a fiend from the lower planes, a being whose aims are evil, even if you strive against those aims.',
      features: {
        1: { name: 'Dark One\'s Blessing', description: 'When you reduce a hostile creature to 0 HP, gain temporary HP equal to your CHA modifier + your warlock level (minimum 1).' },
        6: { name: 'Dark One\'s Own Luck', description: 'When you make an ability check or saving throw, add a d10 to the roll. Usable after seeing the initial roll but before the outcome is determined. Once per short or long rest.' },
        10: { name: 'Fiendish Resilience', description: 'Choose one damage type when you finish a short or long rest. Gain resistance to that damage type until you choose a different one. Magical/silvered weapons bypass this for bludgeoning, piercing, and slashing.' },
        14: { name: 'Hurl Through Hell', description: 'When you hit a creature with an attack, send it through the lower planes. The target vanishes (incapacitated) until the end of your next turn, then returns taking 10d10 psychic damage. Once per long rest.' },
      },
    },
    archfey_patron: {
      name: 'The Archfey',
      description: 'Your patron is a lord or lady of the fey, a being of legendary power and inscrutable motives who revels in trickery and charm.',
      features: {
        1: { name: 'Fey Presence', description: 'As an action, force creatures in a 10-foot cube originating from you to make a WIS save or be charmed or frightened (your choice) until the end of your next turn. Once per short or long rest.' },
        6: { name: 'Misty Escape', description: 'When you take damage, use your reaction to turn invisible and teleport up to 60 feet to an unoccupied space you can see. Remain invisible until the start of your next turn or until you attack or cast a spell. Once per short or long rest.' },
        10: { name: 'Beguiling Defenses', description: 'You are immune to being charmed. When another creature attempts to charm you, you can use your reaction to attempt to turn the charm back on that creature.' },
        14: { name: 'Dark Delirium', description: 'As an action, plunge a creature you can see within 60 feet into an illusory realm. It is incapacitated, perceiving only itself, illusory terrain, and a menacing creature. Lasts 1 minute (concentration), WIS save each turn to end. Once per short or long rest.' },
      },
    },
    great_old_one: {
      name: 'The Great Old One',
      description: 'Your patron is a mysterious entity from beyond reality — an inscrutable being from the Far Realm whose power warps minds and defies understanding.',
      features: {
        1: { name: 'Awakened Mind', description: 'Communicate telepathically with any creature you can see within 30 feet that understands at least one language. The creature can respond telepathically.' },
        6: { name: 'Entropic Ward', description: 'When a creature makes an attack roll against you, use your reaction to impose disadvantage. If the attack misses, your next attack against that creature has advantage. Once per short or long rest.' },
        10: { name: 'Thought Shield', description: 'Your thoughts cannot be read unless you allow it. You have resistance to psychic damage. When a creature deals psychic damage to you, it takes the same amount of damage.' },
        14: { name: 'Create Thrall', description: 'Touch an incapacitated humanoid. It is charmed by you indefinitely. You can communicate with it telepathically across any distance on the same plane. Once per long rest, or remove charm from an existing thrall to use again.' },
      },
    },
  },
};
