import { abilityMod, rollD20, rollExpression } from './dice-engine';

export const SPELLCASTING_ABILITY = {
  mage: 'int', wizard: 'int', cleric: 'wis', druid: 'wis', warlock: 'cha',
  ranger: 'wis', paladin: 'cha', bard: 'cha', sorcerer: 'cha',
  rogue: 'int', fighter: 'int',
};

const spell = (data) => ({
  castingTime: '1 action',
  range: '60 feet',
  duration: 'Instantaneous',
  concentration: false,
  ritual: false,
  attack: false,
  save: null,
  half: false,
  addMod: false,
  upcastDice: null,
  classes: ['mage'],
  ...data,
});

export const SPELLS = {
  'fire bolt': spell({
    name: 'Fire Bolt', level: 0, school: 'Evocation', classes: ['mage'], attack: true,
    cantripDice: ['1d10', '2d10', '3d10', '4d10'], damageType: 'fire',
    description: 'Hurl a mote of fire. Make a ranged spell attack; on a hit, deal fire damage.',
  }),
  'ray of frost': spell({
    name: 'Ray of Frost', level: 0, school: 'Evocation', classes: ['mage'], attack: true,
    cantripDice: ['1d8', '2d8', '3d8', '4d8'], damageType: 'cold',
    description: 'A beam of cold light. On a hit it deals cold damage and slows the target.',
  }),
  'sacred flame': spell({
    name: 'Sacred Flame', level: 0, school: 'Evocation', classes: ['cleric'], save: 'dex',
    cantripDice: ['1d8', '2d8', '3d8', '4d8'], damageType: 'radiant',
    description: 'Flame-like radiance descends on a creature; a DEX save avoids it.',
  }),
  'eldritch blast': spell({
    name: 'Eldritch Blast', level: 0, school: 'Evocation', classes: ['warlock'], attack: true,
    cantripDice: ['1d10', '2d10', '3d10', '4d10'], damageType: 'force',
    description: 'A beam of crackling energy. Make a ranged spell attack for force damage.',
  }),
  guidance: spell({
    name: 'Guidance', level: 0, school: 'Divination', classes: ['cleric'], concentration: true,
    effect: { kind: 'bonus', dice: '1d4', scope: 'check', duration: '1 minute' },
    description: 'Touch a creature; it adds 1d4 to one ability check before the spell ends.',
  }),
  'mage hand': spell({
    name: 'Mage Hand', level: 0, school: 'Conjuration', classes: ['mage'],
    effect: { kind: 'utility', text: 'A spectral hand manipulates objects up to 10 pounds within 30 feet.' },
    description: 'A spectral, floating hand appears at a point you choose.',
  }),
  prestidigitation: spell({
    name: 'Prestidigitation', level: 0, school: 'Transmutation', classes: ['mage', 'warlock'],
    effect: { kind: 'utility', text: 'Minor magical tricks: sparks, sounds, smells, cleaning, and small illusions.' },
    description: 'A harmless sensory trick or minor magical effect.',
  }),
  'minor illusion': spell({
    name: 'Minor Illusion', level: 0, school: 'Illusion', classes: ['mage', 'warlock'],
    effect: { kind: 'utility', text: 'Create a sound or an object illusion within 30 feet.' },
    description: 'Create a sound or a small illusory object.',
  }),
  light: spell({
    name: 'Light', level: 0, school: 'Evocation', classes: ['mage', 'cleric'],
    effect: { kind: 'light' }, description: 'An object sheds bright light in a 20-foot radius.',
  }),
  mending: spell({
    name: 'Mending', level: 0, school: 'Transmutation', classes: ['mage', 'cleric'],
    effect: { kind: 'utility', text: 'Repairs a single break or tear in an object.' },
    description: 'Repair a single break or tear in an object.',
  }),
  message: spell({
    name: 'Message', level: 0, school: 'Transmutation', classes: ['mage'],
    effect: { kind: 'utility', text: 'Whisper a message to a creature within 120 feet; only it hears you.' },
    description: 'Point at a creature and whisper a message only it can hear.',
  }),
  'spare the dying': spell({
    name: 'Spare the Dying', level: 0, school: 'Necromancy', classes: ['cleric'],
    effect: { kind: 'stabilize' }, description: 'Stabilize a living creature at 0 hit points.',
  }),
  thaumaturgy: spell({
    name: 'Thaumaturgy', level: 0, school: 'Transmutation', classes: ['cleric'],
    effect: { kind: 'utility', text: 'A minor supernatural omen: a tremor, a booming voice, or flickering flames.' },
    description: 'Manifest a minor supernatural sign.',
  }),
  resistance: spell({
    name: 'Resistance', level: 0, school: 'Abjuration', classes: ['cleric'], concentration: true,
    effect: { kind: 'bonus', dice: '1d4', scope: 'save', duration: '1 minute' },
    description: 'A creature adds 1d4 to one saving throw before the spell ends.',
  }),

  'magic missile': spell({
    name: 'Magic Missile', level: 1, school: 'Evocation', classes: ['mage'], damageType: 'force',
    dice: '3d4+3', upcastDice: '1d4+1', auto: true,
    description: 'Three glowing darts strike unerringly for force damage; each extra level adds a dart.',
  }),
  shield: spell({
    name: 'Shield', level: 1, school: 'Abjuration', classes: ['mage'], castingTime: '1 reaction',
    effect: { kind: 'buff', ac: 5, duration: '1 round' },
    description: 'A barrier of force grants +5 AC until the start of your next turn.',
  }),
  'detect magic': spell({
    name: 'Detect Magic', level: 1, school: 'Divination', classes: ['mage', 'cleric'], ritual: true, concentration: true,
    effect: { kind: 'detect_magic' }, description: 'Sense magic within 30 feet and learn its school.',
  }),
  identify: spell({
    name: 'Identify', level: 1, school: 'Divination', classes: ['mage'], ritual: true,
    effect: { kind: 'identify' }, description: 'Learn the properties of a magic item; curses remain hidden.',
  }),
  'mage armor': spell({
    name: 'Mage Armor', level: 1, school: 'Abjuration', classes: ['mage'],
    effect: { kind: 'buff', ac: 0, acMode: 'set', base: 13, duration: '8 hours' },
    description: 'An invisible force surrounds you; base AC becomes 13 + DEX.',
  }),
  'burning hands': spell({
    name: 'Burning Hands', level: 1, school: 'Evocation', classes: ['mage'], save: 'dex', half: true,
    dice: '3d6', upcastDice: '1d6', damageType: 'fire',
    description: 'A cone of flame erupts from your hands; DEX save for half.',
  }),
  'charm person': spell({
    name: 'Charm Person', level: 1, school: 'Enchantment', classes: ['mage', 'warlock'], save: 'wis',
    effect: { kind: 'condition', condition: 'charmed', duration: '1 hour' },
    description: 'A humanoid must make a WIS save or be charmed by you.',
  }),
  sleep: spell({
    name: 'Sleep', level: 1, school: 'Enchantment', classes: ['mage'],
    effect: { kind: 'utility', text: 'Creatures with the lowest current HP fall unconscious.' },
    description: 'A wave of drowsiness puts weaker creatures to sleep.',
  }),
  'feather fall': spell({
    name: 'Feather Fall', level: 1, school: 'Transmutation', classes: ['mage'], castingTime: '1 reaction',
    effect: { kind: 'utility', text: 'Falling creatures descend at 60 feet per round and take no fall damage.' },
    description: 'Slow the fall of up to five creatures.',
  }),
  thunderwave: spell({
    name: 'Thunderwave', level: 1, school: 'Evocation', classes: ['mage'], save: 'con', half: true,
    dice: '2d8', upcastDice: '1d8', damageType: 'thunder',
    description: 'A wave of thunder pushes creatures away; CON save for half.',
  }),
  'cure wounds': spell({
    name: 'Cure Wounds', level: 1, school: 'Evocation', classes: ['cleric'], heal: true, dice: '1d8',
    addMod: true, upcastDice: '1d8', description: 'Touch a creature and restore hit points.',
  }),
  bless: spell({
    name: 'Bless', level: 1, school: 'Enchantment', classes: ['cleric'], concentration: true,
    effect: { kind: 'bonus', dice: '1d4', scope: 'attack_save', duration: '1 minute' },
    description: 'Up to three creatures add 1d4 to attack rolls and saving throws.',
  }),
  'shield of faith': spell({
    name: 'Shield of Faith', level: 1, school: 'Abjuration', classes: ['cleric'], concentration: true,
    effect: { kind: 'buff', ac: 2, duration: '10 minutes' },
    description: 'A shimmering field grants +2 AC.',
  }),
  'healing word': spell({
    name: 'Healing Word', level: 1, school: 'Evocation', classes: ['cleric'], castingTime: '1 bonus action',
    heal: true, dice: '1d4', addMod: true, upcastDice: '1d4', range: '60 feet',
    description: 'A word of healing restores a creature at range.',
  }),
  'guiding bolt': spell({
    name: 'Guiding Bolt', level: 1, school: 'Evocation', classes: ['cleric'], attack: true,
    dice: '4d6', upcastDice: '1d6', damageType: 'radiant',
    description: 'A flash of light streaks toward a creature; the next attack against it has advantage.',
  }),
  sanctuary: spell({
    name: 'Sanctuary', level: 1, school: 'Abjuration', classes: ['cleric'], castingTime: '1 bonus action',
    effect: { kind: 'buff', ac: 0, duration: '1 minute' },
    description: 'Creatures attacking the warded creature must first make a WIS save.',
  }),
  command: spell({
    name: 'Command', level: 1, school: 'Enchantment', classes: ['cleric'], save: 'wis',
    effect: { kind: 'condition', condition: 'incapacitated', duration: '1 turn' },
    description: 'A one-word command forces a WIS save or compels obedience.',
  }),
  hex: spell({
    name: 'Hex', level: 1, school: 'Enchantment', classes: ['warlock'], concentration: true,
    effect: { kind: 'bonus_damage', dice: '1d6', damageType: 'necrotic', duration: '1 hour' },
    description: 'Curse a creature; your attacks deal an extra 1d6 necrotic damage to it.',
  }),
  'armor of agathys': spell({
    name: 'Armor of Agathys', level: 1, school: 'Abjuration', classes: ['warlock'],
    effect: { kind: 'temp_hp', value: 5, retaliation: 5, duration: '1 hour' },
    description: 'A protective frost grants 5 temporary HP and damages attackers.',
  }),
  'witch bolt': spell({
    name: 'Witch Bolt', level: 1, school: 'Evocation', classes: ['warlock'], attack: true,
    dice: '1d12', upcastDice: '1d12', damageType: 'lightning', concentration: true,
    description: 'A beam of crackling lightning tether you to the target.',
  }),
  'hellish rebuke': spell({
    name: 'Hellish Rebuke', level: 1, school: 'Evocation', classes: ['warlock'], castingTime: '1 reaction',
    save: 'dex', dice: '2d10', upcastDice: '1d10', damageType: 'fire',
    description: 'A creature that damaged you is engulfed in hellfire; DEX save for half.',
  }),

  invisibility: spell({
    name: 'Invisibility', level: 2, school: 'Illusion', classes: ['mage', 'warlock'], concentration: true,
    effect: { kind: 'condition', condition: 'invisible', duration: '1 hour' },
    description: 'A creature becomes invisible until the spell ends.',
  }),
  'misty step': spell({
    name: 'Misty Step', level: 2, school: 'Conjuration', classes: ['mage', 'warlock'], castingTime: '1 bonus action',
    effect: { kind: 'teleport', range: '30 feet' },
    description: 'Teleport up to 30 feet to an unoccupied space you can see.',
  }),
  'scorching ray': spell({
    name: 'Scorching Ray', level: 2, school: 'Evocation', classes: ['mage'], attack: true,
    dice: '6d6', upcastDice: '2d6', damageType: 'fire',
    description: 'Three rays of fire; make a spell attack for each.',
  }),
  'mirror image': spell({
    name: 'Mirror Image', level: 2, school: 'Illusion', classes: ['mage'],
    effect: { kind: 'buff', ac: 0, mirror: true, duration: '1 minute' },
    description: 'Three illusory duplicates make attacks against you unreliable.',
  }),
  web: spell({
    name: 'Web', level: 2, school: 'Conjuration', classes: ['mage'], save: 'dex', concentration: true,
    effect: { kind: 'condition', condition: 'restrained', duration: '1 hour' },
    description: 'Thick webs fill a 20-foot cube; DEX save or be restrained.',
  }),
  darkness: spell({
    name: 'Darkness', level: 2, school: 'Evocation', classes: ['mage', 'warlock'], concentration: true,
    effect: { kind: 'utility', text: 'Magical darkness fills a 15-foot radius.' },
    description: 'Magical darkness spreads from a point you choose.',
  }),
  'hold person': spell({
    name: 'Hold Person', level: 2, school: 'Enchantment', classes: ['mage', 'cleric', 'warlock'],
    save: 'wis', concentration: true, effect: { kind: 'condition', condition: 'paralyzed', duration: '1 minute' },
    description: 'A humanoid must make a WIS save or be paralyzed.',
  }),
  shatter: spell({
    name: 'Shatter', level: 2, school: 'Evocation', classes: ['mage'], save: 'con', half: true,
    dice: '3d8', upcastDice: '1d8', damageType: 'thunder',
    description: 'A sudden ringing noise tears through a 10-foot radius; CON save for half.',
  }),
  'spiritual weapon': spell({
    name: 'Spiritual Weapon', level: 2, school: 'Evocation', classes: ['cleric'], attack: true,
    dice: '1d8', addMod: true, upcastDice: '1d8', damageType: 'force', castingTime: '1 bonus action',
    description: 'A spectral weapon attacks at range for force damage.',
  }),
  'lesser restoration': spell({
    name: 'Lesser Restoration', level: 2, school: 'Abjuration', classes: ['cleric'],
    effect: { kind: 'cleanse', conditions: ['blinded', 'deafened', 'paralyzed', 'poisoned'] },
    description: 'End one disease or one condition afflicting a creature.',
  }),
  'prayer of healing': spell({
    name: 'Prayer of Healing', level: 2, school: 'Evocation', classes: ['cleric'], heal: true,
    dice: '2d8', addMod: true, upcastDice: '1d8', castingTime: '10 minutes',
    description: 'Up to six creatures regain hit points.',
  }),
  silence: spell({
    name: 'Silence', level: 2, school: 'Illusion', classes: ['cleric'], concentration: true,
    effect: { kind: 'utility', text: 'No sound can be created within a 20-foot radius.' },
    description: 'A sphere of silence blocks all sound.',
  }),
  'zone of truth': spell({
    name: 'Zone of Truth', level: 2, school: 'Enchantment', classes: ['cleric'], save: 'cha',
    effect: { kind: 'utility', text: 'Creatures in a 15-foot sphere cannot speak a deliberate lie.' },
    description: 'A zone compels truth; a CHA save resists.',
  }),
  aid: spell({
    name: 'Aid', level: 2, school: 'Abjuration', classes: ['cleric'],
    effect: { kind: 'temp_hp', value: 5, duration: '8 hours' },
    description: 'Up to three creatures gain 5 maximum and current HP for 8 hours.',
  }),
  augury: spell({
    name: 'Augury', level: 2, school: 'Divination', classes: ['cleric'], ritual: true,
    effect: { kind: 'omen' }, description: 'Receive an omen about the results of a planned course of action.',
  }),

  fireball: spell({
    name: 'Fireball', level: 3, school: 'Evocation', classes: ['mage'], save: 'dex', half: true,
    dice: '8d6', upcastDice: '1d6', damageType: 'fire',
    description: 'A bright streak blooms into a 20-foot radius explosion; DEX save for half.',
  }),
  'lightning bolt': spell({
    name: 'Lightning Bolt', level: 3, school: 'Evocation', classes: ['mage'], save: 'dex', half: true,
    dice: '8d6', upcastDice: '1d6', damageType: 'lightning',
    description: 'A stroke of lightning forms a line; DEX save for half.',
  }),
  fly: spell({
    name: 'Fly', level: 3, school: 'Transmutation', classes: ['mage'], concentration: true,
    effect: { kind: 'condition', condition: 'flying', duration: '10 minutes' },
    description: 'A creature gains a flying speed of 60 feet.',
  }),
  counterspell: spell({
    name: 'Counterspell', level: 3, school: 'Abjuration', classes: ['mage'], castingTime: '1 reaction',
    effect: { kind: 'utility', text: 'Interrupt a creature casting a spell; a higher slot automatically counters higher-level spells.' },
    description: 'Attempt to interrupt a creature in the process of casting a spell.',
  }),
  'dispel magic': spell({
    name: 'Dispel Magic', level: 3, school: 'Abjuration', classes: ['mage', 'cleric'],
    effect: { kind: 'dispel' }, description: 'End spells on a target; higher slots end higher-level magic.',
  }),
  haste: spell({
    name: 'Haste', level: 3, school: 'Transmutation', classes: ['mage'], concentration: true,
    effect: { kind: 'buff', ac: 2, speed: 2, duration: '1 minute' },
    description: 'A creature moves faster, gains +2 AC, and gets an extra action.',
  }),
  slow: spell({
    name: 'Slow', level: 3, school: 'Transmutation', classes: ['mage'], save: 'wis', concentration: true,
    effect: { kind: 'condition', condition: 'slowed', duration: '1 minute' },
    description: 'Up to six creatures are slowed; WIS save resists.',
  }),
  'major image': spell({
    name: 'Major Image', level: 3, school: 'Illusion', classes: ['mage'], concentration: true,
    effect: { kind: 'utility', text: 'Create a convincing illusion of an object, creature, or scene.' },
    description: 'Create a convincing illusion of an object, creature, or scene.',
  }),
  'protection from energy': spell({
    name: 'Protection from Energy', level: 3, school: 'Abjuration', classes: ['mage', 'cleric'], concentration: true,
    effect: { kind: 'buff', resistance: true, duration: '1 hour' },
    description: 'A creature gains resistance to one damage type.',
  }),
  'spirit guardians': spell({
    name: 'Spirit Guardians', level: 3, school: 'Conjuration', classes: ['cleric'], save: 'wis', half: true,
    dice: '3d8', upcastDice: '1d8', damageType: 'radiant', concentration: true,
    description: 'Spirits flit around you; enemies in the area take radiant damage, WIS save for half.',
  }),
  revivify: spell({
    name: 'Revivify', level: 3, school: 'Necromancy', classes: ['cleric'],
    effect: { kind: 'revive' }, description: 'Return a creature that died within the last minute to 1 HP.',
  }),
  'mass healing word': spell({
    name: 'Mass Healing Word', level: 3, school: 'Evocation', classes: ['cleric'], castingTime: '1 bonus action',
    heal: true, dice: '1d4', addMod: true, upcastDice: '1d4',
    description: 'Up to six creatures regain hit points.',
  }),
  'speak with dead': spell({
    name: 'Speak with Dead', level: 3, school: 'Necromancy', classes: ['cleric'],
    effect: { kind: 'utility', text: 'Ask a corpse up to five questions; it answers as best it can.' },
    description: 'Grant a corpse the semblance of life to answer questions.',
  }),
  daylight: spell({
    name: 'Daylight', level: 3, school: 'Evocation', classes: ['cleric'],
    effect: { kind: 'light' }, description: 'Bright light fills a 60-foot radius.',
  }),
  'remove curse': spell({
    name: 'Remove Curse', level: 3, school: 'Abjuration', classes: ['mage', 'cleric', 'warlock'],
    effect: { kind: 'remove_curse' }, description: 'End all curses on a creature or item.',
  }),
  'hunger of hadar': spell({
    name: 'Hunger of Hadar', level: 3, school: 'Conjuration', classes: ['warlock'], save: 'dex', concentration: true,
    dice: '4d6', damageType: 'cold',
    description: 'A sphere of cold darkness deals cold and acid damage; DEX save for half.',
  }),
};

