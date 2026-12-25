function hashText(text) {
  let hash = 2166136261;
  for (const ch of String(text || '')) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim();
}

function validPlace(name) {
  const clean = cleanName(name);
  return clean && clean.toLowerCase() !== 'unknown' ? clean : '';
}

export function inferEnvironment(location = '', fallback = null) {
  if (/^(quarry|ridge|forest|valley|marsh|prairie|meadow|woods|hills)\b/i.test(location)) return 'world';
  if (fallback) return fallback;
  const text = String(location || '').toLowerCase();
  if (/helios|arcology|cyber|neon|spire|sector|synth|magitek|station|orbital|reactor|chrome/.test(text)) return 'scifi';
  if (/cave|cavern|dungeon|mine|tunnel|underworld|crypt|tomb|vault|depths|catacomb|sewer/.test(text)) return 'cave';
  if (/town|city|market|square|tavern|temple|shop|street|castle|keep|fortress|village|port|harbor|inn|district|manor|crossing|plaza|guild/.test(text)) return 'town';
  return 'world';
}

export function emptyWorldGraph(startLocation = '', environment = null) {
  const start = validPlace(startLocation);
  if (!start) return { nodes: {}, edges: [], current: '' };
  return {
    current: start,
    nodes: {
      [start]: {
        name: start,
        environment: inferEnvironment(start, environment),
        status: 'charted',
        danger: 1,
        x: 0,
        y: 0,
        visitedCount: 1,
        firstTurn: 0,
        lastTurn: 0,
        summary: 'Where your journey began.',
      },
    },
    edges: [],
  };
}

function namedPosition(existing, newName) {
  // Generated names sometimes include an explicit bearing relative to a known city.
  const bearing = newName.match(/\b(north|south|east|west) of ([^,)]+)/i);
  if (bearing) {
    const origin = existing.find(n => n.name.toLowerCase() === bearing[2].trim().toLowerCase());
    if (origin) {
      const [dx,dy] = { north:[0,-1], south:[0,1], west:[-1,0], east:[1,0] }[bearing[1].toLowerCase()];
      return { x: origin.x + 98 * dx, y: origin.y + 98 * dy };
    }
  }
  return null;
}

function nextNodeCoords(nodes, anchorNode, newName) {
  const existing = Object.values(nodes);
  if (!anchorNode || existing.length === 0) return { x: 0, y: 0 };
  const position = namedPosition(existing, newName);
  if (position) return position;
  const baseHash = hashText(newName);
  const step = existing.length;
  const angle = ((baseHash % 360) * (Math.PI / 180)) + step * 2.39996;
  const dist = 95 + (baseHash % 40);
  let x = anchorNode.x + Math.cos(angle) * dist;
  let y = anchorNode.y + Math.sin(angle) * dist;

  for (let attempt = 0; attempt < 8; attempt++) {
    const tooClose = existing.some(node => Math.hypot(node.x - x, node.y - y) < 62);
    if (!tooClose) break;
    const nudgeAngle = angle + (attempt + 1) * 0.72;
    const nudgeDist = dist + (attempt + 1) * 30;
    x = anchorNode.x + Math.cos(nudgeAngle) * nudgeDist;
    y = anchorNode.y + Math.sin(nudgeAngle) * nudgeDist;
  }
  return { x: Math.round(x), y: Math.round(y) };
}

