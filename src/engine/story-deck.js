import { PLACES } from '../services/content/places';
import { CURSE_CATALOG } from '../services/content/curses';
import { ITEM_CATALOG } from '../services/content/items';
import { generateName } from '../services/names';

// Creative combat & encounter threat traits that drive dynamic story/body consequences
// instead of generic HP-only slugfests.
export const CREATIVE_THREATS = [
  {
    id: 'feral_fox_hex',
    name: 'Vixen’s Wild Hex',
    enemyName: 'Briar Hex-Weaver',
    biomes: ['forest', 'fey', 'swamp', 'town', 'world'],
    formTarget: 'red fox',
    stages: [
      {
        stage: 1,
        form: 'fox-eared adventurer',
        appearance: 'humanoid adventurer sprouting pointed copper-red fox ears, amber slit eyes, and a bushy white-tipped fox tail',
        cue: 'Warm copper fur prickles along your ears and a bushy fox tail bursts from your spine; your hearing sharpens wildly.',
      },
      {
        stage: 2,
        form: 'half-fox beastfolk',
        appearance: 'half-transformed copper-red fox humanoid with sleek russet fur, dark-tipped paws, sharp fox muzzle, amber eyes, and thick tail',
        cue: 'Sleek russet fur sweeps over your arms and jaw, lengthening into a sharp fox muzzle while agile instincts flood your muscles.',
      },
      {
        stage: 3,
        form: 'red fox',
        appearance: 'sleek copper-red feral fox with bright amber eyes, dark-stockinged paws, pointed ears, and a plush white-tipped tail',
        cue: 'Your silhouette drops onto four lithe paws as the hex completes—you are now a swift, cunning red fox with your mind intact.',
      },
    ],
    intent: 'Weaves playful beast-hex bolts that deepen your transformation into a fox with every touch',
  },
  {
    id: 'lupine_bloodmark',
    name: 'Silver-Wolf Bloodmark',
    enemyName: 'Moonfang Stalker',
    biomes: ['forest', 'mountain', 'ruins', 'world'],
    formTarget: 'silver wolf',
    stages: [
      {
        stage: 1,
        form: 'wolf-marked wanderer',
        appearance: 'adventurer with glowing golden wolf eyes, sharpened fangs, tufted wolf ears, and a silver-grey tail',
        cue: 'Your teeth lengthen into fangs and a low growl vibrates in your chest as silver-grey fur tufts around your ears.',
      },
      {
        stage: 2,
        form: 'lupine hybrid',
        appearance: 'powerful silver-grey werewolf hybrid with heavy furred shoulders, clawed hands, lupine snout, and fierce golden eyes',
        cue: 'Broad silver fur and heavy claws surge across your limbs; every scent in the air hits you like thunder.',
      },
      {
        stage: 3,
        form: 'silver wolf',
        appearance: 'large silver-grey timber wolf with luminous amber eyes, thick winter ruff, and scarred muzzle',
        cue: 'Your body locks into the form of a formidable silver wolf, quick and relentless.',
      },
    ],
    intent: 'Rakes with moon-cursed claws that pull your body toward a silver wolf’s shape',
  },
  {
    id: 'collar_of_binding',
    name: 'Gilded Yoke',
    enemyName: 'Chain-Cantor',
    biomes: ['town', 'city', 'dungeon', 'ruins', 'scifi'],
    formTarget: '',
    stages: [
      {
        stage: 1,
        form: '',
        appearance: '',
        cue: 'A warm ring of spectral gold tightens around your throat—every command spoken by the Cantor rings seductively loud in your ears.',
      },
      {
        stage: 2,
        form: '',
        appearance: '',
        cue: 'Luminous filigree links shimmer across your wrists; obeying feels dangerously easy, though your cleverness remains sharp.',
      },
      {
        stage: 3,
        form: '',
        appearance: '',
        cue: 'The Gilded Yoke snaps shut with a chiming lock—breaking free now takes wits, sabotage, or turning the Cantor’s own contract.',
      },
    ],
    intent: 'Casts golden binding sigils that try to collar and command you instead of killing you',
  },
  {
    id: 'fey_glamour_bloom',
    name: 'Thorn-Court Glamour',
    enemyName: 'Petal Masquerader',
    biomes: ['fey', 'forest', 'town', 'city'],
    formTarget: 'fey dryad',
    stages: [
      {
        stage: 1,
        form: 'fey-touched adventurer',
        appearance: 'adventurer with luminescent petal markings, elongated fae ears, shimmering iridescent eyes, and drifting blossoms',
        cue: 'Iridescent blossoms trace your cheekbones and your voice picks up a melodic, disarming lilt.',
      },
      {
        stage: 2,
        form: 'thorn-crowned fae',
        appearance: 'ethereal fey figure woven in living rose-vines, glowing amber-green eyes, porcelain-petal skin, and luminous antlers',
        cue: 'Living rose-vines curl around your shoulders and delicate antler-shoots crown your brow.',
      },
      {
        stage: 3,
        form: 'fey dryad',
        appearance: 'otherworldly fey dryad of glowing blossom-silk, living thorns, luminous eyes, and graceful woodland form',
        cue: 'The glamour claims your whole figure—you move with effortless fey grace, drawing every gaze in the clearing.',
      },
    ],
    intent: 'Spins intoxicating fey glamour that reshapes your appearance and tempts bargains',
  },
  {
    id: 'chrome_nanite_bloom',
    name: 'Helios Nanite Bloom',
    enemyName: 'Rogue Synth-Warden',
    biomes: ['scifi', 'ruins', 'dungeon'],
    formTarget: 'cybernetic synth',
    stages: [
      {
        stage: 1,
        form: 'circuit-veined wanderer',
        appearance: 'adventurer with glowing cyan holographic circuits tracing cheekbones and forearms, luminous visor-like irises',
        cue: 'Cool cyan micro-filaments spiderweb across your skin, humming with alien telemetry and heightened reflexes.',
      },
      {
        stage: 2,
        form: 'chrome-plated cyborg',
        appearance: 'sleek magitek cyborg with pearl-white alloy plating, glowing cyan energy seams, and synthetic optics',
        cue: 'Smooth pearl-white alloy plates lock over your shoulders and forearms; your vision overlays glowing tactical readouts.',
      },
      {
        stage: 3,
        form: 'cybernetic synth',
        appearance: 'sculpted futuristic android-synth in luminous obsidian and white alloy with glowing cyan core and sleek articulated frame',
        cue: 'The nanite weave finishes reshaping your chassis into a radiant Helios synth—faster, tireless, and attuned to machine networks.',
      },
    ],
    intent: 'Fires adaptive nanite arcs that weave futuristic cybernetic plating into your body',
  },
  {
    id: 'mirror_thief',
    name: 'Glass-Double Snare',
    enemyName: 'Mirror Phantasm',
    biomes: ['town', 'dungeon', 'ruins', 'cave', 'scifi'],
    formTarget: '',
    stages: [
      {
        stage: 1,
        form: '',
        appearance: '',
        cue: 'Your shadow peels an inch off the floor and copies your grin a heartbeat too late.',
      },
      {
        stage: 2,
        form: '',
        appearance: '',
        cue: 'The Phantasm wears your exact face and voice, mocking your posture and stealing your footing.',
      },
      {
        stage: 3,
        form: '',
        appearance: '',
        cue: 'Bystanders cannot tell which of you is the real traveler—you must outwit your own reflection.',
      },
    ],
    intent: 'Steals your reflection and voice to sow confusion and split onlookers’ loyalties',
  },
];

