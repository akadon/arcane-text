import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { useMediaSrc } from '../hooks/useMediaSrc';
import { generateHexMap, getTerrainColor } from '../services/hexcrawl';
import { emptyWorldGraph, getConnectedLocations, getPointcrawlRoutes, inferEnvironment, projectGraphToViewport } from '../services/world-graph';

const TIME_ICONS = { morning: '🌅', afternoon: '☀', evening: '🌆', night: '🌙' };
const WEATHER_ICONS = { clear: '☀', rain: '🌧', storm: '⛈', fog: '🌫', snow: '❄', overcast: '☁' };
const ENV_ICONS = { world: '🧭', town: '🏘', cave: '🕳', scifi: '⚡' };
const MAP_WIDTH = 420;
const WIDE_HEIGHT = 260;
const TALL_HEIGHT = 640;

function hashString(text) {
  let hash = 2166136261;
  for (const ch of String(text || '')) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function hexPoints(cx, cy, radius) {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    return `${cx + Math.cos(angle) * radius},${cy + Math.sin(angle) * radius}`;
  }).join(' ');
}

function isWideViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 1020;
}

export default function ContextMap({ expanded = false, onPaintWorldMap }) {
  const { state, dispatch } = useGame();
  const worldMapArtSrc = useMediaSrc(state.worldMapArt);
  const [wide, setWide] = useState(isWideViewport);
  const [mapMode, setMapMode] = useState('atlas');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedName, setSelectedName] = useState(null);
  const svgRef = useRef(null);
  const pinchRef = useRef({ dist: 0, startZoom: 1 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const height = wide ? WIDE_HEIGHT : TALL_HEIGHT;
  const location = state.currentLocation || 'Aurelia Crossing';
  const currentNodeMeta = state.worldGraph?.nodes?.[location] || null;
  const kind = inferEnvironment(location, currentNodeMeta?.environment || state.locationEnvironment);

  const terrainSeed = hashString(`${state.story?.id || 'aurelia'}:${kind}`);
  const world = useMemo(() => generateHexMap(10, wide ? 8 : 20, terrainSeed || 1), [terrainSeed, wide]);

  const graph = useMemo(() => {
    if (state.worldGraph?.nodes && Object.keys(state.worldGraph.nodes).length > 0) {
      return state.worldGraph;
    }
    return emptyWorldGraph(location, state.locationEnvironment);
  }, [state.worldGraph, location, state.locationEnvironment]);

  // Project once in unzoomed world coordinates; a single unified SVG camera transform scales & pans
  // terrain, fog-of-war, routes, pins, and player marker together cleanly.
  const projected = useMemo(
    () => projectGraphToViewport(graph, MAP_WIDTH, height, { focusLocation: location, zoom: 1, panX: 0, panY: 0 }),
    [graph, height, location],
  );

  const connectedSet = useMemo(() => new Set(getConnectedLocations(graph, location)), [graph, location]);
  const selectedNode = useMemo(
    () => projected.nodes.find(n => n.name === selectedName) || null,
    [projected.nodes, selectedName],
  );

  const npcsAtSelected = useMemo(() => {
    if (!selectedNode) return [];
    return Object.entries(state.npcMemory || {})
      .filter(([, mem]) => mem?.location && mem.location.toLowerCase() === selectedNode.name.toLowerCase())
      .map(([name]) => name)
      .slice(0, 4);
  }, [selectedNode, state.npcMemory]);

  const clocksByLocation = useMemo(() => {
    const active = new Set();
    for (const c of (state.worldClocks || [])) {
      if (c.location && c.progress > 0 && c.progress < c.max) {
        active.add(c.location.toLowerCase());
      }
    }
    return active;
  }, [state.worldClocks]);

  const clocksAtSelected = useMemo(() => {
    if (!selectedNode) return [];
    return (state.worldClocks || []).filter(c =>
      c.location && c.location.toLowerCase() === selectedNode.name.toLowerCase()
    );
  }, [selectedNode, state.worldClocks]);

  const connectedFromSelected = useMemo(() => {
    if (!selectedNode) return [];
    return getConnectedLocations(graph, selectedNode.name)
      .filter(name => graph.nodes?.[name] && graph.nodes[name].status !== 'unseen');
  }, [selectedNode, graph]);

  useEffect(() => {
    const update = () => setWide(isWideViewport());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Cursor-anchored non-passive wheel zoom + 2-finger pinch zoom (§5).
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const relX = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * MAP_WIDTH - MAP_WIDTH / 2 : 0;
      const relY = rect.height > 0 ? ((e.clientY - rect.top) / rect.height) * height - height / 2 : 0;
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom(prev => {
        const next = Math.max(0.6, Math.min(2.25, +(prev + delta).toFixed(2)));
        const ratio = next / prev;
        if (Math.abs(ratio - 1) > 0.001) {
          setPan(p => ({
            x: Math.max(-180, Math.min(180, Math.round(relX - (relX - p.x) * ratio))),
            y: Math.max(-180, Math.min(180, Math.round(relY - (relY - p.y) * ratio))),
          }));
        }
        return next;
      });
    };
    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchRef.current = { dist: Math.hypot(dx, dy), startZoom: zoom };
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pinchRef.current.dist > 10) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const factor = dist / pinchRef.current.dist;
        setZoom(Math.max(0.6, Math.min(2.25, +(pinchRef.current.startZoom * factor).toFixed(2))));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, [mapMode, height, zoom]);

  const title = kind === 'scifi' ? 'Arcology Atlas' : kind === 'town' ? 'City & Realm Atlas' : kind === 'cave' ? 'Depths Atlas' : 'World Atlas';
  const chartedCount = projected.nodes.filter(n => n.status !== 'rumored').length;
  const rumoredCount = projected.nodes.filter(n => n.status === 'rumored').length;
  const currentProjected = projected.nodes.find(n => n.name === location) || projected.nodes[0];
  const playerX = currentProjected ? currentProjected.px : MAP_WIDTH / 2;
  const playerY = currentProjected ? currentProjected.py : height / 2;

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const centerOnPlayer = () => {
    setPan({
      x: Math.max(-180, Math.min(180, Math.round((MAP_WIDTH / 2 - playerX) * zoom))),
      y: Math.max(-180, Math.min(180, Math.round((height / 2 - playerY) * zoom))),
    });
  };

  const camTx = MAP_WIDTH / 2 + pan.x - (MAP_WIDTH / 2) * zoom;
  const camTy = height / 2 + pan.y - (height / 2) * zoom;

  const handlePointerDown = (e) => {
    if (e.target.closest('.map-node-pin') || e.target.closest('.context-map-player')) return;
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y, moved: false };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    setPan({
      x: Math.max(-180, Math.min(180, dragRef.current.origX + dx)),
      y: Math.max(-180, Math.min(180, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    if (!dragRef.current.moved) setSelectedName(null);
    dragRef.current.active = false;
  };

  const travelToNode = (nodeName, routeChoice = null) => {
    if (!nodeName || nodeName === location || state.loading) return;
    setSelectedName(null);
    const cmd = routeChoice?.id === 'wild_trail' || routeChoice?.id === 'under_conduit'
      ? `travel to ${nodeName} via the backcountry trail`
      : `travel to ${nodeName}`;
    window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: cmd } }));
  };

  return (
    <section className={`context-map ${expanded ? 'expanded' : ''}`} aria-label={title}>
      <header className="context-map-head">
        <div>
          <span className="context-map-kicker">
            {title} · {chartedCount} charted{rumoredCount > 0 ? ` · ${rumoredCount} rumored` : ''}
          </span>
          <strong>{location}</strong>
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
          {worldMapArtSrc && kind === 'world' && (
            <image
              href={worldMapArtSrc}
              x="0"
              y="0"
              width={MAP_WIDTH}
              height={height}
              preserveAspectRatio="xMidYMid slice"
              opacity="0.72"
            />
          )}

          {kind === 'world' && (
            <>
              <rect width={MAP_WIDTH} height={height} fill="url(#mapGlow)" />
              {world.hexes.map(hex => {
                const cx = 22 + hex.q * 38 + (hex.r % 2) * 19;
                const cy = 24 + hex.r * 32;
                const nearCharted = projected.nodes.some(n => n.status !== 'rumored' && Math.hypot(n.px - cx, n.py - cy) < 118);
                return (
                  <g key={`${hex.q}-${hex.r}`} opacity={nearCharted ? 0.9 : 0.24}>
                    <polygon
                      points={hexPoints(cx, cy, 17)}
                      fill={getTerrainColor(hex.terrain)}
                      stroke="rgba(0,0,0,0.45)"
                      strokeWidth="1"
                    />
                    {hex.poi && nearCharted && (
                      <text x={cx} y={cy + 4} textAnchor="middle" className="context-map-poi">
                        {hex.poi.icon}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {kind === 'town' && (
            <>
              <g className="map-town-blocks">
                {Array.from({ length: wide ? 24 : 54 }, (_, i) => {
                  const rng = (terrainSeed + i * 131) % 251;
                  const x = 24 + (i % 6) * 66 + (rng % 8);
                  const y = 24 + Math.floor(i / 6) * (wide ? 58 : 66) + (rng % 7);
                  const w = 38 + (rng % 13);
                  const h = wide ? 30 + ((rng >> 2) % 15) : 34 + ((rng >> 2) % 15);
                  return <rect key={i} x={x} y={y} width={w} height={h} rx="3" />;
                })}
              </g>
              <circle cx={MAP_WIDTH / 2} cy={height / 2} r={wide ? 95 : 155} className="map-town-ring" />
              <path d={`M0 ${height / 2} H${MAP_WIDTH} M${MAP_WIDTH / 2} 0 V${height}`} className="map-town-road" />
              <circle cx={MAP_WIDTH / 2} cy={height / 2} r={wide ? 32 : 44} className="map-town-plaza" />
              <text x={MAP_WIDTH / 2} y={height / 2 + 4} textAnchor="middle" className="map-town-plaza-icon">🏛</text>
            </>
          )}

          {kind === 'scifi' && (
            <>
              <rect width={MAP_WIDTH} height={height} fill="url(#scifiGlow)" />
              <g className="map-scifi-grid">
                {Array.from({ length: 12 }, (_, i) => (
                  <line key={`v${i}`} x1={i * 38} y1="0" x2={i * 38} y2={height} />
                ))}
                {Array.from({ length: wide ? 8 : 18 }, (_, i) => (
                  <line key={`h${i}`} x1="0" y1={i * 38} x2={MAP_WIDTH} y2={i * 38} />
                ))}
              </g>
              <circle cx={MAP_WIDTH / 2} cy={height / 2} r={wide ? 75 : 120} className="map-scifi-ring" />
              <circle cx={MAP_WIDTH / 2} cy={height / 2} r={wide ? 35 : 55} className="map-scifi-ring inner" />
            </>
          )}

          {kind === 'cave' && (
            <>
              <g className="map-cave-tunnels">
                <path d={`M${MAP_WIDTH * 0.08} ${height * 0.84} C${MAP_WIDTH * 0.18} ${height * 0.64}, ${MAP_WIDTH * 0.22} ${height * 0.48}, ${MAP_WIDTH * 0.36} ${height * 0.45} S${MAP_WIDTH * 0.58} ${height * 0.55}, ${MAP_WIDTH * 0.64} ${height * 0.35} S${MAP_WIDTH * 0.78} ${height * 0.16}, ${MAP_WIDTH * 0.92} ${height * 0.25}`} />
                <path d={`M${MAP_WIDTH * 0.2} ${height * 0.1} C${MAP_WIDTH * 0.3} ${height * 0.25}, ${MAP_WIDTH * 0.42} ${height * 0.18}, ${MAP_WIDTH * 0.5} ${height * 0.32} S${MAP_WIDTH * 0.6} ${height * 0.63}, ${MAP_WIDTH * 0.72} ${height * 0.7} S${MAP_WIDTH * 0.88} ${height * 0.78}, ${MAP_WIDTH * 0.95} ${height * 0.63}`} />
              </g>
              {[
                [0.16, 0.18, 25], [0.35, 0.36, 34], [0.64, 0.3, 30], [0.84, 0.2, 24],
                [0.5, 0.72, 27], [0.76, 0.6, 35], [0.3, 0.86, 28], [0.66, 0.88, 26],
              ].map(([fx, fy, r], i) => (
                <ellipse key={i} cx={MAP_WIDTH * fx} cy={height * fy} rx={r} ry={r * 0.72} className="map-cave-chamber" />
              ))}
            </>
          )}

          <rect width={MAP_WIDTH} height={height} fill="url(#fogReveal)" pointerEvents="none" />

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
                  <circle r={isSelected ? 11 : 8} className="map-node-circle" />
                  {isRumored ? (
                    <text y="3" textAnchor="middle" className="map-node-q">?</text>
                  ) : (
                    <circle r="3" className="map-node-core" />
                  )}
                  <text y="-12" textAnchor="middle" className="map-node-label">
                    {ENV_ICONS[node.environment] || '📍'} {node.name.slice(0, 24)}{hasClock ? ' ⏳' : ''}
                  </text>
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
            <circle cx={playerX} cy={playerY} r="13" className="map-player-ring" />
            <circle cx={playerX} cy={playerY} r="4" className="map-player-dot" />
            <text x={playerX} y={playerY + 29} textAnchor="middle">YOU</text>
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
                    {rIdx === 0 ? `Travel to ${selectedNode.name}` : `Free Trail (${rt.risk} risk)`}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="context-map-foot">
        <span><i className="map-dot current" /> Gold = you</span>
        <span className="context-map-hint">Drag to pan · click any pin or ? rumor to travel</span>
        {!expanded && (
          <button className="map-expand-btn" onClick={() => dispatch('SET_MODAL', 'map')} title="Open full atlas">⤢</button>
        )}
      </footer>
    </section>
  );
}
