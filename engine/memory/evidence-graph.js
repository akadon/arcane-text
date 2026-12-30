// Deterministic Evidence & Mystery Graph (zero LLM): links clues, NPCs, locations, offers & quests.

function tokensOf(text = '') {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 4 && !/^(that|this|with|from|into|have|were|been|about|there|their|would|could)$/.test(w)),
  );
}

export function buildEvidenceGraph(state = {}) {
  const nodes = [];
  const edges = [];

  for (const clue of (state.pinnedClues || [])) {
    if (!clue?.text) continue;
    nodes.push({ id: `clue:${clue.id}`, kind: 'clue', label: clue.text, tokens: tokensOf(clue.text), location: clue.location || '' });
  }
  for (const npc of (state.codex?.npcs || [])) {
    if (!npc?.name || npc.hidden || npc.visibility === 'hidden') continue;
    nodes.push({ id: `npc:${npc.name}`, kind: 'npc', label: npc.name, tokens: tokensOf(`${npc.name} ${npc.description || ''}`) });
  }
  for (const q of (state.quests?.active || [])) {
    if (!q?.title) continue;
    nodes.push({ id: `quest:${q.title}`, kind: 'quest', label: q.title, tokens: tokensOf(`${q.title} ${q.description || ''}`) });
  }
  for (const offer of (Array.isArray(state.worldOffers) ? state.worldOffers : Object.values(state.worldOffers || {}))) {
    if (!offer?.title) continue;
    nodes.push({ id: `offer:${offer.id || offer.title}`, kind: 'offer', label: offer.title, tokens: tokensOf(`${offer.title} ${offer.terms || ''}`) });
  }

  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      let overlap = 0;
      for (const tok of nodes[i].tokens) if (nodes[j].tokens.has(tok)) overlap += 1;
      const directNameLink = (nodes[i].kind === 'npc' && nodes[j].label.toLowerCase().includes(nodes[i].label.toLowerCase()))
        || (nodes[j].kind === 'npc' && nodes[i].label.toLowerCase().includes(nodes[j].label.toLowerCase()));
      if (overlap >= 2 || directNameLink) edges.push({ from: nodes[i].id, to: nodes[j].id, weight: Math.max(overlap, directNameLink ? 2 : 0) });
    }
  }
  return { nodes, edges };
}

export function queryEvidenceForSubject(state = {}, subject = '') {
  const q = String(subject || '').trim().toLowerCase();
  if (!q) return [];
  const graph = buildEvidenceGraph(state);
  const direct = graph.nodes.filter(n => n.label.toLowerCase().includes(q));
  const ids = new Set(direct.map(n => n.id));
  for (const e of graph.edges) {
    if (ids.has(e.from)) ids.add(e.to);
    if (ids.has(e.to)) ids.add(e.from);
  }
  return graph.nodes.filter(n => ids.has(n.id)).map(n => ({ id: n.id, kind: n.kind, label: n.label }));
}

export function findUnlinkedClueCluster(state = {}) {
  const graph = buildEvidenceGraph(state);
  const clues = graph.nodes.filter(n => n.kind === 'clue');
  const linkedClueIds = new Set();
  for (const e of graph.edges) {
    if (e.from.startsWith('clue:') && !e.to.startsWith('clue:')) linkedClueIds.add(e.from);
    if (e.to.startsWith('clue:') && !e.from.startsWith('clue:')) linkedClueIds.add(e.to);
  }
  const unlinked = clues.filter(c => !linkedClueIds.has(c.id)).map(c => c.label);
  return {
    totalClues: clues.length,
    unlinkedCount: unlinked.length,
    unlinked,
    needsPayoff: unlinked.length >= 3,
  };
}
