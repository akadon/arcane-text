import { useRef, useState } from 'react';
import { runItemAppraiserAgent } from '../../ai/agents/index';
import { scanChatForInventory } from '../../ai/agents/sheet-audit.js';
import { isMysteryItemName } from '../../engine/extraction/narrative-parser.js';
import { gearSnapshot, MAX_REVIEW_ITEMS } from '../../engine/rules/gear-review';
import { useGame } from '../state/GameContext.jsx';
import { getCraftableRecipes } from '../../engine/world/systems';
import { identifyItem } from '../../engine/world/item-generator';
import { canUnequipItem } from '../../engine/rules/curses';
import { forgeAffixOnItem, salvageShardYield } from '../../engine/world/salvage-forge';
import { GearReview } from '../views/inventory/GearReview.jsx';
import { InventoryItemCard } from '../views/inventory/InventoryItemCard.jsx';

function createCraftedItem(recipe) {
  return {
    ...recipe.produces,
    id: `craft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    identified: true,
  };
}

export default function Inventory() {
  const { state, dispatch } = useGame();
  const [filter, setFilter] = useState('All');
  const [showCrafting, setShowCrafting] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [appraisals, setAppraisals] = useState({});
  const [appraisingId, setAppraisingId] = useState(null);
  const [syncingPack, setSyncingPack] = useState(false);
  const [addingItem, setAddingItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemType, setNewItemType] = useState('misc');

  const tabs = ['All', 'Weapon', 'Armor', 'Consumable', 'Quest', 'Unknown'];
  const inventory = state.inventory || [];
  const materials = state.craftingMaterials || [];
  const resources = state.resources || {};
  const equipment = state.equipment || {};
  const attunedItems = state.attunedItems || [];
  const equippedItems = Object.entries(equipment).filter(([, item]) => item).map(([slot, item]) => ({ ...item, slot, equipped: true }));
  const allItems = [...inventory, ...equippedItems];
  const attunedCount = attunedItems.length;
  const reviewItems = [...equippedItems, ...inventory];
  const snapshot = gearSnapshot({
    hp: state.character?.hp, maxHp: state.character?.maxHp,
    inCombat: state.combat?.active || state.combatState?.active,
    items: reviewItems.map(item => ({ ...item, attuned: attunedItems.includes(item.id) })),
  });
  const reviewKey = JSON.stringify([snapshot, reviewItems.slice(0, MAX_REVIEW_ITEMS).map(item => item.id)]);
  const itemRefs = useRef(new Map());

  function showItem(item) {
    setFilter('All');
    setExpanded(item.id);
    requestAnimationFrame(() => {
      const card = itemRefs.current.get(item.id);
      card?.scrollIntoView({ block: 'nearest' });
      card?.focus({ preventScroll: true });
    });
  }

  const filtered = filter === 'All'
    ? allItems
    : filter === 'Unknown'
      ? allItems.filter(i => i.identified === false)
      : allItems.filter(i => i.identified !== false && i.type?.toLowerCase() === filter.toLowerCase());

  const getEquippedForSlot = (slot) => equipment[slot];
  const curseFor = (item) => (state.curses || []).find(c => c.itemId === item.id && !c.removed);

  const handleEquip = (item) => {
    if (!item.slot || item.slot === 'none') return;
    const occupant = getEquippedForSlot(item.slot);
    if (item.equipped || occupant?.id === item.id) {
      if (!canUnequipItem(state, item)) {
        dispatch('ADD_SYSTEM', { text: `${item.name} refuses to come off. A curse must be broken first.` });
        return;
      }
      dispatch('UNEQUIP_ITEM', item.slot);
      return;
    }
    if (occupant && occupant.id !== item.id && !canUnequipItem(state, occupant)) {
      dispatch('EQUIP_ITEM', { slot: item.slot, itemId: item.id });
      dispatch('ADD_SYSTEM', { text: `${occupant.name} refuses to release your grip. A binding curse must be broken before swapping it.` });
      return;
    }
    dispatch('EQUIP_ITEM', { slot: item.slot, itemId: item.id });
    if (item.curse && !item.curse.removed) {
      dispatch('ADD_SYSTEM', { text: `A warning: ${item.warning || item.curse.warning || 'something about it feels wrong.'}` });
    }
  };

  const handleAttune = (item) => {
    if (attunedItems.includes(item.id)) {
      if (!canUnequipItem(state, item)) {
        dispatch('ADD_SYSTEM', { text: `${item.name} will not release you. The curse must be broken first.` });
        return;
      }
      dispatch('UNATTUNE_ITEM', { itemId: item.id });
      dispatch('ADD_SYSTEM', { text: `You end your attunement to ${item.name}.` });
      return;
    }
    if (attunedCount >= 3) {
      dispatch('ADD_SYSTEM', { text: 'You are already attuned to three items. Unattune one first.' });
      return;
    }
    dispatch('ATTUNE_ITEM', { itemId: item.id });
    dispatch('ADD_SYSTEM', { text: `You attune to ${item.name}.${item.curse ? ` A warning: ${item.warning || item.curse.warning}` : ''}` });
  };

  const handleIdentify = (item) => {
    dispatch('UPDATE_ITEM', identifyItem(item));
    dispatch('ADD_SYSTEM', { text: `Identify: ${item.name}. ${item.description || item.rarity}${item.curse ? ` Warning: ${item.warning || item.curse.warning}` : ''}` });
  };

  const handleUse = (item) => {
    window.dispatchEvent(new CustomEvent('arcane-use-item', { detail: { itemId: item.id } }));
  };

  const handleDrop = (item) => {
    if (item.equipped && !canUnequipItem(state, item)) {
      dispatch('ADD_SYSTEM', { text: `${item.name} refuses to be removed.` });
      return;
    }
    if (item.equipped) dispatch('UNEQUIP_ITEM', item.slot);
    dispatch('REMOVE_ITEM', item.id);
    dispatch('ADD_SYSTEM', { text: `You drop ${item.name}.` });
    setExpanded(null);
  };

  const handleCraft = (recipe) => {
    if (!recipe) return;
    recipe.requires.forEach(mat => {
      const found = materials.find(m => m.name.toLowerCase().includes(mat.toLowerCase()));
      if (found) dispatch('REMOVE_CRAFTING_MATERIAL', found.name);
    });
    const produced = createCraftedItem(recipe);
    dispatch('ADD_ITEM', produced);
    dispatch('ADD_SYSTEM', { text: `Crafted ${produced.name}!` });
    dispatch('SET_TOAST', `Crafted ${produced.name}`);
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
  };

  const handleAppraise = async (item) => {
    setAppraisingId(item.id);
    const res = await runItemAppraiserAgent(state, item);
    if (res?.data?.appraisal) {
      setAppraisals(prev => ({ ...prev, [item.id]: res.data }));
    }
    setAppraisingId(null);
  };

  const craftableRecipes = getCraftableRecipes(materials);
  const shards = state.shards || { iron: 0, arcane: 0, hex: 0, nanite: 0 };

  const handleSalvage = (item) => {
    if (item.equipped || item.identified === false) return;
    const yieldInfo = salvageShardYield(item);
    dispatch('REMOVE_ITEM', item.id);
    dispatch('ADJUST_SHARDS', { type: yieldInfo.shardType, delta: yieldInfo.count });
    dispatch('ADD_SYSTEM', { text: `Salvaged ${item.name} → +${yieldInfo.count} ${yieldInfo.shardType} shard${yieldInfo.count > 1 ? 's' : ''}.` });
  };

  const handleForgeAffix = (item, affixId) => {
    const res = forgeAffixOnItem(item, affixId, shards, resources.gold || 0);
    if (!res.ok) {
      dispatch('SET_TOAST', res.reason);
      setTimeout(() => dispatch('SET_TOAST', null), 2200);
      return;
    }
    dispatch('ADJUST_SHARDS', { type: res.affix.shardType, delta: -res.affix.shardCost });
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -res.affix.goldFee });
    dispatch('UPDATE_ITEM', res.updatedItem);
    dispatch('ADD_SYSTEM', { text: `Forged ${res.updatedItem.name} (${res.affix.bonus})!` });
  };

  const handleSyncPack = async () => {
    if (syncingPack || state.loading) return;
    setSyncingPack(true);
    try {
      const res = await scanChatForInventory(state);
      dispatch('SET_FLAG', { key: 'inventory_scanned_turn', value: res.latestTurn });
      let changed = 0;
      for (const item of (res.added || [])) {
        const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
        dispatch('ADD_ITEM', {
          id: `sync_${slug}_${Date.now().toString(36)}_${changed}`,
          name: item.name,
          type: item.type || 'misc',
          rarity: item.rarity || 'common',
          description: item.description || 'Acquired during your journey.',
          identified: !isMysteryItemName(item.name),
        });
        changed += 1;
      }
      for (const remName of (res.removed || [])) {
        const target = inventory.find(i => i?.name && i.name.toLowerCase() === remName.toLowerCase());
        if (target?.id) {
          dispatch('REMOVE_ITEM', target.id);
          changed += 1;
        }
      }
      const msg = changed > 0
        ? `🎒 Pack Sync: ${res.summary || `Updated ${changed} item(s).`}`
        : (res.summary || '🎒 Pack matches recent story — no missed items.');
      if (changed > 0) dispatch('ADD_SYSTEM', { text: msg });
      dispatch('SET_TOAST', msg);
      setTimeout(() => dispatch('SET_TOAST', null), 3400);
    } catch {
      dispatch('SET_TOAST', '🎒 Could not scan chat for items right now.');
      setTimeout(() => dispatch('SET_TOAST', null), 2600);
    } finally {
      setSyncingPack(false);
    }
  };

  const handleManualAdd = (e) => {
    e.preventDefault();
    const clean = newItemName.trim();
    if (!clean) return;
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    dispatch('ADD_ITEM', {
      id: `manual_${slug}_${Date.now().toString(36)}`,
      name: clean,
      type: newItemType,
      rarity: 'common',
      description: 'Noted in your pack.',
      identified: true,
    });
    setNewItemName('');
    setAddingItem(false);
  };

  return (
    <div className="inventory-panel">
      <div className="sheet-sync-bar">
        <button
          type="button"
          className="sheet-sync-btn"
          disabled={syncingPack || state.loading}
          onClick={handleSyncPack}
          title="Scan recent chronicle turns with AI for items received, bought, or lost"
        >
          {syncingPack ? 'Scanning…' : '✨ Sync Pack'}
        </button>
        <button
          type="button"
          className="btn-tiny"
          onClick={() => setAddingItem(v => !v)}
        >
          {addingItem ? 'Cancel' : '+ Add Item'}
        </button>
      </div>

      {addingItem && (
        <form className="sheet-inline-form" onSubmit={handleManualAdd}>
          <input
            type="text"
            className="setup-input"
            value={newItemName}
            onChange={e => setNewItemName(e.target.value)}
            placeholder="Item name (e.g. Brass Key)"
            maxLength={60}
          />
          <select className="setup-input" value={newItemType} onChange={e => setNewItemType(e.target.value)}>
            <option value="misc">Misc</option>
            <option value="quest">Quest</option>
            <option value="weapon">Weapon</option>
            <option value="armor">Armor</option>
            <option value="consumable">Consumable</option>
          </select>
          <button type="submit" className="btn-tiny">Add</button>
        </form>
      )}

      <div className="inv-resources">
        <div className="inv-res-item" title="Gold"><span>🪙</span><span>{resources.gold || 0} gp</span></div>
        {(state.credits || 0) > 0 && <div className="inv-res-item" title="Helios Credits"><span>💠</span><span>{state.credits} cr</span></div>}
        <div className="inv-res-item" title="Attuned items"><span>🔮</span><span>{attunedCount}/3</span></div>
      </div>

      <div className="inv-shards-bar" title="Deterministic Forge Shards from salvaging gear">
        <span>⚒ {shards.iron || 0}</span>
        <span>✨ {shards.arcane || 0}</span>
        <span>🦊 {shards.hex || 0}</span>
        <span>⚡ {shards.nanite || 0}</span>
      </div>

      {materials.length > 0 && (
        <div className="inv-materials">
          <button className="inv-craft-toggle" onClick={() => setShowCrafting(!showCrafting)}>
            {showCrafting ? 'Hide' : 'Show'} Crafting ({materials.length} mats, {craftableRecipes.length} recipes)
          </button>
          {showCrafting && (
            <div className="crafting-section">
              <div className="craft-mats">
                <span className="craft-label">Materials:</span>
                {materials.map((m, i) => <span key={i} className="craft-mat-chip">{m.name}</span>)}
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
                      <button type="button" className="btn-tiny" onClick={() => handleCraft(r)}>Craft</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!state.guidedMode && reviewItems.length > 0 && (
        <GearReview key={reviewKey} items={reviewItems} snapshot={snapshot} onShow={showItem} />
      )}

      <div className="inv-tabs">
        {tabs.map(t => (
          <button key={t} className={`inv-tab ${filter === t ? 'active' : ''}`} onClick={() => setFilter(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className="inv-list">
        {filtered.length === 0 && <div className="inv-empty">No items in this category.</div>}
        {filtered.map(item => (
          <InventoryItemCard
            key={item.id}
            item={item}
            equipped={Boolean(item.equipped || (item.slot && getEquippedForSlot(item.slot)?.id === item.id))}
            attuned={attunedItems.includes(item.id)}
            curse={curseFor(item)}
            isExpanded={expanded === item.id}
            shards={shards}
            gold={resources.gold || 0}
            guidedMode={Boolean(state.guidedMode)}
            appraisal={appraisals[item.id]}
            isAppraising={appraisingId === item.id}
            onToggleExpand={() => setExpanded(prev => (prev === item.id ? null : item.id))}
            onBindRef={node => {
              if (node) itemRefs.current.set(item.id, node);
              else itemRefs.current.delete(item.id);
            }}
            onEquip={handleEquip}
            onAttune={handleAttune}
            onIdentify={handleIdentify}
            onUse={handleUse}
            onSalvage={handleSalvage}
            onAppraise={handleAppraise}
            onForgeAffix={handleForgeAffix}
            onDrop={handleDrop}
          />
        ))}
      </div>
    </div>
  );
}
