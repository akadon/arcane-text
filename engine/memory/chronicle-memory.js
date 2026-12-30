import { getConnectedLocations } from '../world/world-graph';
import { itemPromptLabel } from '../world/item-generator';
import { retrieveRelevantMemories } from './rag-index';

export function isVisibilityAllowed(tag = 'public') {
  return tag === 'public' || tag === 'player_known';
}

export function getNpcVisibilityTag(state = {}, name = '') {
  if (!name) return 'public';
  const needle = String(name).trim().toLowerCase();
  const visEntry = Object.entries(state.visibilityTags?.npcs || {})
    .find(([k]) => String(k).trim().toLowerCase() === needle);
  if (visEntry && visEntry[1]) return visEntry[1];
  const codexNpc = (state.codex?.npcs || []).find(n => String(n?.name || '').trim().toLowerCase() === needle);
  if (codexNpc?.visibility) return codexNpc.visibility;
  return 'public';
}

export function isNpcVisible(state = {}, name = '') {
  return isVisibilityAllowed(getNpcVisibilityTag(state, name));
}

export function filterVisibleItems(items = []) {
  return (items || []).filter(Boolean).map(i => itemPromptLabel(i));
}

export function filterVisibleSecrets(state = {}) {
  const blocked = [];
  for (const c of (state.curses || [])) {
    if (!c.removed && !c.revealed) {
      if (c.name) blocked.push(c.name);
      if (c.description) blocked.push(c.description);
    }
  }
  for (const [key, tag] of Object.entries(state.visibilityTags?.npcs || {})) {
    if (!isVisibilityAllowed(tag)) blocked.push(key);
  }
  for (const npc of (state.codex?.npcs || [])) {
    if (npc?.name && npc?.visibility && !isVisibilityAllowed(npc.visibility) && !blocked.includes(npc.name)) {
      blocked.push(npc.name);
    }
  }
  return blocked;
}

const cleanText = (text, max = 140) => String(text || '')
  .replace(/\[[^\]]+\]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

/**
 * Extract the best descriptive sentence from narration mentioning an entity name
 * so Codex entries and map tooltips populate automatically without extra LLM calls.
 */
export function extractEntityContext(narrative, entityName, fallback = '') {
  const source = String(narrative || '');
  const needle = String(entityName || '').trim().toLowerCase();
  if (!source || !needle) return fallback;

  const sentences = source
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => cleanText(s, 180))
    .filter(Boolean);

  const match = sentences.find(s => s.toLowerCase().includes(needle));
  if (match && match.length >= 12) return match.slice(0, 140);
  return fallback;
}

/**
 * Deterministic Tier-2 episodic & canon memory block injected into every GM turn
 * so long sessions never lose track of routes, NPCs, inventory, or decisions.
 */
