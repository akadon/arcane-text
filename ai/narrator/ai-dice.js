export const Dice = {
  roll(sides = 20, random = Math.random) { return { sides, result: Math.floor(random() * sides) + 1 }; },
  d20(random = Math.random) { return this.roll(20, random); },
  d6(random = Math.random) { return this.roll(6, random); },
  d8(random = Math.random) { return this.roll(8, random); },
  d10(random = Math.random) { return this.roll(10, random); },
  d12(random = Math.random) { return this.roll(12, random); },
  d100(random = Math.random) { return this.roll(100, random); },
  consume() {
    const c = sessionStorage.getItem('at_pending_roll');
    if (c) { sessionStorage.removeItem('at_pending_roll'); return JSON.parse(c); }
    return null;
  },
  format(roll) { return roll ? `[d${roll.sides}: ${roll.result}]` : ''; },
};

function formatOracleAnswer(answer, twist) {
  const base = {
    yes_and: 'Yes, and...',
    yes: 'Yes.',
    yes_but: 'Yes, but...',
    no_but: 'No, but...',
    no_and: 'No, and...',
  }[answer] || 'Uncertain...';
  return twist ? `${base} [twist!]` : base;
}

// --- Oracle system (#8) ---
export const Oracle = {
  ask(likelihood = 'even', random = Math.random) {
    const mods = { 'certain': 15, 'very likely': 10, 'likely': 5, 'even': 0, 'unlikely': -5, 'very unlikely': -10, 'impossible': -15 };
    const mod = mods[likelihood] || 0;
    const d20Result = Dice.d20(random).result;
    const roll = d20Result + mod;
    const twistDie = Dice.d20(random).result;
    const twist = d20Result === 20 || d20Result === 1 || twistDie === 1 || twistDie === 20;
    let answer;
    if (roll >= 16) answer = 'yes_and';
    else if (roll >= 11) answer = 'yes';
    else if (roll >= 7) answer = 'yes_but';
    else if (roll >= 4) answer = 'no_but';
    else answer = 'no_and';

    return {
      answer,
      roll,
      naturalRoll: d20Result,
      twist,
      likelihood,
      formatted: formatOracleAnswer(answer, twist),
    };
  },
};

// --- Wild magic surge table (#8) ---
const WILD_SURGE_TABLE = [
  'A shower of harmless sparks erupts around you.',
  'You glow with bright light for 1 minute, illuminating everything within 30 feet.',
  'Your voice becomes unnaturally loud for the next minute.',
  'A spectral shield orbits you, granting +2 AC for 1 minute.',
  'You teleport 15 feet in a random direction.',
  'A cloud of butterflies bursts from your hands, obscuring vision briefly.',
  'You regain hit points equal to your level.',
  'Your skin turns a vibrant, unnatural color for 1 hour.',
  'A disembodied laugh echoes around you.',
  'The ground beneath you becomes slippery with ectoplasm.',
  'You are surrounded by a faint, ethereal music for 1 minute.',
  'A random small object near you animates for 1 minute.',
  'Your shadow detaches and dances for 10 seconds before returning.',
  'You smell faintly of ozone and cinnamon for 1 hour.',
  'A harmless explosion of flower petals fills the air.',
  'You gain resistance to a random damage type for 1 minute.',
  'A puff of smoke blinds you for one round.',
  'Your hair stands on end and crackles with static for 1 minute.',
  'A duplicate of yourself appears 10 feet away, mirrors your movements, then vanishes.',
  'The next creature you touch must pass a DC 12 save or be polymorphed into a frog for 1 minute.',
];

// --- Fumble table ---
const FUMBLE_TABLE = [
  { range: [1, 5], text: 'Your grip falters — you drop your weapon and must spend a moment recovering it.' },
  { range: [6, 9], text: 'You overextend and lose balance, granting advantage to the next attack against you.' },
  { range: [10, 12], text: 'Your swing goes wide and strikes a nearby object, sending debris flying.' },
  { range: [13, 15], text: 'You stumble into a disadvantageous position — the enemy presses forward.' },
  { range: [16, 17], text: 'Your weapon catches on something. It is stuck for a moment, leaving you exposed.' },
  { range: [18, 18], text: 'You accidentally strike yourself or a nearby ally for half damage.' },
  { range: [19, 19], text: 'Your weapon takes damage — it may break if this happens again.' },
  { range: [20, 20], text: 'Something goes terribly wrong. The environment shifts, a new threat appears, or gear is destroyed.' },
];

export function getFumbleResult(roll) {
  return FUMBLE_TABLE.find(f => roll >= f.range[0] && roll <= f.range[1])?.text || FUMBLE_TABLE[0].text;
}

export function getWildSurge(random = Math.random) {
  const idx = Math.floor(random() * WILD_SURGE_TABLE.length);
  return WILD_SURGE_TABLE[idx];
}

// --- Body part damage table ---
const BODY_PARTS = [
  { part: 'head', effect: 'blurred vision — perception checks at disadvantage for one turn' },
  { part: 'right arm', effect: 'weakened grip — attack rolls at -2 for one turn' },
  { part: 'left arm', effect: 'numbness — offhand actions are impossible for one turn' },
  { part: 'chest', effect: 'wind knocked out — cannot cast spells requiring verbal components for one turn' },
  { part: 'right leg', effect: 'limping — movement speed halved for one turn' },
  { part: 'left leg', effect: 'unsteady — dexterity saves at disadvantage for one turn' },
];

export function getBodyPartDamage(random = Math.random) {
  const idx = Math.floor(random() * BODY_PARTS.length);
  return BODY_PARTS[idx];
}