export function recordLocationVisit(graph, fromLocation, toLocation, { turn = 0, environment = null, summary = '' } = {}) {
  const base = graph && typeof graph === 'object' && graph.nodes ? graph : emptyWorldGraph();
  const to = validPlace(toLocation);
  const from = validPlace(fromLocation || base.current);
  if (!to) return base;

  const nodes = { ...base.nodes };
  const edges = Array.isArray(base.edges) ? [...base.edges] : [];

  if (from && !nodes[from]) {
    const anchor = nodes[base.current] || Object.values(nodes)[0] || null;
    const coords = nextNodeCoords(nodes, anchor, from);
    nodes[from] = {
      name: from,
      environment: inferEnvironment(from),
      status: 'charted',
      danger: 1,
      x: coords.x,
      y: coords.y,
      visitedCount: 1,
      firstTurn: Math.max(0, turn - 1),
      lastTurn: Math.max(0, turn - 1),
      summary: '',
    };
  }

  const prevNode = nodes[to];
  if (prevNode) {
    nodes[to] = {
      ...prevNode,
      status: 'charted',
      environment: environment || prevNode.environment || inferEnvironment(to),
      visitedCount: (prevNode.visitedCount || 0) + (from && from !== to ? 1 : prevNode.visitedCount ? 0 : 1),
      firstTurn: prevNode.firstTurn ?? turn,
      lastTurn: Math.max(prevNode.lastTurn || 0, turn),
      summary: summary && (!prevNode.summary || prevNode.summary === 'Discovered during your travels.') ? summary : prevNode.summary,
    };
  } else {
    const anchor = (from && nodes[from]) || nodes[base.current] || Object.values(nodes)[0] || null;
    const coords = nextNodeCoords(nodes, anchor, to);
    nodes[to] = {
      name: to,
      environment: inferEnvironment(to, environment),
      status: 'charted',
      danger: 2,
      x: coords.x,
      y: coords.y,
      visitedCount: 1,
      firstTurn: turn,
      lastTurn: turn,
      summary: summary || 'Discovered during your travels.',
    };
  }

  if (from && from !== to) {
    const exists = edges.some(e =>
      (e.from === from && e.to === to) || (e.from === to && e.to === from)
    );
    if (!exists) {
      edges.push({ from, to, turn });
    }
  }

  return {
    ...base,
    current: to,
    nodes,
    edges: edges.slice(-100),
  };
}

export function revealAtlasNode(graph, nodeName, { summary = '', environment = null } = {}) {
  const base = graph && typeof graph === 'object' && graph.nodes ? graph : emptyWorldGraph();
  const target = validPlace(nodeName);
  if (!target) return base;
  const nodes = { ...base.nodes };
  const edges = Array.isArray(base.edges) ? [...base.edges] : [];

  if (nodes[target]) {
    if (nodes[target].status === 'charted') return base;
    nodes[target] = {
      ...nodes[target],
      status: 'rumored',
      summary: summary || nodes[target].summary,
    };
  } else {
    const anchor = nodes[base.current] || Object.values(nodes)[0] || null;
    const coords = nextNodeCoords(nodes, anchor, target);
    nodes[target] = {
      name: target,
      environment: inferEnvironment(target, environment),
      status: 'rumored',
      danger: 2,
      x: coords.x,
      y: coords.y,
      visitedCount: 0,
      firstTurn: null,
      lastTurn: null,
      summary: summary || 'Mentioned in rumors along the road.',
    };
    if (base.current && base.current !== target) {
      edges.push({ from: base.current, to: target, turn: 0 });
    }
  }
  return { ...base, nodes, edges: edges.slice(-100) };
}

export function getConnectedLocations(graph, location) {
  const target = validPlace(location);
  if (!target || !graph?.edges) return [];
  const connected = new Set();
  for (const edge of graph.edges) {
    if (edge.from === target) connected.add(edge.to);
    else if (edge.to === target) connected.add(edge.from);
  }
  return [...connected];
}

