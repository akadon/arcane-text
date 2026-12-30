export const SPELL_LISTS = {
  wizard: {
    cantrips: ['Fire Bolt', 'Ray of Frost', 'Mage Hand', 'Prestidigitation', 'Minor Illusion', 'Light', 'Mending', 'Message'],
    level1: ['Magic Missile', 'Shield', 'Detect Magic', 'Identify', 'Mage Armor', 'Burning Hands', 'Charm Person', 'Sleep', 'Feather Fall', 'Thunderwave'],
    level2: ['Invisibility', 'Misty Step', 'Scorching Ray', 'Mirror Image', 'Web', 'Darkness', 'Hold Person', 'Arcane Lock', 'Shatter'],
    level3: ['Fireball', 'Lightning Bolt', 'Fly', 'Counterspell', 'Dispel Magic', 'Haste', 'Slow', 'Major Image', 'Protection from Energy'],
  },
  cleric: {
    cantrips: ['Sacred Flame', 'Guidance', 'Light', 'Spare the Dying', 'Thaumaturgy', 'Resistance', 'Mending'],
    level1: ['Cure Wounds', 'Bless', 'Shield of Faith', 'Healing Word', 'Guiding Bolt', 'Sanctuary', 'Command', 'Detect Evil and Good'],
    level2: ['Spiritual Weapon', 'Lesser Restoration', 'Prayer of Healing', 'Hold Person', 'Silence', 'Zone of Truth', 'Aid', 'Augury'],
    level3: ['Spirit Guardians', 'Revivify', 'Mass Healing Word', 'Speak with Dead', 'Create Food and Water', 'Daylight', 'Remove Curse', 'Beacon of Hope'],
  },
  rogue: {
    cantrips: [],
    level1: ['Disguise Self', 'Silent Image', 'Charm Person'],
    level2: ['Invisibility', 'Pass Without Trace', 'Spider Climb'],
    level3: ['Major Image', 'Nondetection', 'Gaseous Form'],
  },
  fighter: {
    cantrips: [],
    level1: ['Compelled Duel', 'Heroism', 'Shield of Faith'],
    level2: ['Branding Smite', 'Magic Weapon', 'Warding Bond'],
    level3: ['Crusader\'s Mantle', 'Elemental Weapon', 'Revivify'],
  },
  warlock: {
    cantrips: ['Eldritch Blast', 'Minor Illusion', 'Prestidigitation', 'Mage Hand'],
    level1: ['Hex', 'Armor of Agathys', 'Witch Bolt', 'Hellish Rebuke', 'Charm Person'],
    level2: ['Misty Step', 'Darkness', 'Hold Person', 'Invisibility'],
    level3: ['Hunger of Hadar', 'Fly', 'Counterspell'],
  },
  ranger: {
    cantrips: [],
    level1: ['Goodberry', "Hunter's Mark", 'Cure Wounds'],
    level2: ['Pass Without Trace', 'Silence'],
    level3: ['Conjure Barrage', 'Daylight'],
  },
};

export function getSpellsForClass(className, casterLevel = 3) {
  const key = className?.toLowerCase();
  const aliases = { mage: 'wizard', warrior: 'fighter' };
  const cls = SPELL_LISTS[aliases[key] || key];
  if (!cls) return [];
  const spells = [...(cls.cantrips || [])];
  for (let i = 1; i <= Math.min(casterLevel, 9); i++) {
    const lvl = cls[`level${i}`];
    if (lvl) spells.push(...lvl);
  }
  return spells;
}

export function getSpellSlotsForLevel(className, characterLevel) {
  const fullCasters = ['wizard', 'mage', 'sorcerer', 'cleric', 'druid', 'bard', 'warlock'];
  const halfCasters = ['paladin', 'ranger', 'artificer'];
  const thirdCasters = ['rogue', 'fighter'];
  const cls = className?.toLowerCase();
  const isFull = fullCasters.includes(cls);
  const isHalf = halfCasters.includes(cls);
  const isThird = thirdCasters.includes(cls);
  const slots = { level1: { max: 0, used: 0 }, level2: { max: 0, used: 0 }, level3: { max: 0, used: 0 }, level4: { max: 0, used: 0 }, level5: { max: 0, used: 0 }, level6: { max: 0, used: 0 }, level7: { max: 0, used: 0 }, level8: { max: 0, used: 0 }, level9: { max: 0, used: 0 } };
  if (isThird && characterLevel < 3) return slots;
  if (isHalf && characterLevel < 2) return slots;
  if (!isFull && !isHalf && !isThird) return slots;

  const effectiveLevel = isFull ? characterLevel : isHalf ? Math.ceil(characterLevel / 2) : Math.floor(characterLevel / 3);
  if (effectiveLevel >= 1) slots.level1 = { max: 2, used: 0 };
  if (effectiveLevel >= 2) slots.level1 = { max: 3, used: 0 };
  if (effectiveLevel >= 3) { slots.level1 = { max: 4, used: 0 }; slots.level2 = { max: 2, used: 0 }; }
  if (effectiveLevel >= 5) { slots.level2 = { max: 3, used: 0 }; slots.level3 = { max: 2, used: 0 }; }
  if (effectiveLevel >= 7) { slots.level3 = { max: 3, used: 0 }; slots.level4 = { max: 1, used: 0 }; }
  if (effectiveLevel >= 9) { slots.level4 = { max: 3, used: 0 }; slots.level5 = { max: 1, used: 0 }; }
  return slots;
}
