import { useGame } from '../../state/GameContext.jsx';
import { useMediaSrc } from '../../hooks/useMediaSrc';
import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { isWideViewport, WIDE_HEIGHT, TALL_HEIGHT, MAP_WIDTH } from './geometry.js';
import { inferEnvironment, emptyWorldGraph, projectGraphToViewport, getConnectedLocations } from '../../../engine/world/world-graph';

const DANGER_LABELS = ['', 'Safe', 'Guarded', 'Risky', 'Perilous', 'Deadly'];

function edgeKey(a, b) {
  return a < b ? `${a}||${b}` : `${b}||${a}`;
}

function computeShortestPath(graph, startName, targetName) {
  if (!startName || !targetName || startName === targetName) return { edges: new Set(), hops: 0 };
  const queue = [[startName]];
  const visited = new Set([startName]);
  while (queue.length > 0) {
    const path = queue.shift();
    const cur = path[path.length - 1];
    for (const next of getConnectedLocations(graph, cur)) {
      if (visited.has(next)) continue;
      const nextPath = [...path, next];
      if (next === targetName) {
        const edges = new Set();
        for (let i = 0; i < nextPath.length - 1; i += 1) {
          edges.add(edgeKey(nextPath[i], nextPath[i + 1]));
        }
        return { edges, hops: nextPath.length - 1 };
      }
      visited.add(next);
      queue.push(nextPath);
    }
  }
  return { edges: new Set(), hops: null };
}

