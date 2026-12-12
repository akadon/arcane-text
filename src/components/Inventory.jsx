import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { getCraftableRecipes } from '../services/systems';

export default function Inventory() {
  const { state, dispatch } = useGame();
  const [filter, setFilter] = useState('All');
  const [showCrafting, setShowCrafting] = useState(false);

  const tabs = ['All', 'Weapon', 'Armor', 'Consumable', 'Quest'];
  const inventory = state.inventory || [];
  const materials = state.craftingMaterials || [];
  const resources = state.resources || {};
  const equipment = state.equipment || {};
  const equippedItems = Object.entries(equipment).map(([slot, item]) => ({ ...item, slot, equipped: true }));
  const allItems = [...inventory, ...equippedItems];

  const filtered = filter === 'All'
    ? allItems
    : allItems.filter(i => i.type?.toLowerCase() === filter.toLowerCase());

  const getEquippedForSlot = (slot) => equipment[slot];

  const handleEquip = (item) => {
    if (!item.slot || item.slot === 'none') return;
    if (item.equipped || getEquippedForSlot(item.slot)?.id === item.id) {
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

  const craftableRecipes = getCraftableRecipes(materials);

  return (
    <div className="inventory-panel">
      {/* Resources bar */}
      <div className="inv-resources">
        <div className="inv-res-item" title="Rations"><span>🍖</span><span>{resources.rations || 0}</span></div>
        <div className="inv-res-item" title="Torches"><span>🔥</span><span>{resources.torches || 0}</span></div>
        <div className="inv-res-item" title="Ammo"><span>🏹</span><span>{resources.ammo || 0}</span></div>
        <div className="inv-res-item" title="Gold"><span>💰</span><span>{resources.gold || 0}</span></div>
        <div className="inv-res-item" title="Components"><span>🧪</span><span>{resources.components || 0}</span></div>
      </div>

      {/* Crafting materials */}
      {materials.length > 0 && (
        <div className="inv-materials">
          <button
            className="inv-craft-toggle"
            onClick={() => setShowCrafting(!showCrafting)}
          >
            {showCrafting ? 'Hide' : 'Show'} Crafting ({materials.length} mats, {craftableRecipes.length} recipes)
          </button>
          {showCrafting && (
            <div className="crafting-section">
              <div className="craft-mats">
                <span className="craft-label">Materials:</span>
                {materials.map((m, i) => (
                  <span key={i} className="craft-mat-chip">{m.name}</span>
                ))}
              </div>
              {craftableRecipes.length > 0 && (
                <div className="craft-recipes">
                  <span className="craft-label">Craftable:</span>
                  {craftableRecipes.map((r, i) => (
                    <div key={i} className="craft-recipe-item">
                      <span className="craft-recipe-name">{r.name}</span>
                      <span className="craft-recipe-mats">Needs: {r.requires.join(', ')}</span>
                      <span className="craft-recipe-result">
                        → {r.produces.name} {r.produces.stats?.damage ? `⚔${r.produces.stats.damage}` : ''}{r.produces.stats?.armor ? `🛡${r.produces.stats.armor}` : ''}{r.produces.stats?.healing ? `❤${r.produces.stats.healing}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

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
          const equipped = item.equipped || (item.slot && getEquippedForSlot(item.slot)?.id === item.id);
          return (
            <div
              key={item.id}
              className={`inv-item ${equipped ? 'equipped' : ''}`}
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
    </div>
  );
}