export function buildChronicleMemory(state = {}, query = '', { compactForTurn = false } = {}) {
  const parts = [];
  const act = state.act || 1;
  const turn = state.turn || 0;
  const arc = state.campaignArc || {};
  const location = state.currentLocation || 'Unknown';

  if (arc.antagonistName) {
    parts.push(`Arc: Act ${act}/3, Turn ${turn}, Antagonist "${arc.antagonistName}" (Tension ${arc.tension || 0}/10)`);
  }

  const connected = getConnectedLocations(state.worldGraph, location);
  if (connected.length > 0) {
    parts.push(`Routes from ${location}: ${connected.slice(0, 5).join(', ')}`);
  }

  const knownPlaces = Object.values(state.worldGraph?.nodes || {})
    .filter(n => n.status !== 'unseen')
    .sort((a, b) => (b.lastTurn || 0) - (a.lastTurn || 0))
    .slice(0, 6)
    .map(n => n.name);
  if (knownPlaces.length > 1) {
    parts.push(`Visited places: ${knownPlaces.join(' -> ')}`);
  }

  const npcMem = state.npcMemory || {};
  const codexNpcs = Array.isArray(state.codex?.npcs) ? state.codex.npcs : [];
  const codexByLower = new Map(codexNpcs.filter(n => n?.name).map(n => [String(n.name).toLowerCase(), n]));
  const allNpcNames = new Set([
    ...Object.keys(npcMem),
    ...codexNpcs.filter(n => n?.name && (n.appearance || n.species || n.description)).map(n => n.name),
  ]);
  const npcSummaries = [...allNpcNames]
    .filter(name => isNpcVisible(state, name))
    .map(name => ({ name, mem: npcMem[name] || {}, codex: codexByLower.get(name.toLowerCase()) || null }))
    .sort((a, b) => (b.mem?.lastMet || 0) - (a.mem?.lastMet || 0))
    .slice(0, 8)
    .map(({ name, mem, codex }) => {
      const rel = mem.relationship || 0;
      const attitude = rel >= 4 ? 'trusted' : rel >= 1 ? 'warm' : rel <= -4 ? 'hostile' : rel <= -1 ? 'wary' : 'neutral';
      const visibleFacts = (mem.knowledgeAbout || []).filter(f => !/^secret:/i.test(String(f || '')));
      const fact = visibleFacts[visibleFacts.length - 1];
      const visualBits = [codex?.species, codex?.role, codex?.appearance || codex?.description]
        .map(v => cleanText(v, 95))
        .filter(Boolean)
        .join(', ');
      const detail = visualBits || (fact ? cleanText(fact, 80) : '');
      return `${name} [${attitude}${mem.location ? ` @ ${mem.location}` : ''}${detail ? `; ${cleanText(detail, 115)}` : ''}]`;
    });
  if (npcSummaries.length > 0) {
    parts.push(`NPC canon: ${npcSummaries.join(' | ')}`);
  }

  const ragHits = retrieveRelevantMemories(state, query, { limit: 4, visibleSecretCheck: isVisibilityAllowed });
  if (ragHits.length > 0) {
    parts.push(`Retrieved canon: ${ragHits.map(h => h.text).join(' | ')}`);
  }

  if (!compactForTurn) {
    const activeQuests = (state.quests?.active || []).map(q => q.title).filter(Boolean);
    const completedQuests = (state.quests?.completed || []).map(q => q.title).filter(Boolean);
    if (activeQuests.length > 0) parts.push(`Active quests: ${activeQuests.join('; ')}`);
    if (completedQuests.length > 0) parts.push(`Completed quests: ${completedQuests.slice(-3).join('; ')}`);

    const clocks = (state.worldClocks || []).filter(c => c.progress < c.max);
    if (clocks.length > 0) {
      parts.push(`World clocks: ${clocks.map(c => `${c.name} ${c.progress}/${c.max} (${c.location})`).join(' | ')}`);
    }

    if (state.combat?.active) {
      const foes = (state.combat.enemies || []).filter(e => !e.defeated && e.hp > 0).map(e => `${e.name} ${e.hp}/${e.maxHp} HP`).join(', ');
      const threat = state.combat.threatTrait
        ? `; Threat "${state.combat.threatTrait.name}" stage ${state.combat.threatStage || 0}/${state.combat.threatTrait.stages?.length || 3}`
        : '';
      parts.push(`Active encounter: ${foes || 'hostile threat'}${threat}`);
    }
  }

  const choices = (state.playerChoices || []).slice(-4).map(c => `"${cleanText(c.choice, 50)}" -> ${cleanText(c.consequence || 'unresolved', 50)}`);
  if (choices.length > 0) parts.push(`Past decisions: ${choices.join(' | ')}`);

  if (!compactForTurn) {
    const equipped = Object.values(state.equipment || {}).filter(Boolean).map(i => itemPromptLabel(i));
    const carried = (state.inventory || []).slice(0, 8).map(i => itemPromptLabel(i));
    parts.push(`True gear: equipped [${equipped.join(', ') || 'none'}], pack [${carried.join(', ') || 'empty'}]`);

    if (state.sessionRecap) {
      parts.push(`Earlier recap: ${cleanText(state.sessionRecap, 240)}`);
    }
  }

  return parts.join('\n');
}
