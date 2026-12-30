import { memo, useState } from 'react';
import { useAtlas } from '../presenters/atlas/useAtlas.js';
import { TIME_ICONS, WEATHER_ICONS, MAP_WIDTH, ENV_ICONS } from '../presenters/atlas/geometry.js';
import { MapDefs, MapChrome } from '../views/atlas/MapDefs.jsx';
import { Realm } from '../views/atlas/Realm.jsx';
import { MapPinCard } from '../views/atlas/MapPinCard.jsx';
import { LocalTacticalBoard } from '../views/atlas/LocalTacticalBoard.jsx';
import HoverInfoCard from './HoverInfoCard.jsx';

function ContextMap({ expanded = false, onPaintWorldMap }) {
  const [hoverInfo, setHoverInfo] = useState(null);
  const {
    state, dispatch, worldMapArtSrc, wide, mapMode,
    setMapMode, pinFilter, setPinFilter, zoom, setZoom, pan, setSelectedName,
    setHoveredName, activePath, edgeKey, getNodeMeta,
    svgRef, dragRef, height, location, currentNodeMeta,
    kind, graph, projected, filteredNodes, connectedSet, selectedNode,
    npcsAtSelected, npcsByLocation, questsByLocation, questsAtSelected, clocksByLocation, clocksAtSelected, connectedFromSelected, title,
    chartedCount, rumoredCount, bearing, playerX, playerY,
    labels, resetView, centerOnPlayer, fitAllNodes, camTx,
    camTy, handlePointerDown, handlePointerMove, handlePointerUp, travelToNode, buildRoutePath,
  } = useAtlas();

  const showPinHover = (e, node) => {
    const meta = getNodeMeta(node);
    const isHere = node.name === location;
    const hopLabel = isHere
      ? 'You are here'
      : connectedSet.has(node.name)
        ? `${bearing(node)} · Direct road`
        : meta?.hops
          ? `${bearing(node)} · ${meta.hops} hops`
          : `${bearing(node)} · Uncharted`;
    setHoveredName(node.name);
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: `${ENV_ICONS[node.environment] || '📍'} ${node.name}`,
      badge: node.status === 'rumored' ? 'Rumored' : meta?.dangerLabel || 'Charted',
      subtitle: `${hopLabel}${meta?.quests?.length ? ` · 📜 ${meta.quests.length} quest` : ''}${meta?.npcs?.length ? ` · ${meta.npcs.length} NPC` : ''}`,
      body: node.summary || (node.status === 'rumored' ? 'Rumored destination — travel here to chart it.' : 'Charted location.'),
      footer: isHere ? 'Click to inspect current location & checks.' : 'Click pin for routes & travel options.',
    });
  };

  const clearPinHover = () => {
    setHoveredName(null);
    setHoverInfo(null);
  };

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
                <button type="button" className="map-zoom-btn" onClick={fitAllNodes} title="Fit all known locations">Fit</button>
                {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                  <button type="button" className="map-zoom-btn" onClick={resetView} title="Reset view">1:1</button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <div className="context-map-canvas">
        <HoverInfoCard info={hoverInfo} />
        {mapMode === 'local' ? (
          <LocalTacticalBoard state={state} location={location} currentNodeMeta={currentNodeMeta} />
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${MAP_WIDTH} ${height}`}
            role="img"
            aria-label={title}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => { dragRef.current.active = false; clearPinHover(); }}
          >
            <MapDefs />

            <rect
              width={MAP_WIDTH}
              height={height}
              className={kind === 'scifi' ? 'map-scifi-bg' : kind === 'town' ? 'map-town-bg' : kind === 'cave' ? 'map-cave-bg' : 'map-world-bg'}
            />

            <g className="map-camera-layer" transform={`translate(${camTx} ${camTy}) scale(${zoom})`}>
              <Realm nodes={projected.nodes} scale={projected.scale || 1} height={height} />
              {worldMapArtSrc && (
                <image href={worldMapArtSrc} x="0" y="0" width={MAP_WIDTH} height={height} preserveAspectRatio="xMidYMid slice" opacity="0.18" />
              )}

              {/* Curved trade & rift routes with shortest-path glow highlight */}
              <g className="map-route-edges">
                {projected.edges.map((edge, idx) => {
                  const fromNode = graph.nodes?.[edge.from];
                  const toNode = graph.nodes?.[edge.to];
                  const isActive = edge.from === location || edge.to === location;
                  const isScifiLink = fromNode?.environment === 'scifi' || toNode?.environment === 'scifi';
                  const isRumoredLink = fromNode?.status === 'rumored' || toNode?.status === 'rumored';
                  const onShortestPath = activePath.edges.has(edgeKey(edge.from, edge.to));
                  return (
                    <path
                      key={`${edge.from}-${edge.to}-${idx}`}
                      d={buildRoutePath(edge)}
                      fill="none"
                      className={`map-route-line${isActive ? ' active' : ''}${isScifiLink ? ' scifi' : ''}${isRumoredLink ? ' rumored' : ''}${onShortestPath ? ' path-highlight' : ''}`}
                    />
                  );
                })}
              </g>

              {/* Charted & rumored location pins */}
              <g className="map-route-nodes">
                {selectedNode && selectedNode.name !== location && activePath.edges.size === 0 && (
                  <line x1={playerX} y1={playerY} x2={selectedNode.px} y2={selectedNode.py}
                    stroke="#ffdc90" strokeWidth="2" strokeDasharray="3 5" pointerEvents="none" />
                )}
                {filteredNodes.map(node => {
                  if (node.name === location) return null;
                  const isSelected = selectedNode?.name === node.name;
                  const isAdjacent = connectedSet.has(node.name);
                  const isRumored = node.status === 'rumored';
                  const isScifi = node.environment === 'scifi';
                  const isCave = node.environment === 'cave';
                  const keyLower = node.name.toLowerCase();
                  const hasClock = clocksByLocation.has(keyLower);
                  const hasQuest = questsByLocation.has(keyLower);
                  const hasNpc = npcsByLocation.has(keyLower);
                  return (
                    <g
                      key={node.name}
                      className={`map-node-pin ${isSelected ? 'selected' : ''} ${isAdjacent ? 'adjacent' : ''} ${isRumored ? 'rumored' : ''} ${isScifi ? 'scifi' : ''}`}
                      transform={`translate(${node.px} ${node.py})`}
                      filter="url(#pinShadow)"
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.name}${isRumored ? ' (Rumored)' : ''}`}
                      onMouseEnter={(e) => showPinHover(e, node)}
                      onMouseLeave={clearPinHover}
                      onFocus={(e) => showPinHover(e, node)}
                      onBlur={clearPinHover}
                      onClick={(e) => {
                        e.stopPropagation();
                        clearPinHover();
                        setSelectedName(prev => (prev === node.name ? null : node.name));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          clearPinHover();
                          setSelectedName(prev => (prev === node.name ? null : node.name));
                        }
                      }}
                    >
                      <circle r="14" fill="transparent" />
                      <circle r={isSelected ? 11.5 : 8.5} className="map-node-circle" />
                      {isRumored ? (
                        <text y="3" textAnchor="middle" className="map-node-q">?</text>
                      ) : isScifi ? (
                        <polygon points="0,-4.2 3.8,0 0,4.2 -3.8,0" className="map-node-core" />
                      ) : isCave ? (
                        <path d="M-3.5 3 A3.5 3.5 0 0 1 3.5 3 Z" className="map-node-core" />
                      ) : (
                        <circle r="3.2" className="map-node-core" />
                      )}
                      {hasQuest && <circle cx="7.5" cy="-7.5" r="3" className="map-quest-dot" />}
                      {!hasQuest && hasNpc && <circle cx="7.5" cy="-7.5" r="2.4" className="map-npc-dot" />}
                      {labels.has(node.name) && (
                        <text style={{ pointerEvents: 'bounding-box', cursor: 'pointer' }} {...labels.get(node.name)} textAnchor="middle" className="map-node-label">
                          {ENV_ICONS[node.environment] || '📍'} {node.name.split(' (')[0].slice(0, 22)}{hasQuest ? ' 📜' : hasClock ? ' ⏳' : ''}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Roaming SimAdventurer dots */}
              {(state.simAdventurers || []).length > 0 && (
                <g className="map-sim-markers">
                  {(state.simAdventurers || []).filter(s => !s.recruited).slice(0, 6).map((sim, sIdx) => {
                    const targetPos = sim.location === location
                      ? { px: playerX, py: playerY }
                      : projected.nodes.find(n => n.name === sim.location);
                    if (!targetPos) return null;
                    return (
                      <circle key={sim.id || sim.name} cx={targetPos.px + 10 + (sIdx % 3) * 4} cy={targetPos.py + 8} r="2.8" className="map-sim-dot">
                        <title>{`${sim.name} (${sim.rank} ${sim.class}) — ${sim.lastDeed || 'exploring'}`}</title>
                      </circle>
                    );
                  })}
                </g>
              )}

              {/* Static gold player marker (non-animated) */}
              <g
                className="context-map-player"
                role="button"
                tabIndex={0}
                aria-label={`Your position: ${location}`}
                onMouseEnter={(e) => {
                  const hereNode = projected.nodes.find(n => n.name === location);
                  if (hereNode) showPinHover(e, hereNode);
                }}
                onMouseLeave={clearPinHover}
                onClick={(e) => {
                  e.stopPropagation();
                  clearPinHover();
                  setSelectedName(prev => (prev === location ? null : location));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    clearPinHover();
                    setSelectedName(prev => (prev === location ? null : location));
                  }
                }}
              >
                <text x={playerX} y={playerY - 21} textAnchor="middle" style={{ fontSize: 12, fill: '#ffdfa0', stroke: '#112326', strokeWidth: 4, paintOrder: 'stroke' }}>
                  {location.split(' (')[0]}
                </text>
                <circle cx={playerX} cy={playerY} r="17" className="map-player-outer" />
                <circle cx={playerX} cy={playerY} r="13" className="map-player-ring" />
                <circle cx={playerX} cy={playerY} r="4.2" className="map-player-dot" />
                <path d={`M${playerX} ${playerY + 13}l-6 7h-37v19h86v-19h-37Z`} fill="#f3cf83" stroke="#35230f" strokeWidth="1.5" />
                <text x={playerX} y={playerY + 33} textAnchor="middle" style={{ fill: '#231d13', stroke: 'none', fontSize: 10, fontWeight: 900 }}>YOU ARE HERE</text>
              </g>
            </g>

            <MapChrome width={MAP_WIDTH} height={height} wide={wide} zoom={zoom} />
          </svg>
        )}

        <MapPinCard
          state={state}
          graph={graph}
          location={location}
          selectedNode={selectedNode}
          connectedSet={connectedSet}
          bearing={bearing}
          nodeMeta={getNodeMeta(selectedNode)}
          questsAtSelected={questsAtSelected}
          clocksAtSelected={clocksAtSelected}
          npcsAtSelected={npcsAtSelected}
          connectedFromSelected={connectedFromSelected}
          setSelectedName={setSelectedName}
          travelToNode={travelToNode}
        />
      </div>

      <footer className="context-map-foot">
        <span><i className="map-dot current" /> You</span>
        {mapMode === 'atlas' ? (
          <div className="map-filter-pills" role="group" aria-label="Filter map pins">
            {[['all', 'All'], ['nearby', 'Nearby'], ['rumored', 'Rumored']].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={`map-filter-pill${pinFilter === val ? ' active' : ''}`}
                onClick={() => setPinFilter(val)}
              >
                {lbl}
              </button>
            ))}
          </div>
        ) : (
          <span className="context-map-hint">Live tactical lanes &amp; surfaces</span>
        )}
        {onPaintWorldMap && mapMode === 'atlas' && (
          <button type="button" className="map-expand-btn" onClick={onPaintWorldMap} disabled={state.loading} title="Paint realm map art">🎨</button>
        )}
        {!expanded && (
          <button className="map-expand-btn" onClick={() => dispatch('SET_MODAL', 'map')} title="Open full atlas">⤢</button>
        )}
      </footer>
    </section>
  );
}

export default memo(ContextMap);
