// Hexcrawl map: procedural hex map generation with POIs

const TERRAIN_TYPES = ['forest', 'plains', 'hills', 'mountain', 'swamp', 'desert', 'coastal', 'river', 'lake', 'ruins'];
const TERRAIN_COLORS = {
  forest: '#2d5a1e', plains: '#6b8e3a', hills: '#8a7d5e', mountain: '#6e6e6e',
  swamp: '#4a5d23', desert: '#d4b896', coastal: '#4a8fa8', river: '#3a7ca5',
  lake: '#2e6b8a', ruins: '#8a6e4a',
};

const POI_TYPES = [
  { type: 'village', label: 'Village', icon: '\u{1F3D8}' },
  { type: 'town', label: 'Town', icon: '\u{1F3D9}' },
  { type: 'dungeon', label: 'Dungeon', icon: '\u{1F3F0}' },
  { type: 'tower', label: 'Tower', icon: '\u{1F5FC}' },
  { type: 'ruins', label: 'Ruins', icon: '\u{1F3DB}' },
  { type: 'cave', label: 'Cave', icon: '\u{26F0}' },
  { type: 'shrine', label: 'Shrine', icon: '\u{26E9}' },
  { type: 'camp', label: 'Camp', icon: '\u{1F3D5}' },
  { type: 'bridge', label: 'Bridge', icon: '\u{1F309}' },
  { type: 'monument', label: 'Monument', icon: '\u{1F5FF}' },
];

const POI_NAMES = {
  village: ['Thornwall', 'Millbrook', 'Ashford', 'Greenhaven', 'Stonebridge', 'Riverbend', 'Oakvale', 'Westmere'],
  town: ['Korrath', 'Silverport', 'Dunmire', 'Highcross', 'Ironforge', 'Shadowfen', 'Brightwater', 'Kingsmark'],
  dungeon: ['The Sunken Vault', 'Crypt of Whispers', 'Halls of the Dead', 'The Iron Maze', 'Shadowfang Depths', 'Tomb of the Forgotten'],
  tower: ['Tower of Stars', 'The Spire', 'Watchtower of the North', 'Mage\'s Spire', 'The Broken Pinnacle'],
  ruins: ['Old Korrath', 'Temple of the Lost', 'The Crumbled Keep', 'Shattered Sanctum', 'Ruins of the First Age'],
  cave: ['Echo Cavern', 'Glimmerdark', 'The Winding Deep', 'Crystal Grotto', 'The Maw'],
  shrine: ['Shrine of the Wind', 'Altar of Stone', 'The Wayfarer\'s Rest', 'Shrine of the Moon'],
  camp: ['Hunter\'s Rest', 'Trade Camp', 'The Crossroads', 'Traveler\'s Haven'],
};

export function generateHexMap(width = 10, height = 8, seed = Date.now()) {
  const hexes = [];
  // Simple deterministic pseudo-random
  let rng = seed % 2147483647;
  const rand = () => { rng = (rng * 16807) % 2147483647; return (rng - 1) / 2147483646; };

  for (let q = 0; q < width; q++) {
    for (let r = 0; r < height; r++) {
      // Bias terrain based on position
      const edgeDist = Math.min(q, r, width - 1 - q, height - 1 - r);
      const terrainRoll = rand();

      let terrain;
      if (edgeDist === 0) {
        terrain = rand() > 0.5 ? 'mountain' : 'coastal';
      } else if (edgeDist <= 1 && rand() > 0.7) {
        terrain = 'coastal';
      } else if (terrainRoll < 0.25) terrain = 'forest';
      else if (terrainRoll < 0.45) terrain = 'plains';
      else if (terrainRoll < 0.60) terrain = 'hills';
      else if (terrainRoll < 0.70) terrain = 'mountain';
      else if (terrainRoll < 0.78) terrain = 'swamp';
      else if (terrainRoll < 0.85) terrain = 'river';
      else if (terrainRoll < 0.90) terrain = 'lake';
      else if (terrainRoll < 0.95) terrain = 'desert';
      else terrain = 'ruins';

      hexes.push({ q, r, terrain, poi: null, explored: false, visible: false });
    }
  }

  // Place POIs
  const poiCount = Math.floor(width * height * 0.12);
  for (let i = 0; i < poiCount; i++) {
    const hex = hexes[Math.floor(rand() * hexes.length)];
    if (!hex.poi && hex.terrain !== 'water') {
      const poiType = POI_TYPES[Math.floor(rand() * POI_TYPES.length)];
      const names = POI_NAMES[poiType.type] || ['Unknown'];
      hex.poi = {
        ...poiType,
        name: names[Math.floor(rand() * names.length)],
        description: `A ${poiType.label.toLowerCase()} in the ${hex.terrain}.`,
      };
    }
  }

  // Set starting hex as explored
  if (hexes.length > 0) {
    const centerIdx = Math.floor(height / 2) * width + Math.floor(width / 2);
    if (hexes[centerIdx]) {
      hexes[centerIdx].explored = true;
      hexes[centerIdx].visible = true;
      if (!hexes[centerIdx].poi) {
        hexes[centerIdx].poi = { type: 'camp', label: 'Camp', icon: '\u{1F3D5}', name: 'Starting Camp', description: 'Your base camp.' };
      }
    }
  }

  return { hexes, width, height, seed };
}

export function exploreHex(hexMap, q, r, radius = 1) {
  const updated = hexMap.hexes.map(h => {
    const dist = Math.max(Math.abs(h.q - q), Math.abs(h.r - r), Math.abs(-h.q - h.r - (-q - r)));
    if (dist <= radius) {
      return { ...h, explored: true, visible: true };
    }
    return h;
  });
  return { ...hexMap, hexes: updated };
}

export function getTerrainColor(terrain) {
  return TERRAIN_COLORS[terrain] || '#555';
}

export function getHexAt(hexMap, q, r) {
  return hexMap.hexes.find(h => h.q === q && h.r === r);
}

export function getVisibleHexes(hexMap) {
  return hexMap.hexes.filter(h => h.visible);
}

export function getExploredHexes(hexMap) {
  return hexMap.hexes.filter(h => h.explored);
}

export function getPois(hexMap) {
  return hexMap.hexes.filter(h => h.poi && h.explored).map(h => ({ q: h.q, r: h.r, ...h.poi, terrain: h.terrain }));
}
