import { useState, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import {
  generateShop,
  getBuyPrice,
  getSellPrice,
  hagglePrice,
  formatPrice,
  canAfford,
  SHOP_TYPES,
} from '../services/economy';
import { itemDisplayName } from '../services/item-generator';

export default function ShopPanel({ onClose, initialShop = null }) {
  const { state, dispatch } = useGame();
  const [shop, setShop] = useState(initialShop);
  const [activeTab, setActiveTab] = useState('buy');
  const [selectedItem, setSelectedItem] = useState(null);
  const [transactionLog, setTransactionLog] = useState([]);
  const gold = state.resources?.gold || 0;
  const inventory = state.inventory || [];
  const chaMod = Math.floor(((state.character.stats?.cha || 10) - 10) / 2);

  const addLog = useCallback((msg) => {
    setTransactionLog(prev => [...prev.slice(-9), { id: Date.now(), text: msg }]);
  }, []);

  const handleOpenShop = useCallback((type) => {
    const newShop = generateShop(state.currentLocation, type);
    setShop(newShop);
    setActiveTab('buy');
    setSelectedItem(null);
    addLog(`You enter ${newShop.typeName}. ${newShop.shopkeeper.name}: "${newShop.shopkeeper.opener}"`);
  }, [state.currentLocation, addLog]);

  const handleBuy = useCallback((item) => {
    const price = item.haggleDone && item.hagglePrice != null
      ? item.hagglePrice
      : getBuyPrice(item.key, shop, chaMod);
    if (price === null) return;
    if (!canAfford(gold, price)) {
      addLog(`Not enough gold to buy ${item.name} (need ${formatPrice(price)}).`);
      return;
    }
    const cost = Math.ceil(price);
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -cost });
    const armorType = /plate|chain.?mail|ring.?mail|splint/i.test(item.key || '') ? 'heavy'
      : /hide|chain.?shirt|scale|breastplate|half.?plate|nano/i.test(item.key || '') ? 'medium'
      : /padded|leather|studded/i.test(item.key || '') ? 'light'
      : 'none';
    const inventoryItem = {
      id: item.key + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: item.name,
      type: item.category === 'weapon' ? 'weapon'
        : item.category === 'armor' ? 'armor'
        : item.category === 'potion' || item.category === 'magic' ? 'consumable'
        : 'misc',
      slot: item.category === 'weapon' ? 'mainhand'
        : item.category === 'armor' && item.ac > 2 ? 'chest'
        : item.key === 'shield' ? 'offhand'
        : 'none',
      description: `${item.name} — ${item.damage || item.healing || item.ac ? `Stats: ${[item.damage ? 'DMG ' + item.damage : '', item.ac ? 'AC ' + item.ac : '', item.healing ? 'Heal ' + item.healing : ''].filter(Boolean).join(', ')}` : 'A purchased item.'}`,
      rarity: item.rarity || 'common',
      identified: true,
      value: item.regionalPrice || item.basePrice || 0,
      damageDie: item.damage || null,
      damageType: item.type || null,
      armorType: item.category === 'armor' ? armorType : undefined,
      shield: item.key === 'shield',
      stats: {
        damage: item.damage ? parseInt(item.damage.match(/\d+/)?.[0] || 0, 10) : 0,
        armor: item.ac || 0,
        healing: item.healing ? parseInt(item.healing.match(/\d+/)?.[0] || 0, 10) : 0,
      },
    };
    dispatch('ADD_ITEM', inventoryItem);
    addLog(`Bought ${item.name} for ${formatPrice(cost)}.`);
    setSelectedItem(null);
  }, [shop, gold, chaMod, dispatch, addLog]);

  const handleSell = useCallback((item) => {
    if (item.identified === false) {
      addLog(`${item.name} is unidentified. Identify it before selling it.`);
      return;
    }
    const itemKey = item.key || item.name?.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const priced = getSellPrice(itemKey);
    const fallback = Math.floor((item.value || item.stats?.value || (item.stats?.damage > 5 ? 10 : item.stats?.armor > 3 ? 15 : 5)) * 0.5);
    const price = Math.max(1, Math.floor(priced ?? fallback));
    dispatch('REMOVE_ITEM', item.id);
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: price });
    addLog(`Sold ${item.name} for ${formatPrice(price)}.`);
  }, [dispatch, addLog]);

  const handleHaggle = useCallback((item) => {
    const currentPrice = getBuyPrice(item.key, shop, chaMod);
    const persuasionMod = Math.floor(((state.character.stats?.cha || 10) - 10) / 2)
      + ((state.skillProficiencies || []).includes('persuasion') ? (state.proficiencyBonus || 2) : 0);
    const result = hagglePrice(currentPrice, persuasionMod);
    if (result.success) {
      addLog(result.message);
      // Apply the haggle price for this item
      setSelectedItem({ ...item, hagglePrice: result.finalPrice, haggleDone: true });
    } else {
      addLog(result.message);
    }
  }, [shop, chaMod, state.character.stats?.cha, state.skillProficiencies, state.proficiencyBonus, addLog]);

  const handleCloseShop = () => {
    setShop(null);
    setSelectedItem(null);
  };

  // Show shop type selection if no shop is open
  if (!shop) {
    const isScifi = state.locationEnvironment === 'scifi'
      || state.worldGraph?.nodes?.[state.currentLocation]?.environment === 'scifi'
      || /helios|arcology|synth|cyber/i.test(state.currentLocation || '');
    const availableShops = Object.entries(SHOP_TYPES).filter(([key, meta]) => {
      const loc = (state.currentLocation || '').toLowerCase();
      if (meta.scifiOnly && !isScifi) return false;
      if (loc.includes('dungeon') || loc.includes('wilderness')) {
        return key === 'general_store' || key === 'tavern';
      }
      return true;
    }).sort(([, a], [, b]) => (b.scifiOnly ? 1 : 0) - (a.scifiOnly ? 1 : 0));

    return (
      <div className="shop-panel-overlay">
        <div className="shop-panel">
          <div className="shop-header">
            <span className="shop-title">Shops in {state.currentLocation}</span>
            <button className="shop-close" onClick={onClose}>&times;</button>
          </div>
          <div className="shop-body">
            <p className="shop-intro">Choose a shop to visit:</p>
            <div className="shop-type-grid">
              {availableShops.map(([key, s]) => (
                <button
                  key={key}
                  className="shop-type-card"
                  onClick={() => handleOpenShop(key)}
                >
                  <span className="shop-type-icon">{s.icon}</span>
                  <span className="shop-type-name">{s.name}</span>
                </button>
              ))}
            </div>
            {availableShops.length === 0 && (
              <p className="shop-empty">No shops available here. Try a town or city.</p>
            )}
          </div>
          <div className="shop-footer-row">
            <span className="shop-gold-display">💰 {gold} gp</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shop-panel-overlay">
      <div className="shop-panel">
        {/* Header */}
        <div className="shop-header">
          <div className="shop-header-left">
            <span className="shop-icon">{shop.icon}</span>
            <span className="shop-title">{shop.typeName}</span>
          </div>
          <div className="shop-header-right">
            <button className="btn-tiny" onClick={handleCloseShop} title="Back to shop list">
              ← Back
            </button>
            <button className="shop-close" onClick={onClose}>&times;</button>
          </div>
        </div>

        {/* Shopkeeper */}
        <div className="shop-keeper">
          <span className="shop-keeper-name">{shop.shopkeeper.name}</span>
          <span className="shop-keeper-desc">the {shop.shopkeeper.personality}</span>
          {shop.regionalMultiplier !== 1.0 && (
            <span className="shop-regional-note">
              Prices {(shop.regionalMultiplier - 1) * 100 > 0 ? '+' : ''}{Math.round((shop.regionalMultiplier - 1) * 100)}% (remote location)
            </span>
          )}
        </div>

        {/* Gold Display */}
        <div className="shop-gold-bar">
          <span className="shop-gold-label">Your Gold:</span>
          <span className="shop-gold-value">💰 {gold} gp</span>
          <span className="shop-cha-note">CHA: {chaMod >= 0 ? '+' : ''}{chaMod} ({chaMod >= 0 ? '-' : '+'}{Math.abs(chaMod * 10)}% price)</span>
        </div>

        {/* Tabs */}
        <div className="shop-tabs">
          <button
            className={`shop-tab ${activeTab === 'buy' ? 'active' : ''}`}
            onClick={() => { setActiveTab('buy'); setSelectedItem(null); }}
          >
            Buy ({shop.items.length})
          </button>
          <button
            className={`shop-tab ${activeTab === 'sell' ? 'active' : ''}`}
            onClick={() => { setActiveTab('sell'); setSelectedItem(null); }}
          >
            Sell ({inventory.length})
          </button>
        </div>

        {/* Content */}
        <div className="shop-body">
          {activeTab === 'buy' && (
            <div className="shop-item-grid">
              {shop.items.map(item => {
                const basePrice = getBuyPrice(item.key, shop, chaMod);
                const displayPrice = (selectedItem?.key === item.key && selectedItem?.haggleDone)
                  ? selectedItem.hagglePrice
                  : basePrice;
                const affordable = canAfford(gold, displayPrice);
                const isSelected = selectedItem?.key === item.key;

                return (
                  <div key={item.key} className={`shop-item-card ${isSelected ? 'selected' : ''}`}>
                    <div className="shop-item-header">
                      <span className="shop-item-name">{item.name}</span>
                      {item.rarity !== 'common' && (
                        <span className={`rarity rarity-${item.rarity}`}>{item.rarity}</span>
                      )}
                    </div>
                    <div className="shop-item-details">
                      {item.damage && <span className="shop-item-stat">⚔ {item.damage} {item.type}</span>}
                      {item.ac && <span className="shop-item-stat">🛡 AC {item.ac}</span>}
                      {item.healing && <span className="shop-item-stat">❤ {item.healing}</span>}
                      {item.properties.length > 0 && (
                        <span className="shop-item-props">{item.properties.join(', ')}</span>
                      )}
                    </div>
                    <div className="shop-item-footer">
                      <span className={`shop-item-price ${!affordable ? 'cant-afford' : ''}`}>
                        {displayPrice !== basePrice && (
                          <span className="price-original">{formatPrice(basePrice)}</span>
                        )}
                        {formatPrice(displayPrice)}
                      </span>
                      <div className="shop-item-actions">
                        <button
                          className="btn-tiny"
                          onClick={() => setSelectedItem(isSelected ? null : item)}
                        >
                          {isSelected ? 'Deselect' : 'Select'}
                        </button>
                      </div>
                    </div>
                    {isSelected && (
                      <div className="shop-item-extended">
                        <button
                          className="btn-primary btn-buy"
                          disabled={!affordable}
                          onClick={() => handleBuy({
                            ...item,
                            hagglePrice: selectedItem?.hagglePrice,
                            haggleDone: selectedItem?.haggleDone,
                          })}
                        >
                          Buy {formatPrice(displayPrice)}
                        </button>
                        <button
                          className="btn-ghost btn-haggle"
                          onClick={() => handleHaggle(item)}
                          disabled={selectedItem?.haggleDone}
                        >
                          Haggle (DC 15 Persuasion)
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'sell' && (
            <div className="shop-sell-list">
              {inventory.length === 0 && (
                <p className="shop-empty">You have nothing to sell.</p>
              )}
              {inventory.map(item => {
                const unidentified = item.identified === false;
                const itemKey = item.name?.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                const sellPrice = getSellPrice(itemKey) || (item.stats?.damage > 5 ? 5 : item.stats?.armor > 3 ? 10 : 1);
                return (
                  <div key={item.id} className="shop-sell-item">
                    <div className="shop-sell-info">
                      <span className="shop-sell-name">{itemDisplayName(item)}</span>
                      <span className="shop-sell-type">{unidentified ? 'unknown' : (item.type || 'misc')}</span>
                      {!unidentified && item.rarity && item.rarity !== 'common' && (
                        <span className={`rarity rarity-${item.rarity}`}>{item.rarity}</span>
                      )}
                    </div>
                    <div className="shop-sell-actions">
                      <span className="shop-sell-price">{unidentified ? 'Sell: ?' : `Sell: ${formatPrice(sellPrice)}`}</span>
                      <button
                        className="btn-tiny"
                        disabled={unidentified}
                        title={unidentified ? 'Identify it before selling' : ''}
                        onClick={() => handleSell(item)}
                      >
                        Sell
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Transaction Log */}
          {transactionLog.length > 0 && (
            <div className="shop-transaction-log">
              <span className="shop-log-label">Recent</span>
              {transactionLog.map(entry => (
                <div key={entry.id} className="shop-log-entry">{entry.text}</div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
