import { useState } from 'react';
import { useGame } from '../context/GameContext';

const SLOTS = ['mainhand', 'offhand', 'head', 'chest', 'ring'];

export default function Inventory() {
  const { state, dispatch } = useGame();
  const [filter, setFilter] = useState('All');
  const [compareItem, setCompareItem] = useState(null);

  const tabs = ['All', 'Weapon', 'Armor', 'Consumable', 'Quest'];
  const inventory = state.inventory || [];

  const filtered = filter === 'All'
    ? inventory
    : inventory.filter(i => i.type?.toLowerCase() === filter.toLowerCase());

  const getEquippedForSlot = (slot) => state.equipment?.[slot];

  const handleEquip = (item) => {
    if (!item.slot || item.slot === 'none') return;
    if (getEquippedForSlot(item.slot)?.id === item.id) {
      dispatch('UNEQUIP_ITEM', item.slot);
    } else {
      dispatch('EQUIP_ITEM', { slot: item.slot, itemId: item.id });
    }
  };

  const handleUse = (item) => {
    if (item.type === 'consumable' || item.type === 'Consumable') {
      if (item.stats?.healing) {
        const newHp = Math.min(state.character.maxHp, state.character.hp + item.stats.healing);
        dispatch('UPDATE_CHARACTER', { hp: newHp });
      }
      dispatch('REMOVE_ITEM', item.id);
      dispatch('ADD_SYSTEM', { text: `Used ${item.name}.` });
    }
  };

  return (
    <div className="inventory-panel">
      <div className="inv-tabs">
        {tabs.map(t => (
          <button
            key={t}
            className={`inv-tab ${filter === t ? 'active' : ''}`}
            onClick={() => setFilter(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="inv-list">
        {filtered.length === 0 && (
          <div className="inv-empty">No items in this category.</div>
        )}
        {filtered.map(item => {
          const equipped = item.slot && getEquippedForSlot(item.slot)?.id === item.id;
          return (
            <div
              key={item.id}
              className={`inv-item ${equipped ? 'equipped' : ''}`}
              onMouseEnter={() => setCompareItem(item)}
              onMouseLeave={() => setCompareItem(null)}
            >
              <div className="inv-item-header">
                <span className="inv-item-name">{item.name}</span>
                {item.rarity && <span className={`rarity rarity-${item.rarity}`}>{item.rarity}</span>}
              </div>
              <div className="inv-item-desc">{item.description}</div>
              {item.stats && (
                <div className="inv-item-stats">
                  {item.stats.damage > 0 && <span>⚔ {item.stats.damage}</span>}
                  {item.stats.armor > 0 && <span>🛡 {item.stats.armor}</span>}
                  {item.stats.healing > 0 && <span>❤ {item.stats.healing}</span>}
                </div>
              )}
              <div className="inv-item-actions">
                {item.slot && item.slot !== 'none' && (
                  <button className="btn-tiny" onClick={() => handleEquip(item)}>
                    {equipped ? 'Unequip' : 'Equip'}
                  </button>
                )}
                {(item.type === 'consumable' || item.type === 'Consumable') && (
                  <button className="btn-tiny" onClick={() => handleUse(item)}>Use</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {compareItem && (
        <div className="compare-tooltip">
          <strong>{compareItem.name}</strong>
          <p>{compareItem.description}</p>
          {compareItem.slot && getEquippedForSlot(compareItem.slot) && (
            <div className="compare-vs">
              <span>vs equipped: {getEquippedForSlot(compareItem.slot).name}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
