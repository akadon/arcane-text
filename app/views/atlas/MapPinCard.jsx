import { ENV_ICONS } from '../../presenters/atlas/geometry.js';
import { quoteTravelRoutes } from '../../../engine/world/route-quote.js';

export function MapPinCard({
  state, graph, location, selectedNode, connectedSet, bearing,
  nodeMeta, questsAtSelected, clocksAtSelected, npcsAtSelected,
  connectedFromSelected, setSelectedName, travelToNode,
}) {
  if (!selectedNode) return null;
  const isHere = selectedNode.name === location;
  const hops = nodeMeta?.hops;
  const hopText = isHere
    ? 'Current position'
    : connectedSet.has(selectedNode.name)
      ? `${bearing(selectedNode)} of ${location.split(' (')[0]} · Direct route (1 hop)`
      : hops
        ? `${bearing(selectedNode)} of ${location.split(' (')[0]} · ${hops} hops away`
        : `${bearing(selectedNode)} of ${location.split(' (')[0]} · Uncharted trail`;

  const whiteChecksHere = Object.values(state.whiteChecks || {})
    .filter(w => w.location === selectedNode.name && !w.cleared);

  return (
    <div className="map-pin-card" role="dialog" aria-label={`Location details for ${selectedNode.name}`}>
      <div className="map-pin-card-head">
        <strong>
          {ENV_ICONS[selectedNode.environment] || '📍'} {selectedNode.name}
          {isHere && <span className="map-pin-badge here">Here</span>}
          {selectedNode.status === 'rumored' && <span className="map-pin-badge">Rumored</span>}
        </strong>
        <button type="button" className="map-pin-close" onClick={() => setSelectedName(null)} aria-label="Close location details">&times;</button>
      </div>

      <p className="map-pin-bearing">{hopText}</p>

      <div className="map-pin-meta">
        {selectedNode.subtitle && <span>{selectedNode.subtitle}</span>}
        {selectedNode.faction && <span>⚑ {selectedNode.faction}</span>}
        <span>
          {'☠'.repeat(nodeMeta?.dangerNum || 1)} {nodeMeta?.dangerLabel || 'Guarded'}
        </span>
        {state.zoneStates?.[selectedNode.name] && (
          <span className="map-zone-badge">{String(state.zoneStates[selectedNode.name]).replace(/_/g, ' ')}</span>
        )}
      </div>

      {selectedNode.summary && <p className="map-pin-summary">{selectedNode.summary}</p>}

      {questsAtSelected.length > 0 && (
        <div className="map-pin-quests">
          {questsAtSelected.map((q, idx) => (
            <span key={q.id || idx}>📜 {q.title || q.name}</span>
          ))}
        </div>
      )}

      {clocksAtSelected.length > 0 && (
        <div className="map-pin-clocks">
          {clocksAtSelected.map(c => (
            <span key={c.id}>⏳ {c.name} ({c.progress}/{c.max})</span>
          ))}
        </div>
      )}

      {whiteChecksHere.map(w => (
        <div key={w.id} className="map-pin-whitecheck">
          <span>🔁 {w.label || w.skill || 'Unresolved Check'} (DC {w.dc}{w.clue ? ` · ${w.clue}` : ''})</span>
          {isHere && (
            <button
              type="button"
              className="btn-tiny"
              disabled={state.loading}
              onClick={() => {
                setSelectedName(null);
                window.dispatchEvent(new CustomEvent('arcane-command', {
                  detail: {
                    command: `attempt ${w.label || w.skill || 'the missed check'} again`,
                    retryWhiteCheck: w,
                  },
                }));
              }}
            >
              Retry
            </button>
          )}
        </div>
      ))}

      {npcsAtSelected.length > 0 && (
        <div className="map-pin-npcs">Seen here: {npcsAtSelected.join(', ')}</div>
      )}

      {connectedFromSelected.length > 0 && (
        <div className="map-pin-routes">
          <span>Routes:</span>
          {connectedFromSelected.map(dest => (
            <button key={dest} type="button" className="map-route-chip" onClick={() => setSelectedName(dest)}>
              {dest}
            </button>
          ))}
        </div>
      )}

      {!isHere && (
        <div className="map-pin-travel-row">
          {quoteTravelRoutes({ ...state, worldGraph: graph, currentLocation: location }, selectedNode.name).slice(0, 2).map((rt, rIdx) => (
            <button
              key={rt.id}
              type="button"
              className={`btn-tiny ${rIdx === 0 ? 'map-pin-travel' : 'map-pin-travel-alt'}`}
              disabled={state.loading}
              onClick={() => travelToNode(selectedNode.name, rt)}
              title={rt.discountNote ? `${rt.note} (${rt.discountNote})` : rt.note}
            >
              {rIdx === 0
                ? `Travel to ${selectedNode.name}${rt.effectiveCost > 0 ? ` · ${rt.effectiveCost} gp` : rt.rawCost > 0 ? ' · Free (Charter)' : ''}`
                : `Free Trail (${rt.risk} risk)`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