export const OPEN_WORLD_VIGNETTES = [
  {
    id: 'guild_urgent_board',
    kind: 'opportunity',
    biomes: ['town', 'city'],
    text: 'A runner nails a wax-sealed bounty notice onto the Guild board—gold, an unidentified relic, and a warning about strange transformations on the road.',
  },
  {
    id: 'wandering_curio_peddler',
    kind: 'opportunity',
    biomes: ['town', 'world', 'forest', 'coast', 'scifi'],
    text: 'A masked curio peddler unrolls velvet over a crate, offering an unmarked relic at half price—no refunds, and the box hums faintly.',
  },
  {
    id: 'rift_courier_drop',
    kind: 'opportunity',
    biomes: ['town', 'world', 'ruins', 'scifi'],
    text: 'A breathless courier wearing a luminous Helios-9 transit badge drops a humming data-cylinder near your boots before vanishing into the crowd.',
  },
  {
    id: 'shrine_transformation_omen',
    kind: 'complication',
    biomes: ['forest', 'fey', 'swamp', 'cave', 'world'],
    text: 'An overgrown fox-and-moon shrine radiates sudden warmth; touching or passing its lantern haze tingles across your skin like a dormant hex.',
  },
  {
    id: 'faction_checkpoint',
    kind: 'complication',
    biomes: ['town', 'world', 'coast', 'scifi'],
    text: 'Armed agents of {faction} block the way ahead, questioning travelers and searching packs for contraband tied to {place}.',
  },
  {
    id: 'stranger_wager',
    kind: 'opportunity',
    biomes: ['town', 'city', 'scifi'],
    text: 'A charismatic stranger named {npc} slides a drink across the counter and offers a high-stakes wager involving a secret passage into {place}.',
  },
  {
    id: 'cursed_whisper',
    kind: 'complication',
    biomes: ['dungeon', 'cave', 'ruins', 'swamp', 'world'],
    text: 'A strange artifact nearby pulses with {curseHint}; something unseen tests your willpower and offers power in exchange for a change.',
  },
  {
    id: 'rival_party',
    kind: 'complication',
    biomes: ['world', 'forest', 'dungeon', 'ruins', 'town'],
    text: 'A cocky rival adventurer named {npc} arrives pursuing the exact same lead—eager to outshine, undercut, or strike an uneasy alliance with you.',
  },
  {
    id: 'sky_rail_glimpse',
    kind: 'opportunity',
    biomes: ['world', 'mountain', 'ruins', 'scifi'],
    text: 'Far on the horizon, a silver-blue beam arcs from the spires of Helios-9 Arcology, briefly illuminating a forgotten Riftway marker nearby.',
  },
];

