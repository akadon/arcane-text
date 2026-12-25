/**
 * Build a rich, comma-separated prompt suitable for image generation.
 */
export const SPECIES_COAT_PRESETS = {
  kitsune: [
    'russet-copper fur with ivory-white chest fluff, white-tipped fluffy fox tail, amber slit eyes, lithe agile build',
    'silver-white snow fur with crimson ear tips, pale ice-blue eyes, nine-tail shimmer, slender grace',
    'midnight charcoal fur with gold-tipped ruff, piercing emerald eyes, fox mask markings',
  ],
  wolfkin: [
    'silver-grey thick winter pelt, amber eyes, scar over left eyebrow, broad muscular build',
    'obsidian black fur with pale ash chest fur, bright golden eyes, heavy furred shoulders',
    'tawny timber-brown pelt, notched wolf ear, emerald eyes, battle-hardened build',
  ],
  felinid: [
    'sleek velvet obsidian fur, luminous gold feline eyes, tufted lynx ears, lithe predatory build',
    'warm snow-leopard rosette fur, pale green eyes, thick spotted tail, athletic acrobat build',
    'russet sand-lynx fur with pale ivory underside, piercing amber pupils, sharp clawed paws',
  ],
  drakkin: [
    'iridescent crimson and obsidian scales, swept dark horns, glowing molten-gold slit eyes, muscular chest',
    'azure sapphire scales with silver belly plates, curved horns, bright cyan eyes, thick dragon tail',
    'emeraldmoss scales with bronze crest horns, amber eyes, powerful horned frame',
  ],
  stagkin: [
    'soft fawn-chestnut fur with speckled hide, proud branched antlers, warm moss-green eyes, serene mystic build',
    'pale winter-cream pelt, silver antlers adorned with ivy, violet eyes, graceful build',
  ],
  aven: [
    'golden-bronze eagle plumage with snowy tawny lioness coat beneath, sharp amber eyes, broad feathered wings',
    'raven-black glossy feathers with violet sheen, steel-blue eyes, sleek winged hunter build',
  ],
  default: [
    'expressive eyes, weathered travel cloak over fantasy gear, athletic adventurer build',
    'striking silhouette, ornate guild sigil clasp, sharp confident gaze, seasoned warrior build',
  ],
};

export function randomSpeciesCoat(raceOrForm = 'kitsune', random = Math.random) {
  const key = String(raceOrForm || '').toLowerCase();
  const matched = Object.keys(SPECIES_COAT_PRESETS).find(k => k !== 'default' && key.includes(k));
  const pool = SPECIES_COAT_PRESETS[matched || 'default'];
  return pool[Math.floor(random() * pool.length)];
}
