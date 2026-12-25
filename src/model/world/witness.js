// Pure structured witness-knowledge and NPC-agenda model helpers.
// Keeps npcMemory auditable so NPCs only speak on facts they actually witnessed or heard locally.

const VISIBLE_SOURCES = new Set(['witnessed', 'told_by_hero', 'rumor']);

export function recordWitnessedFact(npcMemory = {}, { npc = '', text = '', source = 'witnessed', turn = 0, location = '' } = {}) {
  const name = String(npc || '').trim();
  const clean = String(text || '').trim().slice(0, 180);
  if (!name || !clean) return npcMemory || {};
  const prev = npcMemory?.[name] || { relationship: 0, knowledgeAbout: [], facts: [], location: '', lastMet: turn };
  const prevFacts = Array.isArray(prev.facts) ? prev.facts : [];
  const exists = prevFacts.some(f => f && f.text === clean);
  const nextFacts = exists
    ? prevFacts
    : [...prevFacts.slice(-11), { text: clean, source: VISIBLE_SOURCES.has(source) ? source : 'witnessed', turn, location }];
  const prevAbout = Array.isArray(prev.knowledgeAbout) ? prev.knowledgeAbout : [];
  const nextAbout = prevAbout.includes(clean) ? prevAbout : [...prevAbout.slice(-11), clean];
  return {
    ...npcMemory,
    [name]: {
      ...prev,
      location: location || prev.location || '',
      lastMet: turn || prev.lastMet || 0,
      knowledgeAbout: nextAbout,
      facts: nextFacts,
    },
  };
}

export function updateNpcAgenda(npcMemory = {}, { npc = '', goal = '', limit = '', mood = '', turn = 0 } = {}) {
  const name = String(npc || '').trim();
  if (!name) return npcMemory || {};
  const prev = npcMemory?.[name] || { relationship: 0, knowledgeAbout: [], facts: [], location: '', lastMet: turn };
  const prevAgenda = prev.agenda || {};
  return {
    ...npcMemory,
    [name]: {
      ...prev,
      agenda: {
        goal: String(goal || prevAgenda.goal || '').slice(0, 120),
        limit: String(limit || prevAgenda.limit || '').slice(0, 120),
        mood: String(mood || prevAgenda.mood || 'neutral').slice(0, 40),
        updatedTurn: turn,
      },
    },
  };
}

export function getNpcVisibleFacts(npcMemory = {}, npc = '') {
  const entry = npcMemory?.[npc];
  if (!entry) return [];
  const facts = Array.isArray(entry.facts) ? entry.facts : [];
  return facts.filter(f => f && VISIBLE_SOURCES.has(f.source) && !/^secret:/i.test(String(f.text || '')));
}
