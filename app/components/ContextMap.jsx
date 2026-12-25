import { memo } from 'react';
import { useAtlas } from '../presenters/atlas/useAtlas.js';
import { TIME_ICONS, WEATHER_ICONS, MAP_WIDTH, ENV_ICONS } from '../presenters/atlas/geometry.js';
import { Realm } from '../views/atlas/Realm.jsx';
import { getPointcrawlRoutes } from '../../engine/world/world-graph';

function ContextMap({ expanded = false, onPaintWorldMap }) {
  const {
    state, dispatch, worldMapArtSrc, wide, mapMode,
    setMapMode, zoom, setZoom, pan, setSelectedName,
    svgRef, dragRef, height, location, currentNodeMeta,
    kind, graph, projected, connectedSet, selectedNode,
    npcsAtSelected, clocksByLocation, clocksAtSelected, connectedFromSelected, title,
    chartedCount, rumoredCount, bearing, playerX, playerY,
    labels, neighbors, resetView, centerOnPlayer, camTx,
    camTy, handlePointerDown, handlePointerMove, handlePointerUp, travelToNode,
  } = useAtlas();

  return (
    <section className={`context-map ${expanded ? 'expanded' : ''}`} aria-label={title}>
      <header className="context-map-head">
        <div>
          <span className="context-map-kicker">
            {title} · {chartedCount} charted{rumoredCount > 0 ? ` · ${rumoredCount} rumored` : ''}
          </span>
          <strong title={location}>You are here · {location}</strong>
        </div>
        <div className="context-map-controls">
          <span className="context-map-meta">
            {TIME_ICONS[state.timeOfDay] || '🌅'} {state.timeOfDay || 'morning'} · {WEATHER_ICONS[state.weather] || '☀'} {state.weather || 'clear'}
          </span>
          <div className="map-zoom-group" role="group" aria-label="Map controls">
            <button
              type="button"
              className={`map-zoom-btn ${mapMode === 'atlas' ? 'active' : ''}`}
              onClick={() => setMapMode('atlas')}
              title="World Atlas view"
            >
              Atlas
            </button>
            <button
              type="button"
              className={`map-zoom-btn ${mapMode === 'local' ? 'active' : ''}`}
              onClick={() => setMapMode('local')}
              title="Local & Tactical Zone Board"
            >
              {state.combat?.active ? '⚔ Fight' : 'Local'}
            </button>
            {mapMode === 'atlas' && (
              <>
                <button type="button" className="map-zoom-btn" onClick={() => setZoom(z => Math.min(2.25, +(z + 0.25).toFixed(2)))} title="Zoom in">+</button>
                <button type="button" className="map-zoom-btn" onClick={() => setZoom(z => Math.max(0.6, +(z - 0.25).toFixed(2)))} title="Zoom out">−</button>
                <button type="button" className="map-zoom-btn" onClick={centerOnPlayer} title="Center on your position">Center</button>
                {onPaintWorldMap && (
                  <button type="button" className="map-zoom-btn" onClick={onPaintWorldMap} disabled={state.loading} title="Paint optional realm cartography with local ComfyUI">🎨 Map</button>
                )}
                {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                  <button type="button" className="map-zoom-btn" onClick={resetView} title="Reset view">1:1</button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <div className="context-map-canvas">
        {mapMode === 'local' ? (
          <div className="local-tactical-view" role="region" aria-label="Local tactical board">
            <div>
              <strong style={{ color: 'var(--gold)' }}>{location}</strong>
              <p className="map-pin-summary" style={{ marginTop: 4 }}>
                {currentNodeMeta?.summary || 'Survey the immediate surroundings, tactical lanes, and active elemental surfaces.'}
              </p>
              {currentNodeMeta?.speciesAttitude && (
                <div className="map-pin-meta" style={{ marginTop: 4 }}>
                  <span>⚑ Local stance: {currentNodeMeta.speciesAttitude}</span>
                </div>
              )}
            </div>
            <div className="local-zone-lanes">
              {['near', 'mid', 'far'].map((lane) => {
                const chem = state.zoneChemistry?.[lane] || null;
                const activeEnemies = (state.combat?.enemies || []).filter(e => !e.defeated && e.hp > 0);
                return (
                  <div key={lane} className={`local-zone-card ${lane === 'near' ? 'active' : ''}`}>
                    <span className="local-zone-title">{lane} Zone</span>
                    {lane === 'near' && (
                      <>
                        <span className="local-token-chip hero">★ {state.character?.name || 'You'} ({state.character?.hp}/{state.character?.maxHp})</span>
                        {(state.companions || []).slice(0, 2).map(comp => (
                          <span key={comp.name} className="local-token-chip">🐾 {comp.name}</span>
                        ))}
                      </>
                    )}
                    {lane === 'mid' && activeEnemies.map(foe => (
                      <span key={foe.id || foe.name} className="local-token-chip enemy">
                        ⚔ {foe.name} ({foe.hp}/{foe.maxHp}){foe.morale && foe.morale !== 'steady' ? ` · ${foe.morale}` : ''}
                      </span>
                    ))}
                    {lane === 'far' && (currentNodeMeta?.landmarks || []).slice(0, 3).map(lm => (
                      <span key={lm} className="local-token-chip">🏛 {lm}</span>
                    ))}
                    {chem?.surface && <span className="local-token-chip chem">⚗ {chem.surface} ({chem.surfaceTurns}r)</span>}
                    {chem?.cloud && <span className="local-token-chip chem">☁ {chem.cloud} ({chem.cloudTurns}r)</span>}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${MAP_WIDTH} ${height}`}
          role="img"
          aria-label={title}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => { dragRef.current.active = false; }}
        >
          <defs>
            <radialGradient id="mapGlow" cx="50%" cy="50%" r="68%">
              <stop offset="0%" stopColor="rgba(212,168,83,0.16)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0)" />
            </radialGradient>
            <radialGradient id="scifiGlow" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="rgba(70,210,255,0.22)" />
              <stop offset="100%" stopColor="rgba(6,12,24,0)" />
            </radialGradient>
            <radialGradient id="fogReveal" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="100%" stopColor="rgba(6,8,14,0.68)" />
            </radialGradient>
          </defs>

          {/* Static backdrop fill behind camera layer */}
          <rect
            width={MAP_WIDTH}
            height={height}
            className={kind === 'scifi' ? 'map-scifi-bg' : kind === 'town' ? 'map-town-bg' : kind === 'cave' ? 'map-cave-bg' : 'map-world-bg'}
          />

          {/* Single unified world camera transform — terrain, fog, routes, pins, and hero stay locked in sync */}
          <g className="map-camera-layer" transform={`translate(${camTx} ${camTy}) scale(${zoom})`}>
          <Realm nodes={projected.nodes} scale={projected.scale || 1} height={height} />
          {worldMapArtSrc && <image href={worldMapArtSrc} x="0" y="0" width={MAP_WIDTH} height={height} preserveAspectRatio="xMidYMid slice" opacity="0.18" />}

          {/* Routes between charted and rumored places */}
          <g className="map-route-edges">
            {projected.edges.map((edge, idx) => (
              <line
                key={`${edge.from}-${edge.to}-${idx}`}
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                className={edge.from === location || edge.to === location ? 'map-route-line active' : 'map-route-line'}
              />
            ))}
          </g>

          {/* Charted & rumored location nodes */}
          <g className="map-route-nodes">
            {selectedNode && <line x1={playerX} y1={playerY} x2={selectedNode.px} y2={selectedNode.py}
              stroke="#ffdc90" strokeWidth="2" strokeDasharray="3 5" pointerEvents="none" />}
            {projected.nodes.map(node => {
              const isCurrent = node.name === location;
              if (isCurrent) return null;
              const isSelected = selectedNode?.name === node.name;
              const isAdjacent = connectedSet.has(node.name);
              const isRumored = node.status === 'rumored';
              const isScifi = node.environment === 'scifi';
              const hasClock = clocksByLocation.has(node.name.toLowerCase());
              return (
                <g
                  key={node.name}
                  className={`map-node-pin ${isSelected ? 'selected' : ''} ${isAdjacent ? 'adjacent' : ''} ${isRumored ? 'rumored' : ''} ${isScifi ? 'scifi' : ''}`}
                  transform={`translate(${node.px} ${node.py})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.name}${isRumored ? ' (Rumored)' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedName(prev => (prev === node.name ? null : node.name));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedName(prev => (prev === node.name ? null : node.name));
                    }
                  }}
                >
                  <circle r="13" fill="transparent" />
                  <circle r={isSelected ? 11 : 8} className="map-node-circle" />
                  {isRumored ? (
                    <text y="3" textAnchor="middle" className="map-node-q">?</text>
                  ) : (
                    <circle r="3" className="map-node-core" />
                  )}
                  <title>{node.name}</title>
                  {labels.has(node.name) && <text style={{ pointerEvents: 'bounding-box', cursor: 'pointer' }} {...labels.get(node.name)} textAnchor="middle" className="map-node-label">
                    {ENV_ICONS[node.environment] || '📍'} {node.name.split(' (')[0].slice(0, 22)}{hasClock ? ' ⏳' : ''}
                  </text>}
                </g>
              );
            })}
          </g>

          {/* Subtle roaming SimAdventurer dots */}
          {(state.simAdventurers || []).length > 0 && (
            <g className="map-sim-markers">
              {(state.simAdventurers || []).filter(s => !s.recruited).slice(0, 6).map((sim, sIdx) => {
                const targetPos = sim.location === location
                  ? { px: playerX, py: playerY }
                  : projected.nodes.find(n => n.name === sim.location);
                if (!targetPos) return null;
                return (
                  <circle
                    key={sim.id || sim.name}
                    cx={targetPos.px + 10 + (sIdx % 3) * 4}
                    cy={targetPos.py + 8}
                    r="2.8"
                    className="map-sim-dot"
                  >
                    <title>{`${sim.name} (${sim.rank} ${sim.class}) — ${sim.lastDeed || 'exploring'}`}</title>
                  </circle>
                );
              })}
            </g>
          )}

          {/* Static gold player marker */}
          <g
            className="context-map-player"
            role="button"
            tabIndex={0}
            aria-label={`Your position: ${location}`}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedName(prev => (prev === location ? null : location));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setSelectedName(prev => (prev === location ? null : location));
              }
            }}
          >
            <text x={playerX} y={playerY - 19} textAnchor="middle" style={{ fontSize: 12, fill:'#ffdfa0', stroke:'#112326', strokeWidth: 4, paintOrder:'stroke' }}>{location.split(' (')[0]}</text>
            <circle cx={playerX} cy={playerY} r="13"  className="map-player-ring" />
            <circle cx={playerX} cy={playerY} r="4" className="map-player-dot" />
            <path d={`M${playerX} ${playerY + 13}l-6 7h-37v19h86v-19h-37Z`} fill="#f3cf83" stroke="#35230f" strokeWidth="1.5"/>
            <text x={playerX} y={playerY + 33} textAnchor="middle" style={{fill:'#231d13',stroke:'none',fontSize:10,fontWeight:900}}>YOU ARE HERE</text>
          </g>
          </g>

          <g className="map-compass" transform={`translate(${MAP_WIDTH - 34} ${wide ? 36 : 44})`} pointerEvents="none">
            <circle r="13" className="map-compass-ring" />
            <path d="M0 -9 L3.5 4 L0 1.5 L-3.5 4 Z" className="map-compass-needle" />
            <text y="-16" className="map-compass-label">N</text>
          </g>
        </svg>
        )}

        {selectedNode && (
          <div className="map-pin-card" role="dialog" aria-label={`Location details for ${selectedNode.name}`}>
            <div className="map-pin-card-head">
              <strong>
                {ENV_ICONS[selectedNode.environment] || '📍'} {selectedNode.name}
                {selectedNode.status === 'rumored' && <span className="map-pin-badge">Rumored</span>}
              </strong>
              <button type="button" className="map-pin-close" onClick={() => setSelectedName(null)} aria-label="Close location details">&times;</button>
            </div>
            <p>{bearing(selectedNode)} of {location.split(' (')[0]} · {connectedSet.has(selectedNode.name) ? 'Direct route' : 'No direct road marked'}</p>
            <div className="map-pin-meta">
              {selectedNode.subtitle && <span>{selectedNode.subtitle}</span>}
              {selectedNode.faction && <span>⚑ {selectedNode.faction}</span>}
              <span>Danger {'☠'.repeat(Math.max(1, Math.min(5, selectedNode.danger || 1)))}</span>
              {state.zoneStates?.[selectedNode.name] && (
                <span className="map-zone-badge">{String(state.zoneStates[selectedNode.name]).replace(/_/g, ' ')}</span>
              )}
            </div>
            {selectedNode.summary && <p className="map-pin-summary">{selectedNode.summary}</p>}
            {clocksAtSelected.length > 0 && (
              <div className="map-pin-clocks">
                {clocksAtSelected.map(c => (
                  <span key={c.id}>⏳ {c.name} ({c.progress}/{c.max})</span>
                ))}
              </div>
            )}
            {Object.values(state.whiteChecks || {}).filter(w => w.location === selectedNode.name && !w.cleared).map(w => (
              <div key={w.id} className="map-pin-whitecheck">
                <span>🔁 {w.label || w.skill || 'Unresolved Check'} (DC {w.dc}{w.clue ? ` · ${w.clue}` : ''})</span>
                {selectedNode.name === location && (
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
            {selectedNode.name !== location && (
              <div className="map-pin-travel-row">
                {getPointcrawlRoutes(graph, location, selectedNode.name).slice(0, 2).map((rt, rIdx) => (
                  <button
                    key={rt.id}
                    type="button"
                    className={`btn-tiny ${rIdx === 0 ? 'map-pin-travel' : 'map-pin-travel-alt'}`}
                    disabled={state.loading}
                    onClick={() => travelToNode(selectedNode.name, rt)}
                    title={rt.note}
                  >
                    {rIdx === 0
                      ? `Travel to ${selectedNode.name}${rt.goldCost > 0 ? ` · ${rt.goldCost} gp` : ''}`
                      : `Free Trail (${rt.risk} risk)`}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {mapMode === 'atlas' && <div className="atlas-key">
        <span>⬡ City wall · ┄ Region border · ≈ Water</span>
        {neighbors.slice(0, 4).map(n => <button key={n.name} className="btn-tiny" onClick={() => setSelectedName(n.name)}><b>{bearing(n)}</b> {n.name}{n.status === 'rumored' ? ' ?' : ''}</button>)}
      </div>}
      <footer className="context-map-foot">
        <span><i className="map-dot current" /> Gold = you</span>
        <span className="context-map-hint">Select a pin to inspect · ? rumor</span>
        {!expanded && (
          <button className="map-expand-btn" onClick={() => dispatch('SET_MODAL', 'map')} title="Open full atlas">⤢</button>
        )}
      </footer>
    </section>
  );
}

export default memo(ContextMap);
