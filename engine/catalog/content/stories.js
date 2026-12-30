const GENRES = [
  {
    key: 'high_fantasy', label: 'High Fantasy', place: 'the Ashen Keep', location: 'Thornwall Market', tone: 'epic',
    blurb: 'A broken realm waits for a crown that chooses its own wearer.',
    faction: 'the Silver Concord', artifact: 'the Sunwell Crown', villain: 'the Hollow Regent',
    secret: 'the crown remembers every king it rejected',
  },
  {
    key: 'dark_fantasy', label: 'Dark Fantasy', place: 'the Drowned Chapel', location: 'Bellmire Village', tone: 'grim',
    blurb: 'The bells beneath the water have started ringing again.',
    faction: 'the Order of the Last Bell', artifact: 'the Drowned Bell', villain: 'the Pale Curate',
    secret: 'the chapel is a mouth',
  },
  {
    key: 'sword_sorcery', label: 'Sword & Sorcery', place: 'the Crimson Waste', location: 'the Salt Road', tone: 'pulpy',
    blurb: 'A thief, a sorcerer and a stolen idol walk into a desert.',
    faction: 'the Free Blades', artifact: 'the Serpent Idol', villain: 'the Scarlet Sorcerer',
    secret: 'the idol is a living prisoner',
  },
  {
    key: 'feywild', label: 'Feywild', place: 'the Court of Thorns', location: 'a Fairy Ring', tone: 'whimsical',
    blurb: 'The fair folk are polite, beautiful and absolutely not to be trusted.',
    faction: 'the Thorn Court', artifact: 'the Gilded Acorn', villain: 'the Prince of Masks',
    secret: 'the court feeds on forgotten names',
  },
  {
    key: 'gothic_horror', label: 'Gothic Horror', place: 'Ravenmoor Manor', location: 'Ravenmoor Manor', tone: 'gothic',
    blurb: 'The house has been waiting for a new heir.',
    faction: 'the Mourning Society', artifact: 'the Black Veil', villain: 'the Widow in White',
    secret: 'the manor has one more room each night',
  },
  {
    key: 'cosmic_horror', label: 'Cosmic Horror', place: 'the Tidal Observatory', location: 'Port Harrow', tone: 'eerie',
    blurb: 'The stars are wrong, and the sea has noticed.',
    faction: 'the Keepers of the Long Watch', artifact: 'the Star Lens', villain: 'the Thing in the Tide',
    secret: 'the stars are not stars',
  },
  {
    key: 'steampunk', label: 'Steampunk', place: 'the Brass Cathedral', location: 'Cogswell', tone: 'industrial',
    blurb: 'Progress runs on gears, steam and other people’s memories.',
    faction: 'the Guild of Gears', artifact: 'the Aether Engine', villain: 'the Iron Chancellor',
    secret: 'the city runs on stolen memories',
  },
  {
    key: 'cyberpunk', label: 'Cyberpunk', place: 'Neon Arcade', location: 'Sector Nine', tone: 'noir',
    blurb: 'The city sells everything, including the space behind your eyes.',
    faction: 'the Chrome Syndicate', artifact: 'the Ghost Key', villain: 'the Glass CEO',
    secret: 'the network is dreaming',
  },
  {
    key: 'post_apocalyptic', label: 'Post-Apocalyptic', place: 'the Last Greenhouse', location: 'the Ash Road', tone: 'hopeful',
    blurb: 'The world ended, but the seeds survived.',
    faction: 'the Seedkeepers', artifact: 'the Green Vial', villain: 'the Rust Warlord',
    secret: 'the soil still remembers rain',
  },
  {
    key: 'space_opera', label: 'Space Opera', place: 'the Ring Station', location: 'the Ring Station', tone: 'operatic',
    blurb: 'A station at the edge of known space receives a message from itself.',
    faction: 'the Star League', artifact: 'the Singularity Map', villain: 'the Exiled Admiral',
    secret: 'the station is a generation ship',
  },
  {
    key: 'weird_west', label: 'Weird West', place: 'the Hollow Gulch', location: 'Hollow Gulch', tone: 'weird',
    blurb: 'The railroad is laying track through something that was sleeping.',
    faction: 'the Rail Company', artifact: 'the Silver Spur', villain: 'the Man with No Shadow',
    secret: 'the railroad wakes something under the desert',
  },
  {
    key: 'pirate', label: 'Pirate', place: "the Siren's Teeth", location: 'Tortuga Cove', tone: 'swashbuckling',
    blurb: 'The map is drawn in blood, and the treasure is a door.',
    faction: 'the Red Tide', artifact: 'the Compass of Names', villain: 'Captain Morrow',
    secret: 'the treasure is a door',
  },
  {
    key: 'mythic_greece', label: 'Mythic Greece', place: 'the Oracle of Ash', location: 'the Olive Coast', tone: 'mythic',
    blurb: 'The gods are arguing, and the argument has your name in it.',
    faction: 'the Delphic Circle', artifact: 'the Golden Fleece', villain: 'the Bronze King',
    secret: 'the gods are arguing about the player',
  },
  {
    key: 'norse_saga', label: 'Norse Saga', place: 'the Frozen Longhouse', location: 'the Fjord of Whales', tone: 'saga',
    blurb: 'The ice remembers every oath sworn beneath it.',
    faction: 'the Raven Jarl', artifact: 'the Runestone Heart', villain: 'the Frost Wolf',
    secret: 'Ragnarok has already begun quietly',
  },
  {
    key: 'egyptian_tomb', label: 'Egyptian Tomb', place: 'the Sunken Pyramid', location: 'the Nile Market', tone: 'ancient',
    blurb: 'The tomb is a calendar, and the last day is close.',
    faction: 'the Scarab Priests', artifact: 'the Ankh of Names', villain: 'the Undying Vizier',
    secret: 'the tomb is a calendar counting down',
  },
  {
    key: 'arabian_nights', label: 'Arabian Nights', place: 'the Brass Bazaar', location: 'the Brass Bazaar', tone: 'wondrous',
    blurb: 'Every stall sells a story, and some of them are still alive.',
    faction: 'the Guild of Lanterns', artifact: 'the Lamp of Tides', villain: 'the Sultan of Smoke',
    secret: 'the lamp holds a city, not a genie',
  },
  {
    key: 'celtic_mist', label: 'Celtic Mist', place: 'the Isle of Glass', location: 'the Misty Shore', tone: 'melancholy',
    blurb: 'The island appears only to those who are already lost.',
    faction: 'the Green Order', artifact: 'the Cauldron of Echoes', villain: 'the Hollow Queen',
    secret: 'the island appears only to those who are lost',
  },
  {
    key: 'slavic_folklore', label: 'Slavic Folklore', place: 'the Bone Orchard', location: 'the Edge of the Wood', tone: 'folkloric',
    blurb: 'The forest has a guardian, and the guardian is asleep.',
    faction: 'the Keepers of the Gate', artifact: 'the Firebird Feather', villain: 'the Winter Crone',
    secret: 'the forest’s guardian is asleep',
  },
  {
    key: 'yokai', label: 'Yokai', place: 'the Fox Shrine', location: 'the Lantern Road', tone: 'playful',
    blurb: 'The fox at the shrine has been stealing names again.',
    faction: 'the Night Parade', artifact: 'the Fox Mask', villain: 'the Lord of Mischief',
    secret: 'the shrine’s fox has been stealing names',
  },
  {
    key: 'african_folklore', label: 'African Folklore', place: 'the Baobab Crossroads', location: 'the Baobab Crossroads', tone: 'mythic',
    blurb: 'The crossroads remembers every bargain ever struck there.',
    faction: 'the Drumkeepers', artifact: 'the Talking Drum', villain: 'the Shadow Eater',
    secret: 'the crossroads remembers every bargain',
  },
  {
    key: 'mesoamerican', label: 'Mesoamerican', place: 'the Obsidian Step', location: 'the Jade Market', tone: 'mythic',
    blurb: 'The sun is a borrowed fire, and the lender has come to collect.',
    faction: 'the Feathered Order', artifact: 'the Sun Stone', villain: 'the Smoking Mirror',
    secret: 'the sun is a borrowed fire',
  },
  {
    key: 'underdark', label: 'Underdark', place: 'the Silent City', location: 'the Silent City', tone: 'claustrophobic',
    blurb: 'The city is built inside a sleeping god, and the god is dreaming.',
    faction: 'the Deep Concord', artifact: 'the Lantern of Names', villain: 'the Chained Matriarch',
    secret: 'the city is built inside a sleeping god',
  },
  {
    key: 'dreamlands', label: 'Dreamlands', place: 'the Sleeping Stair', location: 'the Sleeping Stair', tone: 'surreal',
    blurb: 'The dream has been repeating, and someone is editing it.',
    faction: 'the Dreamers’ Guild', artifact: 'the Key of Waking', villain: 'the Curator',
    secret: 'the dream has been repeating',
  },
  {
    key: 'urban_fantasy', label: 'Urban Fantasy', place: 'the Midnight Precinct', location: 'the Midnight Precinct', tone: 'noir',
    blurb: 'The city’s magic is bureaucratic, and the paperwork is deadly.',
    faction: 'the Veil Office', artifact: 'the Warrant of Names', villain: 'the Hollow Detective',
    secret: 'the city’s magic is bureaucratic',
  },
  {
    key: 'wuxia', label: 'Wuxia', place: 'the Cloud Pavilion', location: 'the Cloud Pavilion', tone: 'heroic',
    blurb: 'The sword chooses the loser, and the loser has been waiting for a student.',
    faction: 'the Jade Sect', artifact: 'the Broken Sword', villain: 'the Crimson Master',
    secret: 'the sword chooses the loser',
  },
];

