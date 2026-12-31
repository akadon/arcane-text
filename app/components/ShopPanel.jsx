import { useState, useCallback } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { runShopkeeperAgent } from '../../ai/agents/index';
import {
  buildPurchasedItem,
  generateShop,
  getBuyPrice,
  getChaPricePct,
  getSellPrice,
  hagglePrice,
  formatPrice,
  canAfford,
  SHOP_TYPES,
} from '../../engine/world/economy';
import { getCrossRealmTradeBonus, getZoneMarketMultiplier } from '../../engine/world/salvage-forge';
import { computeMarketSnapshot } from '../../engine/world/economy/market-sim';
import { getReputationProfile } from '../../engine/world/reputation.js';
import { itemDisplayName } from '../../engine/world/item-generator';
import { createSeededRng } from '../../engine/rules/prng';

export default function ShopPanel({ onClose, initialShop = null }) {
  const { state, dispatch } = useGame();
  const [shop, setShop] = useState(initialShop);
  const [activeTab, setActiveTab] = useState('buy');
  const [selectedItem, setSelectedItem] = useState(null);
  const [transactionLog, setTransactionLog] = useState([]);
  const [shopPitch, setShopPitch] = useState('');
  const [shopBusy, setShopBusy] = useState(false);
  const [shopBonusMod, setShopBonusMod] = useState(0);
  const gold = state.resources?.gold || 0;
  const inventory = state.inventory || [];
  const chaMod = Math.floor(((state.character.stats?.cha || 10) - 10) / 2);
  const chaPriceDeltaPct = getChaPricePct(chaMod);
  const rep = getReputationProfile(state, state.currentLocation);
  const market = computeMarketSnapshot(state, state.currentLocation);

  const addLog = useCallback((msg) => {
    setTransactionLog(prev => [...prev.slice(-9), { id: Date.now(), text: msg }]);
  }, []);

  const handleOpenShop = useCallback((type) => {
    const shopRand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 43 + String(type || '').length);
    const newShop = generateShop(state.currentLocation, type, shopRand);
    const zoneMult = getZoneMarketMultiplier(state.zoneStates?.[state.currentLocation]);
    const marketMult = market.scarcityTags.length > 0 ? market.priceMultiplier : 1.0;
    const combinedMult = zoneMult !== 1.0 ? zoneMult : marketMult;
    if (combinedMult !== 1.0) {
      newShop.regionalMultiplier = Math.round((newShop.regionalMultiplier * combinedMult) * 100) / 100;
    }
    setShop(newShop);
    setActiveTab('buy');
    setSelectedItem(null);
    addLog(`You enter ${newShop.typeName}. ${newShop.shopkeeper.name}: "${newShop.shopkeeper.opener}"`);
  }, [state.currentLocation, state.zoneStates, state.rngSeed, state.turn, market.priceMultiplier, market.scarcityTags.length, addLog]);

  const handleBuy = useCallback((item) => {
    const price = item.haggleDone && item.hagglePrice != null
      ? item.hagglePrice
      : getBuyPrice(item.key, shop, chaMod, rep.buyMult);
    if (price === null) return;
    if (!canAfford(gold, price)) {
      addLog(`Not enough gold to buy ${item.name} (need ${formatPrice(price)}).`);
      return;
    }
    const cost = Math.ceil(price);
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -cost });
    const inventoryItem = buildPurchasedItem(item);
    dispatch('ADD_ITEM', inventoryItem);
    addLog(`Bought ${item.name} for ${formatPrice(cost)}.`);
    setSelectedItem(null);
  }, [shop, gold, chaMod, rep.buyMult, dispatch, addLog]);

  const handleSell = useCallback((item) => {
    if (item.identified === false) {
      addLog(`${item.name} is unidentified. Identify it before selling it.`);
      return;
    }
    const itemKey = item.key || item.name?.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const priced = getSellPrice(itemKey, rep.sellMult);
    const fallback = Math.floor((item.value || item.stats?.value || (item.stats?.damage > 5 ? 10 : item.stats?.armor > 3 ? 15 : 5)) * 0.5 * rep.sellMult);
    const basePrice = Math.max(1, Math.floor(priced ?? fallback));
    const realmBonus = getCrossRealmTradeBonus(item, state.currentLocation, state.locationEnvironment);
    const price = Math.max(1, Math.floor(basePrice * realmBonus));
    dispatch('REMOVE_ITEM', item.id);
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: price });
    addLog(`Sold ${item.name} for ${formatPrice(price)}${realmBonus > 1 ? ` (+${Math.round((realmBonus - 1) * 100)}% Dual-Realm demand)` : ''}.`);
  }, [dispatch, addLog, rep.sellMult, state.currentLocation, state.locationEnvironment]);

  const handleHaggle = useCallback((item) => {
    const currentPrice = getBuyPrice(item.key, shop, chaMod, rep.buyMult);
    const persuasionMod = Math.floor(((state.character.stats?.cha || 10) - 10) / 2)
      + ((state.skillProficiencies || []).includes('persuasion') ? (state.proficiencyBonus || 2) : 0)
      + shopBonusMod;
    const haggleRand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 59 + transactionLog.length + String(item.key || '').length);
    const result = hagglePrice(currentPrice, persuasionMod, haggleRand);
    setShopBonusMod(0);
    if (result.success) {
      const floorPrice = item.basePrice ? Math.round(item.basePrice * 0.7 * 100) / 100 : result.finalPrice;
      const clampedPrice = Math.max(floorPrice, result.finalPrice);
      addLog(clampedPrice > result.finalPrice
        ? `${result.message} (Floor ${formatPrice(clampedPrice)})`
        : result.message);
      // Apply the haggle price for this item
      setSelectedItem({ ...item, hagglePrice: clampedPrice, haggleDone: true });
    } else {
      addLog(result.message);
    }
  }, [shop, chaMod, rep.buyMult, state.character.stats?.cha, state.skillProficiencies, state.proficiencyBonus, state.rngSeed, state.turn, transactionLog.length, shopBonusMod, addLog]);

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
      <div className="shop-panel-overlay" onClick={onClose}>
        <div className="shop-panel" role="dialog" aria-modal="true" aria-label={`Shops in ${state.currentLocation}`} onClick={e => e.stopPropagation()}>
          <div className="shop-header">
            <span className="shop-title">Shops in {state.currentLocation}</span>
            <button className="shop-close" onClick={onClose} aria-label="Close shop">&times;</button>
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
    <div className="shop-panel-overlay" onClick={onClose}>
      <div className="shop-panel" role="dialog" aria-modal="true" aria-label={shop.typeName} onClick={e => e.stopPropagation()}>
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
            <button className="shop-close" onClick={onClose} aria-label="Close shop">&times;</button>
          </div>
        </div>

        {/* Shopkeeper */}
        <div className="shop-keeper">
          <span className="shop-keeper-name">{shop.shopkeeper.name}</span>
          <span className="shop-keeper-desc">the {shop.shopkeeper.personality}</span>
          {shop.regionalMultiplier !== 1.0 && (
            <span className="shop-regional-note">
              Prices {(shop.regionalMultiplier - 1) * 100 > 0 ? '+' : ''}{Math.round((shop.regionalMultiplier - 1) * 100)}% ({market.scarcityTags[0] || 'remote location'})
            </span>
          )}
          {market.notes[0] && (
            <span className="shop-regional-note">{market.notes[0]}</span>
          )}
        </div>
        {!state.guidedMode && (
          <form
            className="shop-pitch-row"
            style={{ display: 'flex', gap: 6, padding: '4px 12px' }}
            onSubmit={async (e) => {
              e.preventDefault();
              const msg = shopPitch.trim();
              if (!msg || shopBusy) return;
              setShopBusy(true);
              const res = await runShopkeeperAgent(state, { shop, playerMessage: msg, selectedItem, repLabel: rep.label, repScore: rep.score });
              if (res?.data?.reply) {
                addLog(`${shop.shopkeeper.name}: "${res.data.reply}"`);
                if (res.data.haggleBonusMod) {
                  setShopBonusMod(res.data.haggleBonusMod);
                }
                if (res.data.repDelta) {
                  dispatch('SET_REPUTATION', { faction: state.currentLocation || 'Aurelia Crossing', delta: res.data.repDelta });
                  addLog(res.data.repDelta < 0
                    ? `⚠ ${shop.shopkeeper.name} remembers your tone (Reputation ${res.data.repDelta}).`
                    : `✦ ${shop.shopkeeper.name} appreciates your courtesy (Reputation +${res.data.repDelta}).`);
                }
              }
              setShopPitch('');
              setShopBusy(false);
            }}
          >
            <input
              type="text"
              className="setup-input"
              style={{ flex: 1, padding: '4px 8px', fontSize: 12 }}
              value={shopPitch}
              onChange={e => setShopPitch(e.target.value)}
              placeholder={`Talk or pitch a deal to ${shop.shopkeeper.name}…`}
              disabled={shopBusy}
              maxLength={180}
            />
            <button type="submit" className="btn-tiny" disabled={shopBusy || !shopPitch.trim()}>
              {shopBusy ? '…' : 'Pitch'}
            </button>
          </form>
        )}

        {/* Gold Display */}
        <div className="shop-gold-bar">
          <span className="shop-gold-label">Your Gold:</span>
          <span className="shop-gold-value">💰 {gold} gp</span>
          <span className="shop-cha-note">CHA: {chaMod >= 0 ? '+' : ''}{chaMod} ({chaPriceDeltaPct > 0 ? `+${chaPriceDeltaPct}%` : chaPriceDeltaPct < 0 ? `${chaPriceDeltaPct}%` : '0%'})</span>
          <span className="shop-cha-note" title={`Local standing in ${rep.location} (${rep.score >= 0 ? '+' : ''}${rep.score}/10)`}>
            {rep.icon} {rep.label} ({rep.priceDeltaPct > 0 ? `+${rep.priceDeltaPct}%` : `${rep.priceDeltaPct}%`})
          </span>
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
                const basePrice = getBuyPrice(item.key, shop, chaMod, rep.buyMult);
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
                const itemKey = item.key || item.name?.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                const priced = getSellPrice(itemKey, rep.sellMult);
                const fallback = Math.floor((item.value || item.stats?.value || (item.stats?.damage > 5 ? 10 : item.stats?.armor > 3 ? 15 : 5)) * 0.5 * rep.sellMult);
                const baseSell = Math.max(1, Math.floor(priced ?? fallback));
                const realmBonus = getCrossRealmTradeBonus(item, state.currentLocation, state.locationEnvironment);
                const sellPrice = Math.max(1, Math.floor(baseSell * realmBonus));
                return (
                  <div key={item.id} className="shop-sell-item">
                    <div className="shop-sell-info">
                      <span className="shop-sell-name">{itemDisplayName(item)}</span>
                      <span className="shop-sell-type">{unidentified ? 'unknown' : (item.type || 'misc')}</span>
                      {!unidentified && item.rarity && item.rarity !== 'common' && (
                        <span className={`rarity rarity-${item.rarity}`}>{item.rarity}</span>
                      )}
                      {!unidentified && realmBonus > 1 && (
                        <span className="rarity rarity-rare" title="Dual-Realm exotic demand bonus">+{Math.round((realmBonus - 1) * 100)}% Realm</span>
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
