import { isNpcVisible, buildChronicleMemory } from '../memory/chronicle-memory';
import { itemPromptLabel } from '../world/item-generator';
import { summarizeOffersForPrompt } from '../world/society/offers.js';

/**
 * Visibility-safe structured campaign recap refreshed after every commit.
 * Records active objectives, vows, clues, NPC refusals, and identified gear without leaking hidden secrets.
 */
export function buildStructuredRecap(state = {}) {
  const parts = [];
  const loc = state.currentLocation || 'Aurelia Crossing';
  parts.push(`Day ${state.day || 1} (${state.timeOfDay || 'morning'}) at ${loc}.`);

  const activeLeads = (state.quests?.active || []).slice(0, 3).map(q => {
    const open = (q.objectives || []).find(o => !o.done)?.text;
    return open ? `${q.title} (${open})` : q.title;
  });
  if (activeLeads.length > 0) parts.push(`Open leads: ${activeLeads.join('; ')}.`);

  const vows = (state.vows || []).filter(v => !v.completed).slice(0, 2).map(v => `${v.title} ${v.progress}/${v.max || 10}`);
  if (vows.length > 0) parts.push(`Promises: ${vows.join('; ')}.`);

  const offersLine = summarizeOffersForPrompt(state.worldOffers);
  if (offersLine) parts.push(`Offers: ${offersLine}.`);

  const clues = (state.pinnedClues || []).slice(0, 2).map(c => c.text.slice(0, 70));
  if (clues.length > 0) parts.push(`Pinned clues: ${clues.join(' | ')}.`);

  const refusals = Object.values(state.npcRefusals || {})
    .filter(r => r?.npc && isNpcVisible(state, r.npc))
    .slice(-3)
    .map(r => `${r.npc} refused ${r.topic}${r.requiredLeverage ? ` (needs ${r.requiredLeverage})` : ''}`);
  if (refusals.length > 0) parts.push(`Refusals: ${refusals.join('; ')}.`);

  const knownNpcs = Object.entries(state.npcMemory || {})
    .filter(([name]) => isNpcVisible(state, name))
    .slice(-4)
    .map(([name, mem]) => `${name}${mem.relationship ? ` (${mem.relationship > 0 ? '+' : ''}${mem.relationship})` : ''}`);
  if (knownNpcs.length > 0) parts.push(`Contacts: ${knownNpcs.join(', ')}.`);

  const owned = [
    ...Object.values(state.equipment || {}),
    ...(state.inventory || []),
  ].filter(Boolean).slice(0, 6).map(i => itemPromptLabel(i));
  if (owned.length > 0) parts.push(`Carried: ${owned.join(', ')}.`);

  const mem = buildChronicleMemory(state);
  if (mem) parts.push(mem.slice(0, 240));

  return parts.join(' ').slice(0, 900);
}