export function normalizeSpellName(name) {
  return String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function getSpell(name) {
  const key = normalizeSpellName(name);
  if (SPELLS[key]) return SPELLS[key];
  const found = Object.keys(SPELLS).find(k => k.includes(key) || key.includes(k));
  return found ? SPELLS[found] : null;
}

export function spellcastingAbility(className) {
  return SPELLCASTING_ABILITY[String(className || '').toLowerCase()] || 'int';
}

export function spellModifier(character, className) {
  const ability = spellcastingAbility(className);
  return { ability, modifier: abilityMod(character?.stats?.[ability] ?? 10) };
}

export function spellAttackBonus(character, className, proficiencyBonus = 2) {
  return spellModifier(character, className).modifier + proficiencyBonus;
}

export function spellSaveDC(character, className, proficiencyBonus = 2) {
  return 8 + proficiencyBonus + spellModifier(character, className).modifier;
}

export function knownSpell(state, spellName) {
  const key = normalizeSpellName(spellName);
  return (state?.knownSpells || []).find(s => normalizeSpellName(s.name) === key
    || normalizeSpellName(s.name).includes(key) || key.includes(normalizeSpellName(s.name)));
}

export function availableSlots(state, level) {
  const slots = state?.spellSlots || {};
  for (let l = Math.max(1, level); l <= 9; l++) {
    const slot = slots[`level${l}`];
    if (slot && slot.used < slot.max) return l;
  }
  return null;
}

export function canCastSpell(state, spellName) {
  const data = getSpell(spellName);
  if (!data) return { ok: false, reason: 'Unknown spell', data: null };
  const known = knownSpell(state, data.name);
  if (!known) return { ok: false, reason: `You do not know ${data.name}.`, data, known: null };
  if (data.level > 0 && !known.prepared) return { ok: false, reason: `${data.name} is not prepared.`, data, known };
  if (data.level > 0) {
    const slot = availableSlots(state, data.level);
    if (!slot) return { ok: false, reason: `No spell slot of level ${data.level} or higher remains.`, data, known };
    return { ok: true, data, known, slotLevel: slot };
  }
  return { ok: true, data, known, slotLevel: 0 };
}

function rollUpcast(upcastDice, levels) {
  const match = String(upcastDice).match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) return null;
  const diceCount = (parseInt(match[1] || '1', 10)) * levels;
  const modifier = match[3] ? parseInt(match[3], 10) * levels : 0;
  const expression = `${diceCount}d${match[2]}${modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : ''}`;
  return rollExpression(expression);
}

