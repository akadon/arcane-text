// 4-Stage Transformation Build Trees: each stage pairs 1 Transformation Boon + 1 Flaw + Form Tags
// so transformations act as expressive roleplay builds, combat modifiers, and visual portrait stages.

export const TRANSFORMATION_TREES = {
  feral_fox_hex: {
    id: 'feral_fox_hex',
    name: "Vixen's Wild Hex",
    tags: ['beastkin', 'fox', 'wild_hex'],
    stages: [
      {
        stage: 1,
        form: 'fox-eared adventurer',
        boon: '+2 Perception & Acrobatics (swiveling ears & fox-tail balance)',
        flaw: 'Disadvantage resisting alluring wagers & shiny distractions',
        denoise: 0.38,
      },
      {
        stage: 2,
        form: 'half-fox beastfolk',
        boon: 'Keen Scent (+3 Survival) & free Disengage once per encounter',
        flaw: 'Wary town guards inspect you longer; iron shackles sting',
        denoise: 0.55,
      },
      {
        stage: 3,
        form: 'red fox',
        boon: 'Fleet Paws (+4 Stealth, slips through tight spaces effortlessly)',
        flaw: 'No speech—must gesture, yip, or rely on tricks; cannot wield heavy blades',
        denoise: 0.75,
      },
      {
        stage: 4,
        form: 'nine-tail ember kitsune',
        boon: 'Foxfire Glamour (free Illusion/Deception advantage & +2 fire-ward AC)',
        flaw: 'Bright trails reveal you in dark stealth; Wildheart Circle claims kinship',
        denoise: 0.62,
      },
    ],
  },
  lupine_bloodmark: {
    id: 'lupine_bloodmark',
    name: 'Silver-Wolf Bloodmark',
    tags: ['beastkin', 'wolf', 'pack'],
    stages: [
      { stage: 1, form: 'wolf-marked wanderer', boon: '+2 Athletics & Intimidation (fanged snarl)', flaw: 'Moonlight agitates impulses (CON Strain +1 at night)', denoise: 0.38 },
      { stage: 2, form: 'lupine hybrid', boon: 'Claw Riposte (+3 melee damage & scent tracking)', flaw: 'Silver weapons deal +4 extra damage', denoise: 0.55 },
      { stage: 3, form: 'silver wolf', boon: 'Pack Hunter (Advantage when fighting beside allies)', flaw: 'Cannot open standard doors or speak Common while prowling', denoise: 0.75 },
      { stage: 4, form: 'apex dreadwolf', boon: 'Howl of Ruin (shatters foe morale; +15 temp HP on howl)', flaw: 'Triggers bounty alerts in guarded settlements', denoise: 0.62 },
    ],
  },
  fey_glamour_bloom: {
    id: 'fey_glamour_bloom',
    name: 'Thorn-Court Glamour',
    tags: ['fey', 'glamour', 'thorn'],
    stages: [
      { stage: 1, form: 'fey-touched adventurer', boon: '+2 Persuasion & Performance (iridescent voice)', flaw: 'Cold iron tools feel searing to hold', denoise: 0.38 },
      { stage: 2, form: 'thorn-crowned fae', boon: 'Living Bramble (+2 AC vs melee strikers)', flaw: 'Spoken promises act as binding geas until kept', denoise: 0.55 },
      { stage: 3, form: 'fey dryad', boon: 'Woodland Step (+4 Stealth in nature & passive regrow 2 HP/rest)', flaw: 'Weakness to fire; harsh artificial magitek disorients you', denoise: 0.75 },
      { stage: 4, form: 'archfey courtier', boon: 'Crown of Mirages (cast Charm / Mist Step smoothly)', flaw: 'Owe a hidden favor whenever entering Moonthorn Glade', denoise: 0.62 },
    ],
  },
  chrome_nanite_bloom: {
    id: 'chrome_nanite_bloom',
    name: 'Helios Nanite Bloom',
    tags: ['synth', 'helios_tech', 'cyborg'],
    stages: [
      { stage: 1, form: 'circuit-veined wanderer', boon: '+2 Investigation & Arcana (telemetry overlay)', flaw: 'Needs periodic Rift Cell energy; lightning jolts stun briefly', denoise: 0.38 },
      { stage: 2, form: 'chrome-plated cyborg', boon: 'Subdermal Alloy (+2 natural AC & Darkvision)', flaw: 'Traditional herbal potions restore only half HP', denoise: 0.55 },
      { stage: 3, form: 'cybernetic synth', boon: 'Overclocked Reflexes (+3 Initiative/DEX & immune to poison)', flaw: 'Helios Directorate scanners flag unregistered chassis units', denoise: 0.75 },
      { stage: 4, form: 'rift-ascended paragon', boon: 'Phase Conduit (+4 Arcana & direct Helios-9 Spire access)', flaw: 'Draws Rift-Surge anomalies wherever lightning strikes', denoise: 0.62 },
    ],
  },
  tide_siren_scale: {
    id: 'tide_siren_scale',
    name: 'Abyssal Tide-Scale',
    tags: ['aquatic', 'siren'],
    stages: [
      { stage: 1, form: 'gill-marked mariner', boon: 'Breathe underwater & +2 Perception in rain/fog', flaw: 'Dry desert heat inflicts -1 CON checks', denoise: 0.38 },
      { stage: 2, form: 'scaled tidekin', boon: 'Pearlescent Scales (+2 AC & Enchanting Song)', flaw: 'Harbor smugglers recognize Vespera deep-covenant marks', denoise: 0.55 },
      { stage: 3, form: 'leviathan siren', boon: 'Maelstrom Surge (Advantage aquatic & +4 Intimidation/Persuasion)', flaw: 'Movement on dry cobblestone feels heavy', denoise: 0.75 },
      { stage: 4, form: 'abyssal sovereign', boon: 'Command Tide (shift weather toward storm/fog once/day)', flaw: 'Beacon-lit temples treat you as an ancient sea-omen', denoise: 0.62 },
    ],
  },
  feline_velvet_curse: {
    id: 'feline_velvet_curse',
    name: 'Velvet-Lynx Glamour',
    tags: ['furry', 'feline', 'lynx'],
    stages: [
      { stage: 1, form: 'lynx-eared rogue', boon: '+2 Stealth & Acrobatics (tufted lynx ears & silk balance)', flaw: 'Restless purr and nocturnal curiosity spoil quiet ambushes', denoise: 0.38 },
      { stage: 2, form: 'velvet pantherid', boon: 'Pounce Riposte (+3 melee claws & silent pawfall)', flaw: 'Aromatic alchemical herbs & catnip fumes provoke Will Strain', denoise: 0.55 },
      { stage: 3, form: 'dire lynx', boon: 'Apex Leap (double jump/dodge distance & +4 Perception)', flaw: 'Quadruped paws bar fine shield or heavy spear grip', denoise: 0.75 },
      { stage: 4, form: 'obsidian astral sphinx', boon: 'Star-Cat Enigma (free Persuasion/Intimidation Advantage & +2 AC)', flaw: 'Riddles and sensual pride compel you into daring wagers', denoise: 0.62 },
    ],
  },
  draconic_ember_scale: {
    id: 'draconic_ember_scale',
    name: 'Ember-Scale Covenant',
    tags: ['scalie', 'dragon', 'ember'],
    stages: [
      { stage: 1, form: 'scale-kissed wanderer', boon: '+1 natural AC & ember-warm resistance against frost', flaw: 'Treasure & gold gleam pulls dangerously at your focus', denoise: 0.38 },
      { stage: 2, form: 'horned drakkin', boon: 'Tail Swipe (+3 damage) & Draconic Fire Breath (short cooldown)', flaw: 'Tight armored suits chafe against growing spinal crests', denoise: 0.55 },
      { stage: 3, form: 'crested wyvern', boon: 'Winged Dive (+4 Athletics & intimidating aerial presence)', flaw: 'Narrow tavern rooms & corridors cramp your wingspan', denoise: 0.75 },
      { stage: 4, form: 'cinder-crowned dragonkin', boon: 'Sovereign Flame (+3 AC, fiery charisma & fire immunity)', flaw: 'Rival dragons and syndicate bounty hunters track your hoard heat', denoise: 0.62 },
    ],
  },
};

