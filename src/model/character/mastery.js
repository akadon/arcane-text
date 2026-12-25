// --- Weapon Mastery (D&D 2024) ---
export const WEAPON_MASTERY_PROPERTIES = {
  cleave: {
    name: 'Cleave',
    description: 'On hit, deal ability modifier damage to another enemy within 5 feet',
    weapons: ['greataxe', 'halberd'],
  },
  graze: {
    name: 'Graze',
    description: 'On miss, deal ability modifier minimum damage',
    weapons: ['glaive', 'greatsword'],
  },
  nick: {
    name: 'Nick',
    description: 'Make off-hand attack as part of Attack action',
    weapons: ['dagger', 'scimitar', 'light_hammer', 'sickle'],
  },
  push: {
    name: 'Push',
    description: 'On hit, push target up to 10 feet away',
    weapons: ['greatsword', 'maul', 'warhammer', 'heavy_crossbow', 'greatclub', 'pike', 'lance'],
  },
  sap: {
    name: 'Sap',
    description: "On hit, target has disadvantage on its next attack roll",
    weapons: ['mace', 'morningstar', 'flail', 'longsword', 'spear', 'quarterstaff'],
  },
  slow: {
    name: 'Slow',
    description: 'On hit, reduce target speed by 10 feet until your next turn',
    weapons: ['javelin', 'longbow', 'shortbow', 'sling', 'club', 'whip', 'light_crossbow'],
  },
  topple: {
    name: 'Topple',
    description: 'On hit, target makes CON save or falls prone',
    weapons: ['battleaxe', 'lance', 'maul', 'trident'],
  },
  vex: {
    name: 'Vex',
    description: 'On hit, gain advantage on next attack against that target',
    weapons: ['handaxe', 'rapier', 'shortsword', 'dart', 'blowgun'],
  },
};

// Simple weapon-to-mastery lookup for quick reference
export const WEAPON_MASTERY = Object.fromEntries(
  Object.entries(WEAPON_MASTERY_PROPERTIES).flatMap(([key, mastery]) =>
    mastery.weapons.map(w => [w, key])
  )
);

export function getWeaponMastery(weaponName) {
  if (!weaponName) return null;
  const name = weaponName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  // Direct match
  const masteryKey = WEAPON_MASTERY[name];
  if (masteryKey) {
    const mastery = WEAPON_MASTERY_PROPERTIES[masteryKey];
    return mastery ? { key: masteryKey, ...mastery } : null;
  }
  // Partial match (e.g. "Steel Longsword" matches "longsword")
  for (const [wKey, mKey] of Object.entries(WEAPON_MASTERY)) {
    if (name.includes(wKey)) {
      const mastery = WEAPON_MASTERY_PROPERTIES[mKey];
      return mastery ? { key: mKey, ...mastery } : null;
    }
  }
  return null;
}
