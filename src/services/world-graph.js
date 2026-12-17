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

function nextNodeCoords(nodes, anchorNode, newName) {
  const existing = Object.values(nodes);
  if (!anchorNode || existing.length === 0) return { x: 0, y: 0 };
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

export function projectGraphToViewport(graph, width, height, { focusLocation = '', zoom = 1, panX = 0, panY = 0, includeUnseen = false } = {}) {
  const allNodes = Object.values(graph?.nodes || {});
  const visibleNodes = includeUnseen
    ? allNodes
    : allNodes.filter(n => n.status !== 'unseen');
  if (visibleNodes.length === 0) return { nodes: [], edges: [] };

  const focus = visibleNodes.find(n => n.name === focusLocation)
    || visibleNodes.find(n => n.name === graph?.current)
    || visibleNodes[0];

  let maxDist = 1;
  for (const node of visibleNodes) {
    const dx = Math.abs(node.x - focus.x);
    const dy = Math.abs(node.y - focus.y);
    maxDist = Math.max(maxDist, dx, dy);
  }

  const padding = 64;
  const halfW = Math.max(40, width / 2 - padding);
  const halfH = Math.max(40, height / 2 - padding);
  const fitScale = visibleNodes.length === 1 ? 1 : Math.min(1.1, halfW / maxDist, halfH / maxDist);
  const scale = Math.max(0.32, fitScale * zoom);

  const projectedMap = {};
  const projectedNodes = visibleNodes.map(node => {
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

  return { nodes: projectedNodes, edges: projectedEdges };
}