export function findTransformationStage(formName = '') {
  const f = String(formName || '').toLowerCase().trim();
  if (!f || /^(human|original|normal|true|mortal)$/i.test(f)) return null;
  for (const tree of Object.values(TRANSFORMATION_TREES)) {
    const match = tree.stages.find(s => s.form.toLowerCase() === f);
    if (match) return { tree, ...match };
  }
  return null;
}

export function getActiveTransformationSummary(character = {}) {
  const stage = findTransformationStage(character?.form);
  if (!stage) return null;
  return {
    treeId: stage.tree.id,
    treeName: stage.tree.name,
    stage: stage.stage,
    maxStage: stage.tree.stages.length,
    form: stage.form,
    boon: stage.boon,
    flaw: stage.flaw,
    tags: stage.tree.tags,
  };
}

export function getActiveTransformationBuild(character = {}) {
  const summary = getActiveTransformationSummary(character);
  if (!summary) return null;
  return {
    ...summary,
    lineName: summary.treeName,
    stabilized: summary.stage >= summary.maxStage,
  };
}

export function getNextStageInTree(treeId, currentStage = 0) {
  const tree = TRANSFORMATION_TREES[treeId];
  if (!tree) return null;
  return tree.stages.find(s => s.stage === currentStage + 1) || null;
}