function useAtlas() {
  const { state, dispatch } = useGame();
  const worldMapArtSrc = useMediaSrc(state.worldMapArt);
  const [wide, setWide] = useState(isWideViewport);
  const [mapMode, setMapMode] = useState('atlas');
  const [pinFilter, setPinFilter] = useState('all');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedName, setSelectedName] = useState(null);
  const [hoveredName, setHoveredName] = useState(null);
  const svgRef = useRef(null);
  const pinchRef = useRef({ dist: 0, startZoom: 1 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const height = wide ? WIDE_HEIGHT : TALL_HEIGHT;
  const location = state.currentLocation || 'Aurelia Crossing';
  const currentNodeMeta = state.worldGraph?.nodes?.[location] || null;
  const kind = inferEnvironment(location, currentNodeMeta?.environment || state.locationEnvironment);

  const graph = useMemo(() => {
    if (state.worldGraph?.nodes && Object.keys(state.worldGraph.nodes).length > 0) {
      return state.worldGraph;
    }
    return emptyWorldGraph(location, state.locationEnvironment);
  }, [state.worldGraph, location, state.locationEnvironment]);

  const projected = useMemo(
    () => projectGraphToViewport(graph, MAP_WIDTH, height, { focusLocation: location, zoom: 1, panX: 0, panY: 0 }),
    [graph, height, location],
  );

  const connectedSet = useMemo(() => new Set(getConnectedLocations(graph, location)), [graph, location]);
  const selectedNode = useMemo(
    () => projected.nodes.find(n => n.name === selectedName) || null,
    [projected.nodes, selectedName],
  );

  const activePathTarget = hoveredName || selectedName;
  const activePath = useMemo(
    () => computeShortestPath(graph, location, activePathTarget),
    [graph, location, activePathTarget],
  );

  const npcsByLocationMap = useMemo(() => {
    const map = new Map();
    const add = (loc, name) => {
      const k = String(loc || '').trim().toLowerCase();
      if (!k || !name) return;
      if (!map.has(k)) map.set(k, new Set());
      map.get(k).add(name);
    };
    for (const [name, mem] of Object.entries(state.npcMemory || {})) {
      if (mem?.location) add(mem.location, name);
    }
    for (const [name, sched] of Object.entries(state.npcSchedules || {})) {
      const slotLoc = sched?.[state.timeOfDay || 'morning'] || sched?.currentLocation;
      if (typeof slotLoc === 'string') add(slotLoc, name);
    }
    return map;
  }, [state.npcMemory, state.npcSchedules, state.timeOfDay]);

  const npcsAtSelected = useMemo(() => {
    if (!selectedNode) return [];
    return [...(npcsByLocationMap.get(selectedNode.name.toLowerCase()) || [])].slice(0, 6);
  }, [selectedNode, npcsByLocationMap]);

  const npcsByLocation = useMemo(() => new Set(npcsByLocationMap.keys()), [npcsByLocationMap]);

  const questsByLocation = useMemo(() => {
    const map = new Map();
    for (const q of (state.quests?.active || [])) {
      if (!q) continue;
      const loc = String(q.location || '').trim().toLowerCase();
      if (loc) {
        if (!map.has(loc)) map.set(loc, []);
        map.get(loc).push(q);
      }
    }
    return map;
  }, [state.quests?.active]);

  const questsAtSelected = useMemo(() => {
    if (!selectedNode) return [];
    const target = selectedNode.name.toLowerCase();
    return (state.quests?.active || []).filter(q => {
      if (!q) return false;
      const loc = String(q.location || '').toLowerCase();
      const desc = String(q.description || '').toLowerCase();
      return loc === target || desc.includes(target);
    });
  }, [selectedNode, state.quests?.active]);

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

  const filteredNodes = useMemo(() => {
    if (pinFilter === 'all') return projected.nodes;
    return projected.nodes.filter(n => {
      if (n.name === location) return true;
      if (pinFilter === 'nearby') return connectedSet.has(n.name);
      if (pinFilter === 'rumored') return n.status === 'rumored';
      return true;
    });
  }, [projected.nodes, pinFilter, location, connectedSet]);

  const buildRoutePath = useCallback((edge) => {
    const mx = (edge.x1 + edge.x2) / 2;
    const my = (edge.y1 + edge.y2) / 2;
    const dx = edge.x2 - edge.x1;
    const dy = edge.y2 - edge.y1;
    const dist = Math.hypot(dx, dy) || 1;
    const bend = Math.min(22, dist * 0.14);
    const nx = -dy / dist;
    const ny = dx / dist;
    return `M ${edge.x1} ${edge.y1} Q ${(mx + nx * bend).toFixed(1)} ${(my + ny * bend).toFixed(1)} ${edge.x2} ${edge.y2}`;
  }, []);

  useEffect(() => {
    const update = () => setWide(isWideViewport());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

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
        const rect = el.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const relX = rect.width > 0 ? ((midX - rect.left) / rect.width) * MAP_WIDTH - MAP_WIDTH / 2 : 0;
        const relY = rect.height > 0 ? ((midY - rect.top) / rect.height) * height - height / 2 : 0;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const factor = dist / pinchRef.current.dist;
        setZoom(prev => {
          const next = Math.max(0.6, Math.min(2.25, +(pinchRef.current.startZoom * factor).toFixed(2)));
          const ratio = next / prev;
          if (Math.abs(ratio - 1) > 0.001) {
            setPan(p => ({
              x: Math.max(-180, Math.min(180, Math.round(relX - (relX - p.x) * ratio))),
              y: Math.max(-180, Math.min(180, Math.round(relY - (relY - p.y) * ratio))),
            }));
          }
          return next;
        });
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
  const currentProjected = projected.nodes.find(n => n.name === location);
  const playerX = currentProjected ? currentProjected.px : MAP_WIDTH / 2;
  const playerY = currentProjected ? currentProjected.py : height / 2;

  const bearing = useCallback((node) => {
    const angle = Math.atan2(node.py - playerY, node.px - playerX);
    return ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  }, [playerX, playerY]);

  const getNodeMeta = useCallback((node) => {
    if (!node) return null;
    const keyLower = node.name.toLowerCase();
    const pathInfo = computeShortestPath(graph, location, node.name);
    const dangerNum = Math.max(1, Math.min(5, Number(node.danger) || 1));
    return {
      dangerNum,
      dangerLabel: DANGER_LABELS[dangerNum] || 'Guarded',
      hops: pathInfo.hops,
      npcs: [...(npcsByLocationMap.get(keyLower) || [])].slice(0, 4),
      quests: questsByLocation.get(keyLower) || [],
      hasClock: clocksByLocation.has(keyLower),
    };
  }, [graph, location, npcsByLocationMap, questsByLocation, clocksByLocation]);

  const occupied = projected.nodes.map(n => [n.px, n.py, 11, 11]);
  occupied.push([playerX, playerY + 3, Math.max(47, location.split(' (')[0].length * 3.6), 37]);
  const labels = new Map();
  const priority = n => n === selectedNode ? 3 : connectedSet.has(n.name) ? 2 : n.status === 'charted' ? 1 : 0;
  for (const n of [...projected.nodes].sort((a, b) => priority(b) - priority(a))) {
    if (n.name === location) continue;
    const half = 13 + Math.min(22, n.name.split(' (')[0].length) * 3.1;
    for (const [dx, dy] of [[0, -21], [0, 21], [half + 13, 0], [-half - 13, 0]]) {
      const x = Math.max(half, Math.min(420 - half, n.px + dx));
      const y = n.py + dy;
      if (y < 9 || y > height - 9 || occupied.some(([cx, cy, w, h]) =>
        Math.abs(cx - x) < w + half && Math.abs(cy - y) < h + 8)) continue;
      labels.set(n.name, { x: x - n.px, y: dy + 4 });
      occupied.push([x, y, half, 8]);
      break;
    }
  }

  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }); };
  const centerOnPlayer = () => {
    setPan({
      x: Math.max(-180, Math.min(180, (MAP_WIDTH / 2 - playerX) * zoom)),
      y: Math.max(-180, Math.min(180, (height / 2 - playerY) * zoom)),
    });
  };
  const fitAllNodes = () => {
    if (projected.nodes.length <= 1) { resetView(); return; }
    const xs = projected.nodes.map(n => n.px);
    const ys = projected.nodes.map(n => n.py);
    const spanX = Math.max(120, Math.max(...xs) - Math.min(...xs) + 90);
    const spanY = Math.max(120, Math.max(...ys) - Math.min(...ys) + 110);
    const nextZoom = Math.max(0.65, Math.min(1.65, +(Math.min(MAP_WIDTH / spanX, height / spanY)).toFixed(2)));
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
    setZoom(nextZoom);
    setPan({
      x: Math.max(-180, Math.min(180, Math.round((MAP_WIDTH / 2 - midX) * nextZoom))),
      y: Math.max(-180, Math.min(180, Math.round((height / 2 - midY) * nextZoom))),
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

  return {
    state, dispatch, worldMapArtSrc, wide, mapMode,
    setMapMode, pinFilter, setPinFilter, zoom, setZoom, pan, setSelectedName,
    hoveredName, setHoveredName, activePath, edgeKey, getNodeMeta,
    svgRef, dragRef, height, location, currentNodeMeta,
    kind, graph, projected, filteredNodes, connectedSet, selectedNode,
    npcsAtSelected, npcsByLocation, questsByLocation, questsAtSelected, clocksByLocation, clocksAtSelected, connectedFromSelected, title,
    chartedCount, rumoredCount, bearing, playerX, playerY,
    labels, resetView, centerOnPlayer, fitAllNodes, camTx,
    camTy, handlePointerDown, handlePointerMove, handlePointerUp, travelToNode, buildRoutePath,
  };
}

export { useAtlas };
