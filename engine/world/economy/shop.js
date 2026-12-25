import { SHOP_TYPES, ITEM_PRICES } from './catalog.js';
import { getRegionalPriceModifier } from './pricing.js';
import { generateShopkeeper } from './shopkeepers.js';

// --- Shop Generation ---
export function generateShop(location, type, random = Math.random) {
  const shopType = SHOP_TYPES[type] || SHOP_TYPES.general_store;
  const regionalMultiplier = getRegionalPriceModifier(location);
  const keeper = generateShopkeeper(random);

  // Pick 6-14 random items from the shop's inventory
  const pool = [...shopType.inventory];
  const itemCount = Math.min(pool.length, 6 + Math.floor(random() * 9));
  const selectedKeys = [];
  const used = new Set();
  while (selectedKeys.length < itemCount && used.size < pool.length) {
    const idx = Math.floor(random() * pool.length);
    if (!used.has(pool[idx])) {
      used.add(pool[idx]);
      selectedKeys.push(pool[idx]);
    }
  }

  // Generate full item entries with prices
  const items = selectedKeys
    .map(key => {
      const priceData = ITEM_PRICES[key];
      if (!priceData) return null;
      const basePrice = priceData.gp;
      const regionalPrice = Math.round(basePrice * regionalMultiplier * 100) / 100;
      return {
        key,
        name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        basePrice,
        regionalPrice,
        category: priceData.category,
        damage: priceData.damage || null,
        type: priceData.type || null,
        properties: priceData.properties || [],
        ac: priceData.ac || null,
        healing: priceData.healing || null,
        rarity: priceData.rarity || 'common',
        identified: true,
        cursed: false,
      };
    })
    .filter(Boolean);

  return {
    id: `shop_${location?.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`,
    type: type,
    typeName: shopType.name,
    icon: shopType.icon,
    location,
    shopkeeper: keeper,
    items,
    regionalMultiplier,
    generateString: () => {
      return `Type "${type}" to browse ${shopType.name} (${keeper.name} the ${keeper.personality})`;
    },
  };
}

// --- Formatting ---
export function formatShopList(shop) {
  if (!shop || !shop.items) return '';
  const lines = shop.items.map(item => {
    const price = `${item.regionalPrice} gp`;
    const details = [];
    if (item.damage) details.push(item.damage);
    if (item.type) details.push(item.type);
    if (item.properties.length > 0) details.push(item.properties.join(', '));
    const detailStr = details.length > 0 ? ` (${details.join(' | ')})` : '';
    return `  ${item.name} — ${price}${detailStr}`;
  });
  return `${shop.typeName} — ${shop.shopkeeper.name} the ${shop.shopkeeper.personality}\n${lines.join('\n')}`;
}

export function formatPrice(price) {
  if (price >= 100) return `${Math.round(price)} gp`;
  if (price >= 1) return `${price.toFixed(1)} gp`;
  if (price >= 0.1) return `${Math.round(price * 10)} sp`;
  return `${Math.round(price * 100)} cp`;
}

export function canAfford(gold, price) {
  return (gold || 0) >= (price || 0);
}

// --- Item Lookup Helpers ---
export function getItemInfo(itemKey) {
  const priceData = ITEM_PRICES[itemKey];
  if (!priceData) return null;
  return {
    key: itemKey,
    name: itemKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    ...priceData,
  };
}

export function getItemsByCategory(category) {
  return Object.entries(ITEM_PRICES)
    .filter(([, data]) => data.category === category)
    .map(([key, data]) => ({
      key,
      name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      ...data,
    }));
}

export function searchItems(query) {
  const q = query.toLowerCase();
  return Object.entries(ITEM_PRICES)
    .filter(([key]) => key.replace(/_/g, ' ').includes(q))
    .map(([key, data]) => ({
      key,
      name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      ...data,
    }));
}

export function buildPurchasedItem(item = {}) {
  const key = String(item.key || item.name || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const armorType = /plate|chain.?mail|ring.?mail|splint/i.test(key) ? 'heavy'
    : /hide|chain.?shirt|scale|breastplate|half.?plate|nano/i.test(key) ? 'medium'
    : /padded|leather|studded/i.test(key) ? 'light'
    : 'none';
  return {
    id: `${key}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    key,
    name: item.name || 'Purchased Item',
    type: item.category === 'weapon' ? 'weapon'
      : item.category === 'armor' ? 'armor'
      : item.category === 'potion' || item.category === 'magic' ? 'consumable'
      : (item.type || 'misc'),
    slot: item.slot || (item.category === 'weapon' ? 'mainhand'
      : item.category === 'armor' && (item.ac || 0) > 2 ? 'chest'
      : key === 'shield' ? 'offhand'
      : 'none'),
    description: item.description || `${item.name || 'Purchased Item'} — ${item.damage || item.healing || item.ac ? `Stats: ${[item.damage ? `DMG ${item.damage}` : '', item.ac ? `AC ${item.ac}` : '', item.healing ? `Heal ${item.healing}` : ''].filter(Boolean).join(', ')}` : 'A purchased item.'}`,
    rarity: item.rarity || 'common',
    identified: true,
    value: item.regionalPrice || item.basePrice || item.value || 0,
    damageDie: item.damage || null,
    damageType: item.type || null,
    armorType: item.category === 'armor' ? armorType : undefined,
    shield: key === 'shield',
    stats: {
      damage: item.damage ? parseInt(item.damage.match(/\d+/)?.[0] || 0, 10) : (item.stats?.damage || 0),
      armor: item.ac || item.stats?.armor || 0,
      healing: item.healing ? parseInt(item.healing.match(/\d+/)?.[0] || 0, 10) : (item.stats?.healing || 0),
    },
  };
}