export function hydrateTemplate(template, ctx = {}) {
  const randomPlace = ctx.place || PLACES[Math.floor(Math.random() * PLACES.length)]?.name || 'the Old Frontier';
  const randomCurse = CURSE_CATALOG[Math.floor(Math.random() * CURSE_CATALOG.length)];
  const randomItem = ITEM_CATALOG[Math.floor(Math.random() * ITEM_CATALOG.length)];
  const replacements = {
    '{keeper}': ctx.npc || generateName('human'),
    '{npc}': ctx.npc || generateName('human'),
    '{faction}': ctx.faction || 'the Crimson Veil Syndicate',
    '{place}': randomPlace,
    '{artifact}': ctx.artifact || randomItem?.name || 'a sealed relic',
    '{treasure}': randomItem?.name || 'a sealed curio',
    '{secret}': ctx.secret || 'a hidden Rift covenant',
    '{danger}': ctx.danger || 'a prowling hex-beast',
    '{mark}': 'a glowing chalk sigil',
    '{curseHint}': randomCurse?.warning || 'an eerie shifting aura',
  };
  let out = String(template || '');
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}

export function pickCreativeThreat(biome = 'world', random = Math.random) {
  const b = String(biome || 'world').toLowerCase();
  const matching = CREATIVE_THREATS.filter(t => t.biomes.includes(b));
  const pool = matching.length > 0 ? matching : CREATIVE_THREATS;
  return pool[Math.floor(random() * pool.length)];
}

export function pickVignette(biome = 'world', ctx = {}, random = Math.random) {
  const b = String(biome || 'world').toLowerCase();
  const matching = OPEN_WORLD_VIGNETTES.filter(v => v.biomes.includes(b));
  const pool = matching.length > 0 ? matching : OPEN_WORLD_VIGNETTES;
  const pick = pool[Math.floor(random() * pool.length)];
  return {
    ...pick,
    text: hydrateTemplate(pick.text, ctx),
  };
}