const PREMISES = [
  {
    key: 'cursed_heirloom', title: 'The Cursed Heirloom',
    conflict: 'an heirloom passes to the player and begins changing its keeper',
    hook: 'A dying relative presses a sealed box into the player’s hands and makes them promise never to open it alone.',
    stakes: 'The heirloom’s previous owners are all missing or changed.',
    twist: 'The heirloom is trying to return to someone.',
  },
  {
    key: 'missing_god', title: 'The Missing God',
    conflict: 'a god has vanished and their prayers are going unanswered',
    hook: 'The player is the last person to hear the god’s voice.',
    stakes: 'Miracles are failing and rival powers are circling.',
    twist: 'The god chose to disappear.',
  },
  {
    key: 'broken_oath', title: 'The Broken Oath',
    conflict: 'an old oath is coming due and the player inherits the debt',
    hook: 'A stranger recites the oath word for word and waits for an answer.',
    stakes: 'The debtor will collect something precious.',
    twist: 'The oath was never meant for the player.',
  },
  {
    key: 'rebellion', title: 'The Ember Rebellion',
    conflict: 'a rebellion needs a symbol and the player fits',
    hook: 'A pamphlet with the player’s face appears before they’ve done anything.',
    stakes: 'The authorities are already hunting the symbol.',
    twist: 'The real rebel leader wants the player to fail.',
  },
  {
    key: 'plague', title: 'The Quiet Plague',
    conflict: 'a plague spreads that steals memories instead of lives',
    hook: 'The player wakes with a stranger’s memory.',
    stakes: 'The city is forgetting how to function.',
    twist: 'The plague is a message.',
  },
  {
    key: 'heist', title: 'The Last Heist',
    conflict: 'a crew needs one more member for an impossible theft',
    hook: 'The target is a vault that does not exist on any map.',
    stakes: 'The crew has already been betrayed.',
    twist: 'The vault belongs to the player’s family.',
  },
  {
    key: 'expedition', title: 'The White Expedition',
    conflict: 'an expedition is assembling to reach a place no one returns from',
    hook: 'The player has the only map, and it is incomplete.',
    stakes: 'A rival expedition is one step behind.',
    twist: 'The destination is moving.',
  },
  {
    key: 'siege', title: 'The Long Siege',
    conflict: 'a fortress is under siege and the player is inside',
    hook: 'The gates close an hour after the player arrives.',
    stakes: 'The food will run out before the army does.',
    twist: 'Someone inside is opening the gates.',
  },
  {
    key: 'masquerade', title: 'The Masked Masquerade',
    conflict: 'a masquerade hides a murder and every guest is a suspect',
    hook: 'The player receives an invitation to a party they never planned to attend.',
    stakes: 'The host intends to unmask one guest permanently.',
    twist: 'The player’s mask belongs to someone else.',
  },
  {
    key: 'trial', title: 'The Trial of Names',
    conflict: 'the player is put on trial for a crime they may have committed in another life',
    hook: 'The prosecutor knows the player’s childhood nickname.',
    stakes: 'The verdict will rewrite the player’s identity.',
    twist: 'The judge is the player’s future self.',
  },
  {
    key: 'hunt', title: 'The Last Hunt',
    conflict: 'a legendary beast is hunting the player’s party',
    hook: 'Every town they pass has already prepared a funeral.',
    stakes: 'The beast learns from every failed attempt.',
    twist: 'The beast is protecting something.',
  },
  {
    key: 'bargain', title: 'The Devil’s Bargain',
    conflict: 'a bargain offers the player exactly what they want at a hidden price',
    hook: 'The contract is already signed in the player’s handwriting.',
    stakes: 'The payment comes due at the worst moment.',
    twist: 'The other party is trying to get out of the deal too.',
  },
  {
    key: 'lost_city', title: 'The Lost City',
    conflict: 'a city reappears once a century and the player arrives as it does',
    hook: 'The city’s guards know the player’s name.',
    stakes: 'The city disappears again at dusk.',
    twist: 'The city is a memory that refuses to end.',
  },
  {
    key: 'time_loop', title: 'The Thirteenth Bell',
    conflict: 'the same hour repeats and only the player remembers',
    hook: 'A bell tolls thirteen times and the day starts again.',
    stakes: 'Each loop costs the player something small.',
    twist: 'Someone else is looping too.',
  },
  {
    key: 'doppelganger', title: 'The Other Self',
    conflict: 'a perfect double of the player is living their life',
    hook: 'The player’s friends greet the double first.',
    stakes: 'The double is better at being the player.',
    twist: 'The double believes it is the original.',
  },
  {
    key: 'caravan', title: 'The Last Caravan',
    conflict: 'the player must guide a caravan through a route that changes nightly',
    hook: 'The caravan master has no shadow.',
    stakes: 'The cargo is alive and wants to reach the destination too.',
    twist: 'The route is being redrawn by something ahead.',
  },
  {
    key: 'tournament', title: 'The Hollow Tournament',
    conflict: 'a tournament’s prize is a wish and every champion has a secret',
    hook: 'The player is entered under a name they don’t recognize.',
    stakes: 'Losing means forgetting why they entered.',
    twist: 'The prize is the tournament itself.',
  },
  {
    key: 'oracle', title: 'The Oracle’s Debt',
    conflict: 'an oracle will answer one question but the answer costs a memory',
    hook: 'The oracle already knows the player’s question.',
    stakes: 'The wrong answer unravels a relationship.',
    twist: 'The oracle is asking for help.',
  },
  {
    key: 'drowned_bell', title: 'The Drowned Bell',
    conflict: 'a bell beneath the water rings every night and the dead answer',
    hook: 'The player hears their own voice in the bell.',
    stakes: 'The ringing is waking something older.',
    twist: 'The bell is a warning, not a summon.',
  },
  {
    key: 'star_fall', title: 'The Fallen Star',
    conflict: 'a star falls nearby and every faction wants what came with it',
    hook: 'The player touches the crater and sees a future.',
    stakes: 'The star’s light is changing the land.',
    twist: 'The star is a seed.',
  },
];

