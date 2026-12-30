// Zero-VRAM hybrid BM25 + trigram retrieval engine for long-horizon chronicle memory (<10 ms).

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with',
  'from', 'into', 'this', 'that', 'is', 'are', 'was', 'were', 'be', 'you', 'your',
]);

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9' -]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP.has(w));
}

function trigrams(text) {
  const s = ` ${String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const out = new Set();
  for (let i = 0; i <= s.length - 3; i++) {
    out.add(s.slice(i, i + 3));
  }
  return out;
}

export function buildMemoryDocuments(state = {}, { visibleSecretCheck } = {}) {
  const docs = [];
  const currentTurn = state.turn || 0;
  const allowVisibility = visibleSecretCheck || ((tag = 'public') => tag === 'public' || tag === 'player_known');
  const npcTags = new Map();
  for (const npc of (state.codex?.npcs || [])) {
    if (npc?.name && npc.visibility) npcTags.set(String(npc.name).trim().toLowerCase(), npc.visibility);
  }
  for (const [name, tag] of Object.entries(state.visibilityTags?.npcs || {})) {
    const key = String(name).trim().toLowerCase();
    if (tag) npcTags.set(key, tag);
  }
  const npcTagFor = (name = '') => npcTags.get(String(name).trim().toLowerCase()) || 'public';

  for (const [name, mem] of Object.entries(state.npcMemory || {})) {
    const tag = npcTagFor(name);
    if (!allowVisibility(tag)) continue;
    const notes = (mem.knowledgeAbout || [])
      .filter(k => typeof k === 'string' && !/^secret:/i.test(k))
      .slice(-4)
      .join('; ');
    docs.push({
      id: `npc:${name}`,
      kind: 'npc',
      subject: name,
      text: `${name} (${mem.location || 'realm'}, affinity ${mem.relationship || 0})${notes ? `: ${notes}` : ''}`,
      turn: mem.lastMet ?? 0,
      importance: 2 + Math.min(3, Math.abs(mem.relationship || 0) / 3),
    });
  }

  for (const [name, grudge] of Object.entries(state.grudgeRegistry || {})) {
    const tag = npcTagFor(name);
    if (!allowVisibility(tag)) continue;
    const bits = [];
    if (grudge.scars?.length) bits.push(`scars: ${grudge.scars.join(', ')}`);
    if (grudge.counters?.length) bits.push(`counters: ${grudge.counters.join(', ')}`);
    docs.push({
      id: `grudge:${name}`,
      kind: 'grudge',
      subject: name,
      text: `${name} remembers clashes — ${bits.join('; ') || `affinity ${grudge.affinity}`}`,
      turn: grudge.lastTurn ?? currentTurn,
      importance: 3.5,
    });
  }

  for (const node of Object.values(state.worldGraph?.nodes || {})) {
    if (node.status === 'unseen') continue;
    docs.push({
      id: `loc:${node.name}`,
      kind: 'location',
      subject: node.name,
      text: `${node.name} (${node.subtitle || node.environment}, ${node.status}): ${node.summary || ''}`,
      turn: node.lastTurn ?? 0,
      importance: node.name === state.currentLocation ? 4 : node.status === 'charted' ? 2 : 1.5,
    });
  }

  for (const ev of (state.causalEvents || []).slice(-60)) {
    const tag = ev.visibility || 'public';
    const subjectTag = ev.subject ? npcTagFor(ev.subject) : 'public';
    if (!allowVisibility(tag) || !allowVisibility(subjectTag)) continue;
    docs.push({
      id: ev.id,
      kind: 'causal',
      subject: ev.subject,
      text: `T${ev.turn} @ ${ev.location}: ${ev.subject} ${ev.verb} ${ev.object || ''}`.trim(),
      turn: ev.turn ?? 0,
      importance: 3.2,
    });
  }

  for (const q of (state.quests?.active || [])) {
    docs.push({
      id: `quest:${q.title}`,
      kind: 'quest',
      subject: q.title,
      text: `Active quest: ${q.title}${q.description ? ` — ${q.description}` : ''}`,
      turn: currentTurn,
      importance: 3.5,
    });
  }

  for (const v of (state.vows || []).filter(vow => !vow.completed)) {
    docs.push({
      id: `vow:${v.id}`,
      kind: 'vow',
      subject: v.title,
      text: `Sworn Vow (${v.progress || 0}/10): ${v.title}`,
      turn: currentTurn,
      importance: 3.6,
    });
  }

  for (const offer of (state.worldOffers || []).filter(o => o && ['offered', 'accepted', 'declined'].includes(o.status)).slice(-8)) {
    docs.push({
      id: `offer:${offer.id}`,
      kind: 'offer',
      subject: offer.title,
      text: `Offer ${offer.title} [${offer.status}]${offer.payer ? ` from ${offer.payer}` : ''}${offer.terms ? `: ${offer.terms}` : ''}`,
      turn: offer.updatedTurn ?? currentTurn,
      importance: offer.status === 'accepted' ? 3.7 : 3.1,
    });
  }

  for (const clue of (state.pinnedClues || []).slice(0, 12)) {
    docs.push({
      id: `clue:${clue.id}`,
      kind: 'clue',
      subject: clue.location || 'Clue',
      text: `Pinned clue (D${clue.day || 1} @ ${clue.location || 'realm'}): ${clue.text}`,
      turn: clue.turn ?? currentTurn,
      importance: 3.8,
    });
  }

  return docs;
}

export function retrieveRelevantMemories(
  state = {},
  query = '',
  { limit = 8, visibleSecretCheck, includeSerendipity = false, serendipityMinAge = 5 } = {}
) {
  const docs = buildMemoryDocuments(state, { visibleSecretCheck });
  if (docs.length === 0) return [];

  const currentTurn = Math.max(1, state.turn || 1);
  const queryText = `${query || ''} ${state.currentLocation || ''}`.trim();
  const qTokens = tokenize(queryText);
  const qGrams = trigrams(queryText);

  const tokenizedDocs = docs.map(d => ({ ...d, tokens: tokenize(`${d.subject} ${d.text}`) }));
  const avgLen = Math.max(1, tokenizedDocs.reduce((s, d) => s + d.tokens.length, 0) / tokenizedDocs.length);
  const df = new Map();
  for (const d of tokenizedDocs) {
    for (const tok of new Set(d.tokens)) df.set(tok, (df.get(tok) || 0) + 1);
  }

  const N = tokenizedDocs.length;
  const k1 = 1.2;
  const b = 0.75;

  const scored = tokenizedDocs.map(d => {
    const tf = new Map();
    for (const tok of d.tokens) tf.set(tok, (tf.get(tok) || 0) + 1);

    let bm25 = 0;
    for (const qt of qTokens) {
      const f = tf.get(qt) || 0;
      if (!f) continue;
      const docFreq = df.get(qt) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (d.tokens.length / avgLen))));
    }

    const dGrams = trigrams(`${d.subject} ${d.text}`);
    let inter = 0;
    for (const g of qGrams) if (dGrams.has(g)) inter++;
    const trigramSim = qGrams.size > 0 ? inter / (qGrams.size + dGrams.size - inter + 1) : 0;

    const recency = 1 / (1 + Math.max(0, currentTurn - (d.turn || 0)) * 0.08);
    const score = (bm25 * 1.6) + (trigramSim * 3.0) + (recency * 0.9) + (d.importance * 0.35);
    return { ...d, score };
  });

  scored.sort((a, bDoc) => bDoc.score - a.score);
  if (!includeSerendipity || limit < 2 || scored.length <= limit) {
    return scored.slice(0, limit);
  }

  // HypaMemory serendipity slot (~10-15% of budget): reserve 1 slot for a high-salience older event
  const primaryCount = Math.max(1, limit - Math.max(1, Math.round(limit * 0.125)));
  const primary = scored.slice(0, primaryCount);
  const chosenIds = new Set(primary.map((d) => d.id));
  const olderPool = scored
    .slice(primaryCount)
    .filter((d) => !chosenIds.has(d.id) && (currentTurn - (d.turn || 0)) >= serendipityMinAge)
    .sort((a, bDoc) => (bDoc.importance - a.importance) || (a.turn - bDoc.turn));

  if (olderPool.length === 0) return scored.slice(0, limit);
  const serendipityCount = limit - primaryCount;
  const picks = olderPool.slice(0, serendipityCount).map((d) => ({ ...d, serendipity: true }));
  return [...primary, ...picks];
}