export function getPointcrawlRoutes(graph, from, to) {
  const destNode = graph?.nodes?.[to] || {};
  const danger = destNode.danger || 2;
  const scifi = destNode.environment === 'scifi';
  if (scifi) {
    return [
      { id: 'rift_rail', label: 'Rift Transit Gate (Safe)', goldCost: Math.max(3, danger * 2), risk: 'low', days: 1, note: 'Patrolled magitek checkpoint; toll fee' },
      { id: 'under_conduit', label: 'Maintenance Conduit (Free)', goldCost: 0, risk: 'high', days: 1, note: 'Free smuggling tunnel; hex/drone ambush risk' },
    ];
  }
  return [
    { id: 'high_road', label: "King's Patrol Road (Safe)", goldCost: danger >= 3 ? 4 : 2, risk: 'low', days: 1, note: 'Guarded caravan road; small Vanguard toll' },
    { id: 'wild_trail', label: 'Backcountry Shortcut (Free)', goldCost: 0, risk: 'high', days: 1, note: 'No toll; raises Hazard Die encounter & shrine odds' },
  ];
}

export function rollOverloadedHazardDie(random = Math.random) {
  const d6 = Math.floor(random() * 6) + 1;
  const table = {
    1: { kind: 'encounter', text: 'Hazard Die (1): A wandering threat or ambush intercepts the road!' },
    2: { kind: 'omen', text: 'Hazard Die (2): Fresh spoor or distant arcane flares warn of an apex threat ahead.' },
    3: { kind: 'weather', text: 'Hazard Die (3): Sudden weather/visibility shift slows movement along the route.' },
    4: { kind: 'supply', text: 'Hazard Die (4): Rough footing burns 1 extra Ration or Torch along the way.' },
    5: { kind: 'patrol', text: 'Hazard Die (5): You cross paths with a regional patrol or rumor-carrying traveler.' },
    6: { kind: 'discovery', text: 'Hazard Die (6): You spot a hidden cache, shrine shortcut, or unmarked supply stash!' },
  };
  return { roll: d6, ...table[d6] };
}

// Fixed realm coordinate frame so discovering/revealing new Atlas nodes NEVER shifts known landmarks (§5).
const STABLE_WORLD_HALF_X = 255;
const STABLE_WORLD_HALF_Y = 210;

export function projectGraphToViewport(graph, width, height, { focusLocation = '', zoom = 1, panX = 0, panY = 0, includeUnseen = false } = {}) {
  const allNodes = Object.values(graph?.nodes || {});
  const visibleNodes = includeUnseen
    ? allNodes
    : allNodes.filter(n => n.status !== 'unseen');
  if (visibleNodes.length === 0) return { nodes: [], edges: [] };

  const padding = 52;
  const halfW = Math.max(40, width / 2 - padding);
  const halfH = Math.max(40, height / 2 - padding);

  // Use a fixed origin (0,0) and fixed world half-spans whenever multiple realm nodes exist
  // so Aurelia Crossing and every charted site keep invariant world coordinates across discoveries.
  const hasHubOrigin = Boolean(graph?.nodes?.['Aurelia Crossing']) || allNodes.length > 1;
  const focus = hasHubOrigin
    ? { x: 0, y: 0 }
    : (visibleNodes.find(n => n.name === focusLocation) || visibleNodes[0]);

  const fitScale = hasHubOrigin
    ? Math.min(1.0, halfW / STABLE_WORLD_HALF_X, halfH / STABLE_WORLD_HALF_Y)
    : 1;
  const scale = Math.max(0.32, fitScale * zoom);

  const projectedMap = {};
  const projectedNodes = visibleNodes.map(original => {
    // Relocate legacy pins whose written directions predate bearing-aware placement.
    const node = { ...original, ...namedPosition(allNodes, original.name) };
    const px = width / 2 + (node.x - focus.x) * scale + panX;
    const py = height / 2 + (node.y - focus.y) * scale + panY;
    const entry = { ...node, px, py };
    projectedMap[node.name] = entry;
    return entry;
  });

  const projectedEdges = (graph?.edges || [])
    .map(edge => {
      const a = projectedMap[edge.from];
      const b = projectedMap[edge.to];
      if (!a || !b) return null;
      return { ...edge, x1: a.px, y1: a.py, x2: b.px, y2: b.py };
    })
    .filter(Boolean);

  return { nodes: projectedNodes, edges: projectedEdges, scale };
}
