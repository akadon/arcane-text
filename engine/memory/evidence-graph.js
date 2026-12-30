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

// --- Bi-Temporal Fact Windows & Verbatim Source-Anchors (v3.0) ---

export function recordBiTemporalFact(facts = [], entry = {}) {
  const list = Array.isArray(facts) ? facts.slice() : [];
  const subject = String(entry.subject || '').trim();
  const predicate = String(entry.predicate || 'state').trim();
  const object = String(entry.object || '').trim();
  if (!subject || !object) return list;
  const turn = Math.max(0, Math.round(Number(entry.turn ?? entry.validAtTurn) || 0));
  const id = String(entry.id || `btf_${turn}_${subject.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${list.length}`);
  const witnesses = Array.isArray(entry.witnesses) ? entry.witnesses.map(w => String(w).trim()).filter(Boolean) : [];
  list.push({
    id,
    subject,
    predicate,
    object,
    sourceQuote: String(entry.sourceQuote || '').trim().slice(0, 220),
    turnId: turn,
    validAtTurn: turn,
    invalidAtTurn: null,
    learnedAtTurn: Number.isFinite(Number(entry.learnedAtTurn)) ? Number(entry.learnedAtTurn) : turn,
    supersededAtTurn: null,
    witnesses,
    location: String(entry.location || '').trim(),
  });
  return list.slice(-200);
}

export function invalidateBiTemporalFact(facts = [], idOrPredicate = '', turn = 0, reason = '') {
  const list = Array.isArray(facts) ? facts.slice() : [];
  const atTurn = Math.max(0, Math.round(Number(turn) || 0));
  return list.map(f => {
    if (!f || f.invalidAtTurn !== null) return f;
    if (f.id === idOrPredicate || `${f.subject}:${f.predicate}`.toLowerCase() === String(idOrPredicate).toLowerCase()) {
      return { ...f, invalidAtTurn: atTurn, invalidReason: String(reason || '').slice(0, 120) };
    }
    return f;
  });
}

export function queryEvidenceAtTurn(state = {}, targetTurn = 0) {
  const t = Math.max(0, Math.round(Number(targetTurn) || 0));
  return (state.biTemporalFacts || []).filter(f => (
    f && f.validAtTurn <= t && (f.invalidAtTurn === null || f.invalidAtTurn > t)
  ));
}

export function queryWitnessBelief(state = {}, npcName = '', subject = '') {
  const who = String(npcName || '').trim().toLowerCase();
  const subj = String(subject || '').trim().toLowerCase();
  if (!who) return [];
  const facts = (state.biTemporalFacts || []).filter(f => {
    if (!f) return false;
    const witnessed = (f.witnesses || []).some(w => w.toLowerCase() === who);
    if (!witnessed) return false;
    if (subj && !`${f.subject} ${f.object}`.toLowerCase().includes(subj)) return false;
    return f.supersededAtTurn === null;
  });
  return facts.map(f => ({
    ...f,
    stillTrueInWorld: f.invalidAtTurn === null,
    mistakenBelief: f.invalidAtTurn !== null,
  }));
}

export function querySceneSubgraph(state = {}, location = '') {
  const loc = String(location || state.currentLocation || '').trim().toLowerCase();
  const graph = buildEvidenceGraph(state);
  const matching = graph.nodes.filter(n => !loc || String(n.location || n.label || '').toLowerCase().includes(loc));
  const ids = new Set(matching.map(n => n.id));
  for (const e of graph.edges) {
    if (ids.has(e.from)) ids.add(e.to);
    if (ids.has(e.to)) ids.add(e.from);
  }
  return {
    location: location || state.currentLocation || '',
    nodes: graph.nodes.filter(n => ids.has(n.id)).map(n => ({ id: n.id, kind: n.kind, label: n.label })),
    edges: graph.edges.filter(e => ids.has(e.from) && ids.has(e.to)),
  };
}
