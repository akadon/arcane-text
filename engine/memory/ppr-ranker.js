// Pure-JS HippoRAG 2 Personalized PageRank (PPR) over campaign Evidence Graph nodes.
// Delivers zero-database multi-hop associative recall across NPCs, clues, quests, offers, and locations.

import { buildEvidenceGraph } from './evidence-graph.js';

export function rankNodesWithPPR(graph = { nodes: [], edges: [] }, seedIds = [], { alpha = 0.85, iterations = 15 } = {}) {
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  if (!nodes.length) return [];
  const seeds = new Set((Array.isArray(seedIds) ? seedIds : []).filter(Boolean));
  const seedList = nodes.filter(n => seeds.has(n.id)).map(n => n.id);
  if (!seedList.length) return nodes.map(n => ({ id: n.id, kind: n.kind, label: n.label, score: 0 }));

  const adj = new Map();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of (graph.edges || [])) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    const w = Math.max(1, Number(e.weight) || 1);
    adj.get(e.from).push({ to: e.to, w });
    adj.get(e.to).push({ to: e.from, w });
  }

  const teleport = new Map();
  const seedWeight = 1 / seedList.length;
  for (const id of seedList) teleport.set(id, seedWeight);

  let scores = new Map();
  for (const n of nodes) scores.set(n.id, teleport.get(n.id) || 0);

  for (let iter = 0; iter < iterations; iter += 1) {
    const next = new Map();
    for (const n of nodes) next.set(n.id, (1 - alpha) * (teleport.get(n.id) || 0));

    let danglingMass = 0;
    for (const n of nodes) {
      const s = scores.get(n.id) || 0;
      const neighbors = adj.get(n.id) || [];
      const totalW = neighbors.reduce((sum, nb) => sum + nb.w, 0);
      if (totalW <= 0) {
        danglingMass += s;
        continue;
      }
      for (const nb of neighbors) {
        next.set(nb.to, (next.get(nb.to) || 0) + alpha * s * (nb.w / totalW));
      }
    }
    if (danglingMass > 0) {
      for (const id of seedList) {
        next.set(id, (next.get(id) || 0) + alpha * danglingMass * seedWeight);
      }
    }
    scores = next;
  }

  return nodes
    .map(n => ({ id: n.id, kind: n.kind, label: n.label, score: Number((scores.get(n.id) || 0).toFixed(5)) }))
    .sort((a, b) => b.score - a.score);
}

export function queryAssociativeMemories(state = {}, queryText = '', topK = 6) {
  const q = String(queryText || '').toLowerCase();
  const graph = buildEvidenceGraph(state);
  if (!graph.nodes.length) return [];
  const qTokens = q.replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 3);
  const seedIds = graph.nodes
    .filter(n => qTokens.some(tok => n.label.toLowerCase().includes(tok)))
    .map(n => n.id);
  const effectiveSeeds = seedIds.length ? seedIds : [graph.nodes[0].id];
  const muted = new Set((state.memoryRadarMuted || []).map(String));
  return rankNodesWithPPR(graph, effectiveSeeds)
    .filter(item => !muted.has(item.id) && item.score > 0)
    .slice(0, topK);
}