const STAGE_MECHANICS = {
  'fox-eared adventurer': { skills: { perception: 2, acrobatics: 2 } },
  'half-fox beastfolk': { skills: { survival: 3 } },
  'red fox': { skills: { stealth: 4 } },
  'nine-tail ember kitsune': { acBonus: 2, skills: { deception: 2 } },
  'wolf-marked wanderer': { skills: { athletics: 2, intimidation: 2 } },
  'lupine hybrid': { skills: { survival: 2, athletics: 2 } },
  'silver wolf': { skills: { stealth: 2, perception: 2 } },
  'apex dreadwolf': { acBonus: 1, skills: { intimidation: 3 } },
  'fey-touched adventurer': { skills: { persuasion: 2, performance: 2 } },
  'thorn-crowned fae': { acBonus: 2 },
  'fey dryad': { skills: { stealth: 4 } },
  'archfey courtier': { skills: { persuasion: 3, arcana: 2 } },
  'circuit-veined wanderer': { skills: { investigation: 2, arcana: 2 } },
  'chrome-plated cyborg': { acBonus: 2 },
  'cybernetic synth': { acBonus: 1, skills: { acrobatics: 3, stealth: 2 } },
  'rift-ascended paragon': { acBonus: 2, skills: { arcana: 4 } },
  'gill-marked mariner': { skills: { perception: 2 } },
  'scaled tidekin': { acBonus: 2, skills: { performance: 2 } },
  'leviathan siren': { skills: { intimidation: 4, persuasion: 4 } },
  'abyssal sovereign': { acBonus: 2, skills: { nature: 3, intimidation: 3 } },
  'lynx-eared rogue': { skills: { stealth: 2, acrobatics: 2 } },
  'velvet pantherid': { skills: { stealth: 3, acrobatics: 2 } },
  'dire lynx': { acBonus: 1, skills: { perception: 4, acrobatics: 2 } },
  'obsidian astral sphinx': { acBonus: 2, skills: { persuasion: 3, intimidation: 3 } },
  'scale-kissed wanderer': { acBonus: 1 },
  'horned drakkin': { acBonus: 1, skills: { intimidation: 2 } },
  'crested wyvern': { acBonus: 2, skills: { athletics: 4, intimidation: 2 } },
  'cinder-crowned dragonkin': { acBonus: 3, skills: { persuasion: 3, intimidation: 3 } },
};

export function getTransformationModifiers(character = {}) {
  const stage = findTransformationStage(character?.form);
  if (!stage) return { acBonus: 0, skills: {} };
  const mech = STAGE_MECHANICS[stage.form.toLowerCase()] || {};
  return {
    acBonus: mech.acBonus || 0,
    skills: mech.skills || {},
  };
}

export function getTransformationSkillBonus(character = {}, skill = '') {
  const key = String(skill || '').toLowerCase();
  if (!key) return 0;
  return getTransformationModifiers(character).skills[key] || 0;
}

export function getTransformationAcBonus(character = {}) {
  return getTransformationModifiers(character).acBonus || 0;
}
