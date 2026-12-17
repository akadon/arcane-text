// Diverse NPC name generation — avoids "Elara, Hana, Thorn" repetition
// Name pools organized by culture/region for variety

const NAMES = {
  northern: {
    male: ['Bjorn', 'Erik', 'Gunnar', 'Hakon', 'Ivar', 'Kael', 'Leif', 'Magnus', 'Olaf', 'Ragnar', 'Sigurd', 'Thorvald', 'Ulf', 'Vidar', 'Wulfric', 'Arne', 'Baldur', 'Dag', 'Einar', 'Frode', 'Geir', 'Halvor', 'Ingmar', 'Jarl', 'Kjell', 'Lars', 'Morten', 'Nils', 'Odd', 'Pelle', 'Rune', 'Sten', 'Tore', 'Ulfric', 'Varg'],
    female: ['Astrid', 'Brynhild', 'Freya', 'Greta', 'Helga', 'Ingrid', 'Kari', 'Liv', 'Maren', 'Nora', 'Runa', 'Sigrid', 'Thyra', 'Ylva', 'Alva', 'Birgit', 'Dagny', 'Eira', 'Frida', 'Gudrun', 'Hilde', 'Inge', 'Jorunn', 'Kirsten', 'Lotte', 'Maja', 'Nanna', 'Ragna', 'Solveig', 'Tove'],
  },
  imperial: {
    male: ['Aurelius', 'Cassian', 'Decimus', 'Felix', 'Gaius', 'Horatius', 'Lucian', 'Marcus', 'Nero', 'Octavian', 'Quintus', 'Severus', 'Tiberius', 'Valerius', 'Corvin', 'Draven', 'Evander', 'Florian', 'Galen', 'Hadrian', 'Ignatius', 'Julian', 'Konrad', 'Leon', 'Marius', 'Nestor', 'Oren', 'Petrus', 'Regulus', 'Silvanus'],
    female: ['Aurelia', 'Camilla', 'Drusilla', 'Elara', 'Faustina', 'Helena', 'Julia', 'Livia', 'Marcella', 'Octavia', 'Portia', 'Sabina', 'Tullia', 'Valeria', 'Antonia', 'Bellona', 'Claudia', 'Delphine', 'Emilia', 'Flavia', 'Honoria', 'Isidora', 'Justina', 'Lucia', 'Minerva', 'Olivia', 'Petra', 'Rosalind', 'Seraphina', 'Theodora'],
  },
  eastern: {
    male: ['Akira', 'Bao', 'Chen', 'Dao', 'Eiji', 'Feng', 'Genji', 'Hiro', 'Isamu', 'Jin', 'Kaito', 'Lian', 'Ming', 'Nobu', 'Ryo', 'Sato', 'Takeshi', 'Wei', 'Xian', 'Yuki', 'Zhao', 'Haru', 'Kenji', 'Ren', 'Shin', 'Tao', 'Yori'],
    female: ['Aiko', 'Biming', 'Chun', 'Emi', 'Fang', 'Hana', 'Izumi', 'Jiao', 'Kiku', 'Lan', 'Mei', 'Naomi', 'Qiao', 'Rin', 'Sakura', 'Tsubaki', 'Xia', 'Yuna', 'Zhen', 'Amaya', 'Haruka', 'Kaede', 'Miyu', 'Rei', 'Suki', 'Yuki'],
  },
  desert: {
    male: ['Amar', 'Basir', 'Cyrus', 'Darius', 'Eshan', 'Farid', 'Ghassan', 'Hakim', 'Idris', 'Jabari', 'Karim', 'Malik', 'Nasir', 'Omar', 'Rashid', 'Samir', 'Tariq', 'Zayn', 'Akram', 'Bilal', 'Faisal', 'Hamza', 'Khalid', 'Rafiq'],
    female: ['Aisha', 'Basma', 'Calia', 'Dalal', 'Fatima', 'Ghadir', 'Hadiya', 'Iman', 'Jamila', 'Layla', 'Mira', 'Nadia', 'Samira', 'Yasmin', 'Zahra', 'Amira', 'Dunya', 'Farah', 'Leila', 'Naima', 'Ranya', 'Safiya'],
  },
  wild: {
    male: ['Bramble', 'Cinder', 'Flint', 'Gale', 'Hawthorn', 'Moss', 'Rowan', 'Stone', 'Thorn', 'Wolf', 'Ash', 'Briar', 'Clay', 'Drake', 'Ember', 'Fen', 'Grove', 'Hawk', 'Ivy', 'Jasper', 'Kestrel', 'Linden', 'Moor', 'Oak', 'Pike', 'Quill', 'Reed', 'Storm', 'Talon', 'Wren'],
    female: ['Aspen', 'Breeze', 'Clover', 'Dew', 'Elm', 'Fern', 'Hazel', 'Iris', 'Juniper', 'Lark', 'Maple', 'Nettle', 'Petal', 'Rain', 'Sage', 'Thistle', 'Vale', 'Willow', 'Zephyr', 'Aster', 'Brook', 'Cloud', 'Dawn', 'Echo', 'Fawn', 'Heather', 'Luna', 'Mist', 'River', 'Skye'],
  },
  underworld: {
    male: ['Blade', 'Creed', 'Dagger', 'Fang', 'Ghost', 'Knife', 'Raven', 'Shade', 'Snake', 'Spider', 'Ash', 'Bones', 'Cipher', 'Draven', 'Grim', 'Hex', 'Jinx', 'Knell', 'Locke', 'Mace', 'Nox', 'Orin', 'Pyre', 'Rook', 'Scythe', 'Shiv', 'Talon', 'Vex', 'Wraith', 'Zero'],
    female: ['Ash', 'Belladonna', 'Cinder', 'Dusk', 'Ember', 'Fury', 'Glimmer', 'Hollow', 'Jade', 'Karma', 'Lilith', 'Marrow', 'Nyx', 'Onyx', 'Raven', 'Sable', 'Shadow', 'Silk', 'Tempest', 'Venom', 'Whisper', 'Zara'],
  },
};

