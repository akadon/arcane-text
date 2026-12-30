import { useState } from 'react';
import { ZONE_ORDER, createBattlefieldZones } from '../../engine/rules/combat/zones.js';

export default function CombatStrip({ combat, location, zoneChemistry, intensityPhase, reactor, onCleanFlee, onStartChase, onOvercharge, onStabilize, disabled }) {
  const [collapsed, setCollapsed] = useState(false);
  if (!combat?.active) return null;

  const zones = combat.zones || createBattlefieldZones(location, zoneChemistry);
  const enemies = (combat.enemies || []).filter(e => !e.defeated && e.hp > 0);

  return (
    <div className="combat-zone-strip" role="region" aria-label="Battlefield zones">
      <div className="combat-zone-strip-head">
        <button
          type="button"
          className="btn-tiny"
          onClick={() => setCollapsed(c => !c)}
          aria-expanded={!collapsed}
        >
          {collapsed ? '▸ 4-Zone Field' : '▾ 4-Zone Field'}
        </button>
        {intensityPhase && <span style={{ fontSize: '0.72rem', opacity: 0.78 }}>Pacing: {intensityPhase.replace('_', ' ')}</span>}
        {reactor && (
          <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>
            ⚡ Heat {reactor.heat}/{reactor.heatCap}
            {onOvercharge && <button type="button" className="btn-tiny" disabled={disabled} onClick={onOvercharge} style={{ marginLeft: '0.3rem' }}>Overcharge</button>}
            {onStabilize && <button type="button" className="btn-tiny" disabled={disabled} onClick={onStabilize} style={{ marginLeft: '0.2rem' }}>Stabilize</button>}
          </span>
        )}
        {onStartChase && (
          <button type="button" className="btn-tiny" disabled={disabled} onClick={onStartChase} title="Break into a tactical Chase Scene">
            🏃 Chase
          </button>
        )}
        <button
          type="button"
          className="btn-tiny danger"
          disabled={disabled}
          onClick={() => onCleanFlee?.()}
          title="Guaranteed escape at the cost of a deterministic Campaign Loss"
        >
          🏃 Clean Flee
        </button>
      </div>
      {!collapsed && (
        <div className="combat-zone-grid">
          {ZONE_ORDER.map(id => {
            const z = zones[id] || { id, label: id };
            const foesHere = enemies.filter(e => (e.zone || 'engaged') === id);
            return (
              <div key={id} className={`combat-zone-cell ${z.surface ? 'has-surface' : ''}`}>
                <div className="combat-zone-name">{z.label}</div>
                <div className="combat-zone-meta">
                  {z.surface ? `⚗ ${z.surface}` : (z.landmark || id)}
                </div>
                {foesHere.length > 0 && (
                  <div className="combat-zone-foes">
                    {foesHere.map(f => (
                      <span key={f.id || f.name} className="combat-zone-tag">
                        {f.name}{f.prone ? ' · Prone' : ''}{f.sapped ? ' · Sapped' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