const DIFFICULTIES = ['Medium', 'Easy', 'Hard'];

export const STORY_CATALOG = GENRES.flatMap((genre, genreIndex) =>
  PREMISES.map((premise, premiseIndex) => {
    const title = `${premise.title} of ${genre.place}`;
    const difficulty = DIFFICULTIES[(genreIndex + premiseIndex) % DIFFICULTIES.length];
    const startPrompt = `[STORY SEED]
Genre: ${genre.label}. Tone: ${genre.tone}.
The player begins in ${genre.location}. Current situation: ${premise.hook}
Central conflict: ${premise.conflict}. Stakes: ${premise.stakes}.
Open threads: a hidden truth ({secret}: hint — ${genre.secret}), an artifact (${genre.artifact}), a faction (${genre.faction}) and a villain (${genre.villain}).
Do not dump the lore or resolve the central conflict in the opening. Improvise names, places, items and people as needed. Leave at least one thread open for the player. Ask what the player does.`;

    return {
      id: `story_${genre.key}_${premise.key}`,
      title,
      genre: genre.label,
      genreKey: genre.key,
      premise: premise.key,
      tone: genre.tone,
      difficulty,
      description: `${genre.blurb} ${premise.hook}`,
      startLocation: genre.location,
      startPrompt,
      tags: [genre.key, premise.key, 'generated', 'open-ended'],
      hooks: [premise.hook, premise.twist, `${genre.faction} is already involved.`],
      placeholders: ['{secret}', '{artifact}', '{faction}', '{villain}', '{hero}', '{place}', '{item}', '{curse}', '{npc}'],
      seed: {
        faction: genre.faction,
        artifact: genre.artifact,
        villain: genre.villain,
        secret: genre.secret,
      },
      count: 1,
    };
  })
);

export function getRandomStory({ genre, difficulty, premise, random = Math.random } = {}) {
  let pool = STORY_CATALOG;
  if (genre) pool = pool.filter(story => story.genreKey === String(genre).toLowerCase());
  if (difficulty) pool = pool.filter(story => story.difficulty === String(difficulty));
  if (premise) pool = pool.filter(story => story.premise === String(premise).toLowerCase());
  if (pool.length === 0) pool = STORY_CATALOG;
  return pool[Math.floor(random() * pool.length)];
}

export function searchStories(query = '') {
  const q = String(query).toLowerCase();
  if (!q) return STORY_CATALOG;
  return STORY_CATALOG.filter(story =>
    `${story.title} ${story.genre} ${story.description} ${story.tags.join(' ')}`.toLowerCase().includes(q)
  );
}
