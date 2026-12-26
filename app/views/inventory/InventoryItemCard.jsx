import { itemAppearanceSummary } from '../../../engine/world/item-generator';
import { getEligibleForgeAffixes } from '../../../engine/world/salvage-forge';

function itemIcon(item) {
  if (item.identified === false) return '❔';
  if (item.category === 'shield' || item.slot === 'offhand') return '🛡';
  if (item.category === 'ring') return '💍';
  if (item.category === 'amulet') return '📿';
  if (item.type === 'weapon') return '⚔';
  if (item.type === 'armor') return '🛡';
  if (item.type === 'consumable') return '🧪';
  if (item.type === 'quest') return '📜';
  return '✦';
}

export function InventoryItemCard({
  item, equipped, attuned, curse, isExpanded, shards, gold, guidedMode,
  appraisal, isAppraising, onToggleExpand, onBindRef,
  onEquip, onAttune, onIdentify, onUse, onSalvage, onAppraise, onForgeAffix, onDrop,
}) {
  const canUse = item.type === 'consumable' || item.charges || (item.spells && item.spells.length > 0) || item.effects?.some(e => e.kind === 'healing');
  const unidentified = item.identified === false;
  const eligibleAffixes = !unidentified ? getEligibleForgeAffixes(item, shards, gold) : [];

  return (
    <div
      data-item-id={item.id}
      tabIndex={-1}
      ref={onBindRef}
      className={`inv-item ${equipped ? 'equipped' : ''} ${attuned && !unidentified ? 'attuned' : ''} ${curse && !unidentified ? 'cursed' : ''} ${isExpanded ? 'expanded' : ''}`}
      onClick={onToggleExpand}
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
          <button className="btn-tiny" onClick={() => onEquip(item)}>
            {equipped ? 'Unequip' : 'Equip'}
          </button>
        )}
        {item.requiresAttunement && !unidentified && (
          <button className="btn-tiny" onClick={() => onAttune(item)}>
            {attuned ? 'Unattune' : 'Attune'}
          </button>
        )}
        {unidentified && (
          <button className="btn-tiny" onClick={() => onIdentify(item)}>Identify</button>
        )}
        {unidentified && <span className="inv-unknown-note">Properties unknown</span>}
        {canUse && <button className="btn-tiny" onClick={() => onUse(item)}>Use</button>}
        {!unidentified && !equipped && item.type !== 'quest' && (
          <button className="btn-tiny" onClick={() => onSalvage(item)} title="Dismantle into Forge Shards">Salvage</button>
        )}
        {!guidedMode && (
          <button
            type="button"
            className="btn-tiny"
            disabled={isAppraising}
            onClick={() => onAppraise(item)}
          >
            {isAppraising ? 'Appraising…' : 'Appraise'}
          </button>
        )}
        {eligibleAffixes.length > 0 && (
          <button
            className="btn-tiny inv-forge-btn"
            onClick={onToggleExpand}
            title={`Inspect ${eligibleAffixes.length} deterministic forge affix${eligibleAffixes.length > 1 ? 'es' : ''} for this item`}
          >
            {isExpanded ? 'Hide Forge' : `Forge (${eligibleAffixes.length})`}
          </button>
        )}
        <button className="btn-tiny danger" onClick={() => onDrop(item)}>Drop</button>
      </div>
      {appraisal?.appraisal && (
        <div className="inv-item-desc" style={{ marginTop: 4, opacity: 0.9 }}>
          <strong>Appraisal:</strong> {appraisal.appraisal}
          {appraisal.practicalTip ? ` (${appraisal.practicalTip})` : ''}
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
                    onClick={() => onForgeAffix(item, affix.id)}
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
}
