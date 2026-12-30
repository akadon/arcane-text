export function LocalTacticalBoard({ state, location, currentNodeMeta }) {
  const activeEnemies = (state.combat?.enemies || []).filter(e => !e.defeated && e.hp > 0);
  const heroHpPct = Math.max(0, Math.min(100, ((state.character?.hp || 0) / Math.max(1, state.character?.maxHp || 1)) * 100));

  const sendTacticalCmd = (cmd) => {
    if (state.loading) return;
    window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: cmd } }));
  };

  return (
    <div className="local-tactical-view" role="region" aria-label="Local tactical board">
      <div className="local-board-head">
        <div>
          <strong style={{ color: 'var(--gold-bright)' }}>{location}</strong>
          <p className="map-pin-summary" style={{ marginTop: 3 }}>
            {currentNodeMeta?.summary || 'Survey immediate tactical lanes, landmarks, and active surfaces.'}
          </p>
        </div>
        {currentNodeMeta?.speciesAttitude && (
          <div className="map-pin-meta" style={{ marginTop: 4 }}>
            <span>⚑ Local stance: {currentNodeMeta.speciesAttitude}</span>
          </div>
        )}
      </div>

      <div className="local-zone-lanes">
        {[
          { key: 'near', title: 'Engaged · Near' },
          { key: 'mid', title: 'Skirmish · Mid' },
          { key: 'far', title: 'Far · Distant' },
        ].map(({ key: lane, title: laneTitle }) => {
          const chem = state.zoneChemistry?.[lane] || null;
          const zoneEnemies = lane === 'mid'
            ? activeEnemies.filter(e => !e.zone || e.zone === 'near' || e.zone === 'mid')
            : lane === 'far'
              ? activeEnemies.filter(e => e.zone === 'far' || e.zone === 'distant')
              : activeEnemies.filter(e => e.zone === 'engaged');

          return (
            <div key={lane} className={`local-zone-card ${lane === 'near' ? 'active' : ''}`}>
              <span className="local-zone-title">{laneTitle}</span>
              {lane === 'near' && (
                <>
                  <div className="local-token-chip hero">
                    <span>★ {state.character?.name || 'You'} ({state.character?.hp}/{state.character?.maxHp})</span>
                    <div className="local-mini-bar"><i style={{ width: `${heroHpPct}%` }} /></div>
                  </div>
                  {(state.companions || []).slice(0, 2).map(comp => (
                    <span key={comp.name} className="local-token-chip">🐾 {comp.name}</span>
                  ))}
                </>
              )}
              {zoneEnemies.map(foe => {
                const foePct = Math.max(0, Math.min(100, ((foe.hp || 0) / Math.max(1, foe.maxHp || 1)) * 100));
                return (
                  <div key={foe.id || foe.name} className="local-token-chip enemy" title={foe.intent || foe.nextAction || ''}>
                    <span>⚔ {foe.name} ({foe.hp}/{foe.maxHp}){foe.morale && foe.morale !== 'steady' ? ` · ${foe.morale}` : ''}</span>
                    <div className="local-mini-bar foe"><i style={{ width: `${foePct}%` }} /></div>
                    {(foe.intent || foe.nextAction) && (
                      <small className="local-intent-note">Next: {foe.intent || foe.nextAction}</small>
                    )}
                  </div>
                );
              })}
              {lane === 'far' && (currentNodeMeta?.landmarks || []).slice(0, 3).map(lm => (
                <button
                  key={lm}
                  type="button"
                  className="local-token-chip clickable"
                  disabled={state.loading}
                  onClick={() => sendTacticalCmd(`inspect ${lm}`)}
                  title={`Inspect ${lm}`}
                >
                  🏛 {lm}
                </button>
              ))}
              {chem?.surface && <span className="local-token-chip chem">⚗ {chem.surface} ({chem.surfaceTurns}r)</span>}
              {chem?.cloud && <span className="local-token-chip chem">☁ {chem.cloud} ({chem.cloudTurns}r)</span>}
            </div>
          );
        })}
      </div>

      <div className="local-quick-actions">
        <button type="button" className="map-filter-pill" disabled={state.loading} onClick={() => sendTacticalCmd('survey my surroundings carefully')}>
          👁 Survey Area
        </button>
        {state.combat?.active ? (
          <>
            <button type="button" className="map-filter-pill" disabled={state.loading} onClick={() => sendTacticalCmd('take tactical cover and assess enemy openings')}>
              🛡 Take Cover
            </button>
            <button type="button" className="map-filter-pill" disabled={state.loading} onClick={() => sendTacticalCmd('flank around to a better vantage point')}>
              ⚡ Flank
            </button>
          </>
        ) : (
          <button type="button" className="map-filter-pill" disabled={state.loading} onClick={() => sendTacticalCmd('look for notable people or paths nearby')}>
            🧭 Scout Paths
          </button>
        )}
      </div>
    </div>
  );
}
