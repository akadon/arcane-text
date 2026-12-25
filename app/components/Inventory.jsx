import { reviewInventory } from '../../ai/routing/ai-config';
import { runItemAppraiserAgent } from '../../ai/agents/index';
import { gearSnapshot, MAX_REVIEW_ITEMS } from '../../engine/rules/gear-review';
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { getCraftableRecipes } from '../../engine/world/systems';
import { identifyItem, itemAppearanceSummary } from '../../engine/world/item-generator';
import { canUnequipItem } from '../../engine/rules/curses';
import { forgeAffixOnItem, getEligibleForgeAffixes, salvageShardYield } from '../../engine/world/salvage-forge';

function createCraftedItem(recipe) {
  return {
    ...recipe.produces,
    id: `craft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    identified: true,
  };
}

function GearReview({ snapshot, items, onShow }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function review() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      const advice = await reviewInventory(snapshot, controller.signal);
      if (!controller.signal.aborted) setResult(advice);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.name === 'TimeoutError' ? 'Gear review timed out.' : err.message);
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  const pick = result && items[result.index];
  return (
    <section className="gear-review" aria-label="Gear review">
      <div className="provider-line">
        <span>{busy ? 'Comparing gear…' : pick ? 'Suggested item' : 'What should I use?'}</span>
        {busy ? <button type="button" className="btn-tiny" onClick={() => {
          pending.current?.abort();
          pending.current = null;
          setBusy(false);
        }}>Cancel</button> : pick
          ? <button type="button" className="btn-tiny" onClick={() => onShow(pick)}>Show item</button>
          : <button type="button" className="btn-tiny" onClick={review}>Review gear</button>}
      </div>
      <div role="status">
        {error ? <p>{error}</p> : pick ? <>
          <strong>{pick.identified === false ? 'Unidentified item' : pick.name}</strong>
          <p>{result.advice}</p>
        </> : <p>Compare {Math.min(items.length, MAX_REVIEW_ITEMS)}{items.length > MAX_REVIEW_ITEMS ? ` of ${items.length}` : ''} items using visible stats and HP. No turn spent.</p>}
      </div>
    </section>
  );
}

export default function Inventory() {
  const { state, dispatch } = useGame();
  const [filter, setFilter] = useState('All');
  const [showCrafting, setShowCrafting] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [appraisals, setAppraisals] = useState({});
  const [appraisingId, setAppraisingId] = useState(null);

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

  const itemIcon = (item) => {
    if (item.identified === false) return '❔';
    if (item.category === 'shield' || item.slot === 'offhand') return '🛡';
    if (item.category === 'ring') return '💍';
    if (item.category === 'amulet') return '📿';
    if (item.type === 'weapon') return '⚔';
    if (item.type === 'armor') return '🛡';
    if (item.type === 'consumable') return '🧪';
    if (item.type === 'quest') return '📜';
    return '✦';
  };

  const getEquippedForSlot = (slot) => equipment[slot];

  const curseFor = (item) => (state.curses || []).find(c => c.itemId === item.id && !c.removed);

  const handleEquip = (item) => {
    if (!item.slot || item.slot === 'none') return;
    if (item.equipped || getEquippedForSlot(item.slot)?.id === item.id) {
      if (!canUnequipItem(state, item)) {
        dispatch('ADD_SYSTEM', { text: `${item.name} refuses to come off. A curse must be broken first.` });
        return;
      }
      dispatch('UNEQUIP_ITEM', item.slot);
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

  return (
    <div className="inventory-panel">
      <div className="inv-resources">
        <div className="inv-res-item" title="Rations"><span>🍖</span><span>{resources.rations || 0}</span></div>
        <div className="inv-res-item" title="Torches"><span>🔥</span><span>{resources.torches || 0}</span></div>
        <div className="inv-res-item" title="Ammo"><span>🏹</span><span>{resources.ammo || 0}</span></div>
        <div className="inv-res-item" title="Gold"><span>💰</span><span>{resources.gold || 0}</span></div>
        <div className="inv-res-item" title="Helios Credits"><span>⚡</span><span>{state.credits || 0} cr</span></div>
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
          const attuned = attunedItems.includes(item.id);
          const curse = curseFor(item);
          const isExpanded = expanded === item.id;
          const canUse = item.type === 'consumable' || item.charges || (item.spells && item.spells.length > 0) || item.effects?.some(e => e.kind === 'healing');
          const unidentified = item.identified === false;
          const eligibleAffixes = !unidentified
            ? getEligibleForgeAffixes(item, shards, resources.gold || 0)
            : [];
          return (
            <div
              key={item.id}
              data-item-id={item.id}
              tabIndex={-1}
              ref={node => {
                if (node) itemRefs.current.set(item.id, node);
                else itemRefs.current.delete(item.id);
              }}
              className={`inv-item ${equipped ? 'equipped' : ''} ${attuned && !unidentified ? 'attuned' : ''} ${curse && !unidentified ? 'cursed' : ''} ${isExpanded ? 'expanded' : ''}`}
              onClick={() => setExpanded(isExpanded ? null : item.id)}
            >
              <div className="inv-item-header">
                <span className="inv-item-name">
                  <span className="inv-item-icon">{itemIcon(item)}</span>
                  {unidentified ? 'Unidentified item' : `${item.icon ? `${item.icon} ` : ''}${item.name}`}
                </span>
                {!unidentified && item.rarity && <span className={`rarity rarity-${item.rarity.replace(/\s+/g, '-')}`}>{item.rarity}</span>}
                {!unidentified && attuned && <span className="attuned-badge">Attuned</span>}
                {!unidentified && curse && <span className="curse-badge" title={curse.revealed ? curse.description : (curse.warning || 'A hidden curse')}>Cursed</span>}
              </div>
              {unidentified ? (
                <div className="inv-item-desc">Its properties are unknown. Use Identify or study it during a rest.</div>
              ) : (
                <>
                  <div className="inv-item-desc">{item.description}</div>
                  {item.stats && (
                    <div className="inv-item-stats">
                      {item.damageDie && (
                        <span>
                          ⚔ {item.damageDie} {item.damageType}
                          {item.forgedAffixes && item.stats.damage > 0 ? ` (⚔${item.stats.damage})` : ''}
                        </span>
                      )}
                      {item.stats.damage > 0 && !item.damageDie && <span>⚔ {item.stats.damage}</span>}
                      {item.stats.armor > 0 && <span>🛡 {item.stats.armor}</span>}
                      {item.stats.healing > 0 && <span>❤ {item.stats.healing}</span>}
                      {item.charges && <span>✨ {item.charges.used || 0}/{item.charges.max}</span>}
                      {item.requiresAttunement && <span title="Requires attunement">🔮 attunement</span>}
                    </div>
                  )}
                </>
              )}

              <div className="inv-item-actions" onClick={e => e.stopPropagation()}>
                {!unidentified && item.slot && item.slot !== 'none' && (
                  <button className="btn-tiny" onClick={() => handleEquip(item)}>
                    {equipped ? 'Unequip' : 'Equip'}
                  </button>
                )}
                {item.requiresAttunement && !unidentified && (
                  <button className="btn-tiny" onClick={() => handleAttune(item)}>
                    {attuned ? 'Unattune' : 'Attune'}
                  </button>
                )}
                {unidentified && (
                  <button className="btn-tiny" onClick={() => handleIdentify(item)}>Identify</button>
                )}
                {unidentified && <span className="inv-unknown-note">Properties unknown</span>}
                {canUse && <button className="btn-tiny" onClick={() => handleUse(item)}>Use</button>}
                {!unidentified && !equipped && item.type !== 'quest' && (
                  <button className="btn-tiny" onClick={() => handleSalvage(item)} title="Dismantle into Forge Shards">Salvage</button>
                )}
                {!state.guidedMode && (
                  <button
                    type="button"
                    className="btn-tiny"
                    disabled={appraisingId === item.id}
                    onClick={async () => {
                      setAppraisingId(item.id);
                      const res = await runItemAppraiserAgent(state, item);
                      if (res?.data?.appraisal) {
                        setAppraisals(prev => ({ ...prev, [item.id]: res.data }));
                      }
                      setAppraisingId(null);
                    }}
                  >
                    {appraisingId === item.id ? 'Appraising…' : 'Appraise'}
                  </button>
                )}
                {eligibleAffixes.length > 0 && (
                  <button
                    className="btn-tiny inv-forge-btn"
                    onClick={() => setExpanded(isExpanded ? null : item.id)}
                    title={`Inspect ${eligibleAffixes.length} deterministic forge affix${eligibleAffixes.length > 1 ? 'es' : ''} for this item`}
                  >
                    {isExpanded ? 'Hide Forge' : `Forge (${eligibleAffixes.length})`}
                  </button>
                )}
                <button className="btn-tiny danger" onClick={() => handleDrop(item)}>Drop</button>
              </div>
              {appraisals[item.id]?.appraisal && (
                <div className="inv-item-desc" style={{ marginTop: 4, opacity: 0.9 }}>
                  <strong>Appraisal:</strong> {appraisals[item.id].appraisal}
                  {appraisals[item.id].practicalTip ? ` (${appraisals[item.id].practicalTip})` : ''}
                </div>
              )}

              {isExpanded && (
                <div className="inv-item-details">
                  {unidentified && (
                    <div className="inv-appearance">
                      <span className="inv-detail-label">Appearance</span>
                      <span>{itemAppearanceSummary(item) || 'A nondescript container. Its contents and purpose are unknown.'}</span>
                    </div>
                  )}
                  {!unidentified && eligibleAffixes.length > 0 && (
                    <div className="inv-effects">
                      <span className="inv-detail-label">Deterministic Forge Affixes</span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                        {eligibleAffixes.map((affix) => (
                          <button
                            key={affix.id}
                            type="button"
                            className="btn-tiny"
                            onClick={() => handleForgeAffix(item, affix.id)}
                            title={`${affix.kind}: ${affix.bonus}`}
                          >
                            {affix.name} ({affix.bonus} · {affix.shardCost} {affix.shardType}{affix.goldFee ? ` + ${affix.goldFee} gp` : ''})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {!unidentified && (item.effects || []).length > 0 && (
                    <div className="inv-effects">
                      <span className="inv-detail-label">Effects</span>
                      {item.effects.map((effect, i) => (
                        <span key={`${effect.id || i}`} className="inv-effect-line">{effect.description}</span>
                      ))}
                    </div>
                  )}
                  {!unidentified && item.spells?.length > 0 && (
                    <div className="inv-effects">
                      <span className="inv-detail-label">Magic</span>
                      {item.spells.map((s, i) => (
                        <span key={i} className="inv-effect-line">{s.name}{item.charges ? ` (${item.charges.max - (item.charges.used || 0)} charges)` : ''}</span>
                      ))}
                    </div>
                  )}
                  {!unidentified && curse && (
                    <div className="inv-curse">
                      <span className="inv-detail-label">Curse</span>
                      <span>{curse.revealed ? curse.description : `Warning: ${curse.warning || 'something is wrong with this item'}`}</span>
                    </div>
                  )}
                  {!unidentified && item.requiresAttunement && !attuned && (
                    <div className="inv-attune-note">Attune to unlock this item's magic. Attuned items count toward the 3-item limit.</div>
                  )}
                  {!unidentified && (
                    <div className="inv-meta-row">
                      {item.value ? <span>Value: {item.value} gp</span> : null}
                      {item.history ? <span>{item.history}</span> : null}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
