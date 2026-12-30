// Acyclic leaf module for species booru tags, textures, and prompt tag finalization.
// Shared cleanly by portraits.js, composition.js, and scene.js with zero circular imports.

export const SPECIES_TAG_MAP = [
  { id: 'fox', re: /\b(?:kitsune|nine-tail|foxfolk|vixen|fox)\b/i, tags: 'furry, anthro, fox, vulpine, fluffy fox tail, fox ears, fox snout, paws', neg: 'fox, vulpine, fox tail' },
  { id: 'wolf', re: /\b(?:wolfkin|lupine|dreadwolf|wolf)\b/i, tags: 'furry, anthro, wolf, canine, thick wolf tail, fangs, lupine ears, muscular, fur', neg: 'wolf, lupine, canine' },
  { id: 'feline', re: /\b(?:felinid|lynx|panther|cat|tiger|lion|sphinx)\b/i, tags: 'furry, anthro, feline, lynx ears, sleek tail, whiskers, claws, fur', neg: 'cat, feline, lynx' },
  { id: 'dragon', re: /\b(?:drakkin|dragon|wyvern|wyrm|kobold|scalie)\b/i, tags: 'furry, scalie, anthro dragon, horns, reptilian scales, dragon tail, clawed hands', neg: 'dragon, scalie, reptilian scales, dragon horns' },
  { id: 'deer', re: /\b(?:stagkin|cervid|deer|elk)\b/i, tags: 'furry, anthro deer, antlers, cervid, soft fur, amber eyes, forest mystic', neg: 'deer, cervid, antlers' },
  { id: 'avian', re: /\b(?:aven|griffin|avian|tengu|bird|raven|owl)\b/i, tags: 'furry, avian, anthro griffin, feathered wings, plumage, sharp beak, talons', neg: 'bird, avian, beak, feathered wings' },
  { id: 'aquatic', re: /\b(?:siren|shark|aquatic|tidekin|leviathan|abyssal|gill)\b/i, tags: 'furry, aquatic, anthro shark-siren, glowing fins, gills, pearlescent scales, tail', neg: 'shark, siren, gills, aquatic fins' },
  { id: 'fey', re: /\b(?:fey|dryad|thorn|faun|satyr|archfey)\b/i, tags: 'feywild creature, horns, botanical antlers, leaf crown, glowing eyes, enchanted aura', neg: 'dryad, botanical antlers, leaf crown' },
  { id: 'synth', re: /\b(?:synth|cyborg|chrome|nanite|circuit|paragon|rift-ascended)\b/i, tags: 'magitek cyborg, synth, chrome plating, glowing cyan energy seams, futuristic visor', neg: 'robot, cyborg, chrome plating' },
];

export function findSpeciesEntry(text = '') {
  const s = String(text || '');
  return SPECIES_TAG_MAP.find(m => m.re.test(s)) || null;
}

export function inferSpeciesTags(text = '') {
  return findSpeciesEntry(text)?.tags || '';
}

export function inferSpeciesTexture(text = '') {
  const s = String(text || '').toLowerCase();
  if (/drakkin|dragon|wyvern|wyrm|kobold|scalie/.test(s)) return 'iridescent reptilian scales, detailed horned anatomy';
  if (/aven|griffin|avian|tengu|bird|raven|owl/.test(s)) return 'glossy layered feathers, detailed plumage';
  if (/siren|shark|aquatic|tidekin|leviathan|abyssal|gill/.test(s)) return 'glistening pearlescent scales, sleek aquatic fins';
  if (/synth|cyborg|chrome|nanite|circuit|paragon/.test(s)) return 'sleek chrome magitek plating, glowing energy seams';
  if (/kitsune|fox|wolf|felinid|lynx|panther|cat|tiger|lion|stagkin|deer|elk|faun|satyr|furry|anthro|feral|beastfolk/.test(s)) {
    return 'detailed fluffy fur, expressive snout';
  }
  return 'detailed skin and attire, expressive eyes';
}

const CLOSE_FRAMING_RE = /\b(close[- ]?up|headshot|upper body|bust shot|cowboy shot|face focus)\b/i;
const WIDE_FRAMING_RE = /\b(full body|full figure|wide shot|long shot|establishing shot)\b/i;

export function finalizePromptTags(segments = [], options = {}) {
  const explicitTags = String(options.explicitTags || '');
  const preferClose = CLOSE_FRAMING_RE.test(explicitTags);
  const preferWide = !preferClose && WIDE_FRAMING_RE.test(explicitTags);
  const seen = new Set();
  const out = [];

  for (const seg of segments) {
    if (!seg) continue;
    const tokens = String(seg).split(',').map(t => t.trim()).filter(Boolean);
    for (const tok of tokens) {
      const norm = tok.toLowerCase().replace(/\s+/g, ' ');
      if (!norm || norm === 'break') continue;
      if (preferClose && WIDE_FRAMING_RE.test(norm) && !CLOSE_FRAMING_RE.test(norm)) continue;
      if (preferWide && CLOSE_FRAMING_RE.test(norm) && !WIDE_FRAMING_RE.test(norm)) continue;
      const dedupeKey = norm.replace(/^\(([^:]+):[\d.]+\)$/, '$1');
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      out.push(tok);
    }
  }
  return out.join(', ');
}