function cantripDiceFor(level, data) {
  if (!data.cantripDice) return data.dice || '1d6';
  const index = level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0;
  return data.cantripDice[index];
}

export function castSpell({ spellName, state, character, className, level = 1, proficiencyBonus = 2, slotLevel }) {
  const data = getSpell(spellName);
  if (!data) return { ok: false, reason: 'Unknown spell' };
  const cast = canCastSpell(state, data.name);
  if (!cast.ok) return { ok: false, reason: cast.reason, data };

  const useLevel = slotLevel || cast.slotLevel || data.level;
  const ability = spellcastingAbility(className);
  const mod = abilityMod(character?.stats?.[ability] ?? 10);
  const attackBonus = mod + proficiencyBonus;
  const saveDC = 8 + proficiencyBonus + mod;
  const baseDice = data.level === 0 ? cantripDiceFor(level, data) : data.dice;
  const upcastLevels = data.level > 0 && useLevel > data.level ? useLevel - data.level : 0;
  const upcastBonus = upcastLevels > 0 && data.upcastDice ? rollUpcast(data.upcastDice, upcastLevels) : null;

  const result = {
    ok: true,
    data,
    slotLevel: data.level > 0 ? useLevel : 0,
    ability,
    attackBonus,
    saveDC,
    messages: [],
  };

  if (data.attack) {
    const attack = rollD20({ modifier: attackBonus });
    result.attack = attack;
    const damageRoll = rollExpression(baseDice);
    let damage = damageRoll.total;
    if (attack.critical) damage += rollExpression(baseDice).total;
    if (data.addMod) damage += mod;
    if (upcastBonus) damage += upcastBonus.total;
    result.damage = Math.max(0, damage);
    result.damageType = data.damageType || 'force';
    result.critical = attack.critical;
    result.messages.push(`Spell attack: d20(${attack.natural}) ${attackBonus >= 0 ? '+' : ''}${attackBonus} = ${attack.total}.`);
    result.messages.push(attack.critical
      ? `Critical! Potential damage: ${result.damage} ${result.damageType}.`
      : `Damage on a hit: ${result.damage} ${result.damageType}.`);
  } else if (data.save) {
    const damageRoll = rollExpression(baseDice);
    const extra = upcastBonus ? upcastBonus.total : 0;
    result.damage = damageRoll.total + extra;
    result.damageType = data.damageType || 'force';
    result.saveDC = saveDC;
    result.save = data.save;
    result.messages.push(`${data.save.toUpperCase()} save DC ${saveDC}; ${data.half ? 'half damage on a success' : 'no damage on a success'}.`);
    result.messages.push(`Damage: ${result.damage} ${result.damageType}.`);
  } else if (data.heal) {
    const healRoll = rollExpression(baseDice);
    result.healing = healRoll.total + (data.addMod ? mod : 0) + (upcastBonus ? upcastBonus.total : 0);
    result.messages.push(`Healing: ${result.healing} hit points.`);
  } else if (data.auto) {
    const damageRoll = rollExpression(baseDice);
    result.damage = damageRoll.total + (upcastBonus ? upcastBonus.total : 0);
    result.damageType = data.damageType || 'force';
    result.messages.push(`Unavoidable damage: ${result.damage} ${result.damageType}.`);
  }

  if (data.effect) result.effect = data.effect;
  result.messages.push(data.description || '');
  return result;
}

export function spellSlotSummary(state) {
  return Object.entries(state?.spellSlots || {})
    .filter(([, slot]) => slot.max > 0)
    .map(([key, slot]) => `${key.replace('level', 'L')}:${slot.max - slot.used}/${slot.max}`)
    .join(' ');
}

export function spellSchoolIcon(school) {
  return {
    Abjuration: '🛡', Conjuration: '🌀', Divination: '👁', Enchantment: '✨',
    Evocation: '🔥', Illusion: '🎭', Necromancy: '💀', Transmutation: '⚗',
  }[school] || '✦';
}
