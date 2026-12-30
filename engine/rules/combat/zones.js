// 4-Zone Theatre-of-the-Mind Battlefield (Engaged -> Near -> Far -> Distant)
// Linked directly to zone-chemistry.js surfaces, landmarks, and AOE target bands.

export const ZONE_ORDER = ['engaged', 'near', 'far', 'distant'];

export const AOE_TARGET_BANDS = {
  tiny: { min: 1, max: 2, label: 'Tiny (1-2 targets)' },
  small: { min: 2, max: 2, label: 'Small (2 targets)' },
  large: { min: 3, max: 4, label: 'Large (3-4 targets)' },
  line: { min: 2, max: 3, label: 'Line (2-3 targets)' },
};

export function createBattlefieldZones(location = 'Aurelia Crossing', chemistry = null) {
  const isDock = /dock|port|berth|pier|wharf|harbor/i.test(location);
  const isSciFi = /helios|arcology|sector|spire/i.test(location);
  return {
    engaged: {
      id: 'engaged',
      label: isDock ? 'Dock Apron' : isSciFi ? 'Deck Floor' : 'Front Line',
      landmark: 'Melee Clash',
      surface: chemistry?.engaged?.surface || null,
      hazardDamage: 0,
    },
    near: {
      id: 'near',
      label: isDock ? 'Oil-Slick Pier' : isSciFi ? 'Conduit Walk' : 'Flank Cover',
      landmark: chemistry?.near?.surface ? `Hazard (${chemistry.near.surface})` : 'Low Cover',
      surface: chemistry?.near?.surface || (isDock ? 'oil' : null),
      hazardDamage: chemistry?.near?.surface === 'fire' || chemistry?.near?.surface === 'acid' ? 4 : 0,
    },
    far: {
      id: 'far',
      label: isDock ? 'Crane Platform' : isSciFi ? 'Catwalk Overlook' : 'High Ground',
      landmark: 'High Ground (+1 ranged)',
      surface: chemistry?.far?.surface || null,
      hazardDamage: 0,
    },
    distant: {
      id: 'distant',
      label: isDock ? 'Warehouse Gate' : isSciFi ? 'Airlock Bulkhead' : 'Escape Route',
      landmark: 'Exit / Reinforcements',
      surface: null,
      hazardDamage: 0,
    },
  };
}

export function zoneIndex(zoneId = 'engaged') {
  const idx = ZONE_ORDER.indexOf(String(zoneId || 'engaged').toLowerCase());
  return idx >= 0 ? idx : 0;
}

export function moveEntityZone(entity = {}, direction = 'closer') {
  if (entity.slowed && direction === 'closer') {
    return { entity, moved: false, reason: 'Slowed: cannot advance a zone this round.' };
  }
  const cur = zoneIndex(entity.zone);
  const nextIdx = direction === 'closer'
    ? Math.max(0, cur - 1)
    : Math.min(ZONE_ORDER.length - 1, cur + 1);
  if (nextIdx === cur) return { entity, moved: false, reason: 'Already at zone boundary.' };
  return {
    entity: { ...entity, zone: ZONE_ORDER[nextIdx] },
    moved: true,
    from: ZONE_ORDER[cur],
    to: ZONE_ORDER[nextIdx],
  };
}

export function shoveEntityZone(entity = {}, zones = {}, steps = 1) {
  const cur = zoneIndex(entity.zone);
  const nextIdx = Math.min(ZONE_ORDER.length - 1, cur + Math.max(1, steps));
  const destId = ZONE_ORDER[nextIdx];
  const destZone = zones?.[destId] || {};
  const surface = destZone.surface || null;
  let hazardDamage = Number(destZone.hazardDamage) || 0;
  let hazardNote = '';
  if (surface === 'fire' || surface === 'lava') {
    hazardDamage = Math.max(hazardDamage, 5);
    hazardNote = `shoved into ${surface} for ${hazardDamage} hazard damage`;
  } else if (surface === 'oil' || surface === 'ice') {
    hazardNote = `shoved onto ${surface} (footing compromised)`;
  } else if (surface === 'water' || surface === 'acid') {
    hazardDamage = surface === 'acid' ? Math.max(hazardDamage, 4) : hazardDamage;
    hazardNote = `shoved into ${surface}`;
  }
  return {
    entity: { ...entity, zone: destId, hp: Math.max(0, (entity.hp || 0) - hazardDamage), defeated: (entity.hp || 0) - hazardDamage <= 0 },
    from: ZONE_ORDER[cur],
    to: destId,
    moved: nextIdx !== cur,
    surface,
    hazardDamage,
    hazardNote,
  };
}