const CULTURES = Object.keys(NAMES);

export function getRandomName(culture, sex, random = Math.random) {
  const pool = NAMES[culture] || NAMES.northern;
  const names = sex === 'female' ? pool.female : pool.male;
  return names[Math.floor(random() * names.length)];
}

// Track used names to avoid repetition
const usedNames = new Set();

export function getUniqueNpcName(culture, sex, random = Math.random) {
  const pool = NAMES[culture] || NAMES.northern;
  const names = sex === 'female' ? pool.female : pool.male;
  if (random !== Math.random) {
    return names[Math.floor(random() * names.length)];
  }
  const available = names.filter(n => !usedNames.has(n));
  if (available.length === 0) {
    // Reset tracking if all names used
    usedNames.clear();
    return names[Math.floor(random() * names.length)];
  }
  const name = available[Math.floor(random() * available.length)];
  usedNames.add(name);
  return name;
}

export function getRandomCulture(random = Math.random) {
  return CULTURES[Math.floor(random() * CULTURES.length)];
}

const RACE_TO_CULTURE = {
  human: null,
  elf: 'wild',
  'half-elf': 'imperial',
  dwarf: 'northern',
  halfling: 'wild',
  orc: 'northern',
  'half-orc': 'northern',
  tiefling: 'underworld',
  dragonborn: 'desert',
  gnome: 'eastern',
};

export function generateName(raceOrCulture = '', sex = '', random = Math.random) {
  const key = String(raceOrCulture || '').toLowerCase().trim();
  const culture = NAMES[key]
    ? key
    : (RACE_TO_CULTURE[key] || getRandomCulture(random));
  const gender = sex
    ? String(sex).toLowerCase()
    : (random() < 0.5 ? 'female' : 'male');
  return getUniqueNpcName(culture, gender, random);
}

export function resetNameTracker() {
  usedNames.clear();
}

// Full NPC name with optional title and surname
export function getFullNpcName(culture, sex, random = Math.random) {
  let resolvedSex = sex;
  let resolvedRandom = random;
  if (typeof sex === 'function') {
    resolvedRandom = sex;
    resolvedSex = resolvedRandom() < 0.5 ? 'female' : 'male';
  }
  const firstName = getUniqueNpcName(culture, resolvedSex, resolvedRandom);
  const pool = NAMES[culture] || NAMES.northern;
  // Pick a different name as surname
  const otherNames = resolvedSex === 'female' ? pool.male : pool.female;
  const surname = otherNames[Math.floor(resolvedRandom() * otherNames.length)];

  const titles = {
    northern: ['the Brave', 'the Strong', 'Ironforge', 'Stonefist', 'Frostbeard', 'Stormborn'],
    imperial: ['the Wise', 'the Just', 'of the Senate', 'the Elder', 'the Younger'],
    eastern: ['the Swift', 'the Serene', 'of the Mountain', 'the Sage', 'Dragonborn'],
    desert: ['the Wanderer', 'of the Sands', 'the Golden', 'the Veiled', 'the Watcher'],
    wild: ['the Hunter', 'of the Wild', 'the Seer', 'Windwalker', 'the Green'],
    underworld: ['the Shadow', 'the Knife', 'the Ghost', 'the Spider', 'the Rat'],
  };

  const cultureTitles = titles[culture] || titles.northern;
  const title = resolvedRandom() < 0.3 ? ` ${cultureTitles[Math.floor(resolvedRandom() * cultureTitles.length)]}` : '';

  return { firstName, fullName: `${firstName}${title}`, surname, culture };
}
