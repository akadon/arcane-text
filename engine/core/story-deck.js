import { PLACES } from '../catalog/content/places';
import { CURSE_CATALOG } from '../catalog/content/curses';
import { ITEM_CATALOG } from '../catalog/content/items';
import { generateName } from '../world/names';
import { applyActiveModPacks } from '../rules/mod-loader';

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
      {
        stage: 4,
        form: 'nine-tail ember kitsune',
        appearance: 'radiant nine-tailed copper kitsune-kin weaving pale amber flames around sleek paws and bright fox eyes',
        cue: 'Multiple brushy ember-tipped tails fan behind you—the hex peaks in a dazzling, formidable kitsune bloom.',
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
  {
    id: 'feline_velvet_curse',
    name: 'Velvet-Lynx Glamour',
    enemyName: 'Silk-Paw Enchanter',
    biomes: ['town', 'city', 'forest', 'fey', 'world'],
    formTarget: 'dire lynx',
    stages: [
      {
        stage: 1,
        form: 'lynx-eared rogue',
        appearance: 'anthro hero with tufted lynx ears, golden feline pupils, sleek tail, and soft velvet fur around cheekbones',
        cue: 'Tufted lynx ears prick up from your crown and a lithe tail unfurls behind your cloak.',
      },
      {
        stage: 2,
        form: 'velvet pantherid',
        appearance: 'athletic anthro pantherid beastfolk covered in midnight obsidian fur, clawed paw-hands, feline muzzle, and golden eyes',
        cue: 'Warm sleek fur coats your frame as retracted claws click cleanly into agile feline paws.',
      },
      {
        stage: 3,
        form: 'dire lynx',
        appearance: 'muscular feral dire lynx with dramatic ear tufts, silver-tipped ruff, and glowing amber eyes',
        cue: 'You drop lightly onto plush padded paws as a formidable dire lynx.',
      },
    ],
    intent: 'Drapes enchanted silk hexes over your senses, shifting your body toward sleek feline grace',
  },
  {
    id: 'draconic_ember_scale',
    name: 'Ember-Scale Covenant',
    enemyName: 'Cinder Scale-Priest',
    biomes: ['cave', 'ruins', 'mountain', 'dungeon', 'world'],
    formTarget: 'crested wyvern',
    stages: [
      {
        stage: 1,
        form: 'scale-kissed wanderer',
        appearance: 'adventurer with crimson iridescent scales along neck and forearms, swept obsidian horns, and slit dragon eyes',
        cue: 'Molten warmth blooms under your skin as crimson scales and dark horns break cleanly through.',
      },
      {
        stage: 2,
        form: 'horned drakkin',
        appearance: 'powerful anthro dragonkin covered in shimmering crimson-black scales, ribbed dragon tail, sharp claws, and gleaming golden slit eyes',
        cue: 'A heavy scaled tail uncoils behind you while draconic heat steadies your chest.',
      },
      {
        stage: 3,
        form: 'crested wyvern',
        appearance: 'majestic crested wyvern with leathery crimson wings, horned crest, and glowing ember throat',
        cue: 'Great ember-veined wings unfurl from your shoulders in a roar of ancient heat.',
      },
    ],
    intent: 'Kindles ancient dragonfire that reshapes skin and bone into draconic might',
  },
  {
    id: 'tide_siren_scale',
    name: 'Abyssal Tide-Scale',
    enemyName: 'Bellmire Siren-Cantor',
    biomes: ['coast', 'swamp', 'world', 'town'],
    formTarget: 'leviathan siren',
    stages: [
      {
        stage: 1,
        form: 'gill-marked mariner',
        appearance: 'adventurer with iridescent sea-scale cheeks, webbed fingers, and deep oceanic eyes',
        cue: 'Salt mist clings to your throat as faint gills and shimmering sea-scales bloom along your neck.',
      },
      {
        stage: 2,
        form: 'scaled tidekin',
        appearance: 'sleek scaled tidekin with pearlescent fins along forearms, glowing eyes, and resonant siren voice',
        cue: 'Pearlescent scales armor your shoulders and your breath carries an entrancing harmonic echo.',
      },
      {
        stage: 3,
        form: 'leviathan siren',
        appearance: 'formidable deep-sea siren with luminous crest fins, sapphire-scaled torso, and tidal aura',
        cue: 'You command the tide itself—every wave answers your pulse.',
      },
    ],
    intent: 'Chants salt-cursed harmonics that coat skin in tide-scales and bend currents',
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

export function hydrateTemplate(template, ctx = {}, random = Math.random) {
  const randomPlace = ctx.place || PLACES[Math.floor(random() * PLACES.length)]?.name || 'the Old Frontier';
  const randomCurse = CURSE_CATALOG[Math.floor(random() * CURSE_CATALOG.length)];
  const randomItem = ITEM_CATALOG[Math.floor(random() * ITEM_CATALOG.length)];
  const replacements = {
    '{keeper}': ctx.npc || generateName('human', '', random),
    '{npc}': ctx.npc || generateName('human', '', random),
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

const BIOME_ALIASES = {
  marsh: 'swamp', bog: 'swamp', fen: 'swamp', mire: 'swamp',
  crypt: 'dungeon', cavern: 'cave', underground: 'dungeon', vault: 'dungeon',
  harbor: 'coast', port: 'coast', sea: 'coast', wharf: 'coast', dock: 'coast',
  arcology: 'scifi', cyber: 'scifi', station: 'scifi', orbital: 'scifi',
  village: 'town', plaza: 'town', market: 'town', tavern: 'town',
  glade: 'forest', woods: 'forest', wilderness: 'forest', grove: 'forest',
  peak: 'mountain', highland: 'mountain', ridge: 'mountain',
};

function normalizeBiome(biome = 'world') {
  const b = String(biome || 'world').toLowerCase().trim();
  return BIOME_ALIASES[b] || b;
}

export function pickCreativeThreat(biome = 'world', random = Math.random) {
  const raw = String(biome || 'world').toLowerCase().trim();
  const b = normalizeBiome(raw);
  const threats = applyActiveModPacks({ threats: CREATIVE_THREATS }).threats;
  const exact = threats.filter(t => Array.isArray(t.biomes) ? t.biomes.includes(raw) : true);
  const aliased = exact.length > 0 ? exact : threats.filter(t => Array.isArray(t.biomes) ? t.biomes.includes(b) : true);
  const pool = aliased.length > 0 ? aliased : threats;
  return pool[Math.floor(random() * pool.length)];
}

export function pickVignette(biome = 'world', ctx = {}, random = Math.random) {
  const raw = String(biome || 'world').toLowerCase().trim();
  const b = normalizeBiome(raw);
  const exact = OPEN_WORLD_VIGNETTES.filter(v => v.biomes.includes(raw));
  const aliased = exact.length > 0 ? exact : OPEN_WORLD_VIGNETTES.filter(v => v.biomes.includes(b));
  const pool = aliased.length > 0 ? aliased : OPEN_WORLD_VIGNETTES;
  const pick = pool[Math.floor(random() * pool.length)];
  return {
    ...pick,
    text: hydrateTemplate(pick.text, ctx, random),
  };
}

// Weighted Quality-Based Narrative (QBN) Storylets reactive to character form, region, & weather
export const QBN_STORYLETS = [
  {
    id: 'qbn_fox_shrine_welcome',
    biomes: ['forest', 'fey', 'world'],
    requiresFormTag: 'fox',
    salienceWeight: 5,
    kind: 'opportunity',
    text: 'An overgrown fox-shrine lantern flares gold as your fox traits stir; a hidden stone niche slides open, offering an enchanted charm and a shortcut path toward Moonthorn Glade.',
  },
  {
    id: 'qbn_helios_scanner_glitch',
    biomes: ['scifi', 'town', 'ruins'],
    requiresFormTag: 'synth',
    salienceWeight: 5,
    kind: 'opportunity',
    text: 'A Helios-9 security terminal mistakes your chrome circuitry for Directorate clearance—streaming encrypted courier routes and opening an automated supply drawer.',
  },
  {
    id: 'qbn_rain_harbor_ghost_rig',
    biomes: ['town', 'coast', 'world'],
    requiresWeather: 'rain',
    salienceWeight: 3,
    kind: 'opportunity',
    text: 'Through sheets of rain, an unmarked salvage skiff drifts against the pilings—its lantern still warm, its manifest stamped by the Crimson Veil Syndicate.',
  },
  {
    id: 'qbn_guild_emergency_flare',
    biomes: ['town', 'city', 'world'],
    salienceWeight: 2,
    kind: 'escalation',
    text: 'A crimson guild signal flare bursts overhead from {place}: a SimAdventurer party is pinned down and promising double bounty shares to whoever reaches them first.',
  },
  {
    id: 'qbn_velvet_bathhouse',
    biomes: ['town', 'city', 'coast'],
    salienceWeight: 4,
    kind: 'opportunity',
    text: 'Steam curls from the Velvet Lantern Bathhouse where off-duty wolfkin mercenaries and foxfolk mages soak in scented fur-soothing pools—an alluring merchant {npc} beckons you to share a private alcove, a goblet, or an unlicensed transformation balm.',
  },
  {
    id: 'qbn_luna_pack_hunt',
    biomes: ['forest', 'fey', 'world', 'mountain'],
    salienceWeight: 4,
    kind: 'opportunity',
    text: 'Silver starlight illuminates a mossy clearing where two tall lupine and drakkin outriders guard a glowing cauldron of feral essence—offering pack sanctuary, carnal revelry, or a bold hunt against a stalking apex beast.',
  },
];

export function pickQbnStorylet(state = {}, biome = 'world', ctx = {}, random = Math.random) {
  const b = normalizeBiome(biome);
  const tags = new Set((state.character?.formTags || []).map(t => String(t).toLowerCase()));
  const weather = String(state.weather || 'clear').toLowerCase();
  const storylets = applyActiveModPacks({ storylets: QBN_STORYLETS }).storylets;
  const candidates = storylets.filter(s => {
    if (s.biomes && !s.biomes.includes(b)) return false;
    if (s.requiresFormTag && !tags.has(s.requiresFormTag)) return false;
    if (s.requiresWeather && s.requiresWeather !== weather) return false;
    return true;
  });
  if (candidates.length === 0) return pickVignette(biome, ctx, random);
  const totalWeight = candidates.reduce((sum, s) => sum + (s.salienceWeight || 1), 0);
  let r = random() * totalWeight;
  for (const s of candidates) {
    r -= (s.salienceWeight || 1);
    if (r <= 0) return { ...s, text: hydrateTemplate(s.text, ctx, random) };
  }
  const chosen = candidates[0];
  return { ...chosen, text: hydrateTemplate(chosen.text, ctx, random) };
}
