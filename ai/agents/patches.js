// Pure sanitizers transforming specialist agent outputs into bounded APPLY_AGENT_ENRICHMENT patches.
// Never emits HP, gold, XP, forced transformations, or unsolicited active quests.

import { isPlaceFragment } from '../../engine/extraction/narrative-parser.js';

const VALID_WEATHER = new Set(['clear', 'rain', 'storm', 'fog', 'snow', 'overcast']);

export function buildContinuityPatch(state, auditData, { turnNpcNamesAdded = [] } = {}) {
  if (!auditData || typeof auditData !== 'object') return null;
  const heroLower = String(state?.character?.name || '').trim().toLowerCase();
  const addedSet = new Set((turnNpcNamesAdded || []).map(n => String(n).trim().toLowerCase()).filter(Boolean));
  const existingNpcs = new Set((state?.codex?.npcs || []).map(n => String(n?.name || '').trim().toLowerCase()).filter(Boolean));

  const offers = (Array.isArray(auditData.offers) ? auditData.offers.slice(0, 4) : [])
    .filter(o => o?.title && ['heard', 'offered', 'accepted', 'declined', 'paid'].includes(o.status))
    .map(o => ({
      id: String(o.id || o.title).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40),
      title: String(o.title).trim().slice(0, 80),
      status: o.status,
      npc: String(o.npc || '').trim().slice(0, 60),
    }));

  const witnessFacts = (Array.isArray(auditData.witnessFacts) ? auditData.witnessFacts.slice(0, 6) : [])
    .filter(w => w?.npc && w?.fact && w.npc.trim().toLowerCase() !== heroLower && !isPlaceFragment(w.npc))
    .map(w => ({ npc: String(w.npc).trim().slice(0, 60), fact: String(w.fact).trim().slice(0, 180), agenda: String(w.agenda || '').trim().slice(0, 140) }));

  const verifiedNpcs = (Array.isArray(auditData.verifiedNpcs) ? auditData.verifiedNpcs.slice(0, 4) : [])
    .filter(n => {
      const name = String(n?.name || '').trim();
      const key = name.toLowerCase();
      return name.length >= 3 && key !== heroLower && !existingNpcs.has(key) && !isPlaceFragment(name);
    })
    .map(n => ({ name: String(n.name).trim().slice(0, 60), description: String(n.description || `Met near ${state?.currentLocation || 'here'}`).trim().slice(0, 180) }));

  const sceneryRejects = (Array.isArray(auditData.sceneryRejects) ? auditData.sceneryRejects.slice(0, 6) : [])
    .map(n => String(n || '').trim())
    .filter(clean => clean && addedSet.has(clean.toLowerCase()));

  let canonRule = null;
  if (auditData.canonRule?.key && auditData.canonRule?.rule) {
    const key = String(auditData.canonRule.key).trim().slice(0, 48);
    const rule = String(auditData.canonRule.rule).trim().slice(0, 200);
    if (key && rule && !state?.establishedRules?.[key]) canonRule = { key, rule };
  }

  if (!offers.length && !witnessFacts.length && !verifiedNpcs.length && !sceneryRejects.length && !canonRule) return null;
  return { offers, witnessFacts, verifiedNpcs, sceneryRejects, canonRule };
}

export function buildRelationshipPatch(state, relData) {
  if (!relData || typeof relData !== 'object') return null;
  const heroLower = String(state?.character?.name || '').trim().toLowerCase();
  const validNpc = (name) => {
    const s = String(name || '').trim();
    return s && s.toLowerCase() !== heroLower && !isPlaceFragment(s);
  };
  const relationshipDeltas = (Array.isArray(relData.deltas) ? relData.deltas.slice(0, 4) : [])
    .filter(d => validNpc(d?.npc) && Number(d?.delta))
    .map(d => ({ npc: String(d.npc).trim().slice(0, 60), delta: Math.max(-2, Math.min(2, Math.round(Number(d.delta)))) }));
  const npcRefusals = (Array.isArray(relData.refusals) ? relData.refusals.slice(0, 3) : [])
    .filter(r => validNpc(r?.npc) && r?.topic)
    .map(r => ({ npc: String(r.npc).trim().slice(0, 60), topic: String(r.topic).trim().slice(0, 80), reason: String(r.reason || '').slice(0, 140), requiredLeverage: String(r.requiredLeverage || '').slice(0, 100) }));
  const clearedRefusals = (Array.isArray(relData.clearedRefusals) ? relData.clearedRefusals.slice(0, 3) : [])
    .filter(r => validNpc(r?.npc) && r?.topic)
    .map(r => ({ npc: String(r.npc).trim().slice(0, 60), topic: String(r.topic).trim().slice(0, 80) }));
  const npcVoices = (Array.isArray(relData.voices) ? relData.voices.slice(0, 4) : [])
    .filter(v => validNpc(v?.npc) && (v?.tone || v?.mannerisms))
    .map(v => ({ npc: String(v.npc).trim().slice(0, 60), tone: String(v.tone || 'neutral').slice(0, 40), mannerisms: String(v.mannerisms || '').slice(0, 100) }));
  if (!relationshipDeltas.length && !npcRefusals.length && !clearedRefusals.length && !npcVoices.length) return null;
  return { relationshipDeltas, npcRefusals, clearedRefusals, npcVoices };
}

export function buildBodyIdentityPatch(bodyData) {
  if (!bodyData || typeof bodyData !== 'object') return null;
  const storyBody = ['feral', 'upright'].includes(bodyData.storyBody) ? bodyData.storyBody : null;
  const visualCue = String(bodyData.visualCue || '').trim().slice(0, 100);
  if (!storyBody && !visualCue) return null;
  return { bodyPatch: { storyBody, visualCue } };
}

export function buildCartographerPatch(cartData) {
  if (!cartData || typeof cartData !== 'object') return null;
  const currentSummary = String(cartData.currentSummary || '').trim().slice(0, 180);
  const rumoredLocations = (Array.isArray(cartData.rumoredLocations) ? cartData.rumoredLocations.slice(0, 3) : [])
    .filter(r => r?.name && String(r.name).trim().length >= 3 && !isPlaceFragment(r.name))
    .map(r => ({
      name: String(r.name).trim().slice(0, 60),
      environment: ['town', 'world', 'cave', 'scifi'].includes(r.environment) ? r.environment : null,
      summary: String(r.summary || '').trim().slice(0, 160),
    }));
  if (!currentSummary && !rumoredLocations.length) return null;
  return { cartographer: { currentSummary, rumoredLocations } };
}

export function buildLootAuditPatch(state, lootData, { turnItemsAdded = [] } = {}) {
  if (!lootData || typeof lootData !== 'object') return null;
  const addedByName = new Map((turnItemsAdded || []).filter(i => i?.id && i?.name).map(i => [i.name.toLowerCase(), i.id]));
  const spuriousItemIds = (Array.isArray(lootData.spuriousItemNames) ? lootData.spuriousItemNames : [])
    .map(n => addedByName.get(String(n || '').trim().toLowerCase()))
    .filter(Boolean);
  const consumedNames = new Set((Array.isArray(lootData.consumedItemNames) ? lootData.consumedItemNames : []).map(n => String(n || '').trim().toLowerCase()));
  const consumedItemIds = (state?.inventory || [])
    .filter(i => i?.id && !i.equipped && !i.curse && i.identified !== false
      && (i.type === 'consumable' || i.consumable || /potion|elixir|scroll|ration|torch|vial/i.test(i.name || ''))
      && consumedNames.has(String(i.name || '').toLowerCase()))
    .slice(0, 1)
    .map(i => i.id);
  if (!spuriousItemIds.length && !consumedItemIds.length) return null;
  return { lootAudit: { spuriousItemIds, consumedItemIds } };
}

export function buildQuestDetectivePatch(state, data) {
  if (!data || typeof data !== 'object') return null;
  const activeTitles = new Set((state?.quests?.active || []).map(q => String(q?.title || '').toLowerCase()));
  const completedObjectives = (Array.isArray(data.completedObjectives) ? data.completedObjectives.slice(0, 3) : [])
    .filter(o => o?.questTitle && o?.objectiveText && activeTitles.has(String(o.questTitle).toLowerCase()))
    .map(o => ({ questTitle: String(o.questTitle).trim(), objectiveText: String(o.objectiveText).trim().slice(0, 140) }));

  let newClue = null;
  const clueText = String(data.newClue?.text || '').trim().slice(0, 180);
  if (clueText && clueText.length >= 6) {
    const exists = (state?.pinnedClues || []).some(c => String(c?.text || '').toLowerCase() === clueText.toLowerCase());
    if (!exists) {
      newClue = {
        text: clueText,
        speaker: String(data.newClue?.speaker || '').trim().slice(0, 50),
      };
    }
  }
  if (!completedObjectives.length && !newClue) return null;
  return { questProgress: { completedObjectives, newClue } };
}

export function buildAtmospherePatch(data) {
  if (!data || typeof data !== 'object') return null;
  const w = String(data.weatherHint || '').trim().toLowerCase();
  const weather = VALID_WEATHER.has(w) ? w : null;
  if (!weather) return null;
  return { atmosphere: { weather } };
}

export function buildCompanionPatch(data) {
  if (!data?.companion) return null;
  const bondDelta = Math.max(-1, Math.min(1, Math.round(Number(data.bondDelta) || 0)));
  const note = String(data.reactionHint || data.brief || '').trim().slice(0, 120);
  if (!bondDelta && !note) return null;
  return { companionUpdate: { name: String(data.companion).trim(), bondDelta, note } };
}

export function buildFactionDiplomatPatch(state, data) {
  if (!data || typeof data !== 'object' || !Array.isArray(state?.factions)) return null;
  const known = new Map(state.factions.filter(f => f?.name).map(f => [f.name.toLowerCase(), f.name]));
  const factionDeltas = (Array.isArray(data.standingDeltas) ? data.standingDeltas.slice(0, 4) : [])
    .filter(d => d?.faction && known.has(String(d.faction).trim().toLowerCase()) && Number(d?.delta))
    .map(d => ({
      faction: known.get(String(d.faction).trim().toLowerCase()),
      delta: Math.max(-1, Math.min(1, Math.round(Number(d.delta)))),
      reason: String(d.reason || '').trim().slice(0, 120),
    }));
  if (!factionDeltas.length) return null;
  return { factionDeltas };
}

export function buildPersonaAgendaPatch(personas = []) {
  const list = (Array.isArray(personas) ? personas : [])
    .filter(p => p?.npc && typeof p.updatedAgenda === 'string' && p.updatedAgenda.trim().length >= 3)
    .slice(0, 4)
    .map(p => ({ npc: String(p.npc).trim().slice(0, 60), agenda: String(p.updatedAgenda).trim().slice(0, 140) }));
  if (!list.length) return null;
  return { personaAgendas: list };
}

export function buildExtractionVerifierPatch(state, data, { turnNpcNamesAdded = [] } = {}) {
  if (!data || typeof data !== 'object') return null;
  const heroLower = String(state?.character?.name || '').trim().toLowerCase();
  const addedSet = new Set((turnNpcNamesAdded || []).map(n => String(n).trim().toLowerCase()).filter(Boolean));
  const existingNpcs = new Set((state?.codex?.npcs || []).map(n => String(n?.name || '').trim().toLowerCase()).filter(Boolean));

  const verifiedNpcs = (Array.isArray(data.verifiedNpcs) ? data.verifiedNpcs.slice(0, 4) : [])
    .filter(n => {
      const name = String(n?.name || '').trim();
      const key = name.toLowerCase();
      return name.length >= 3 && key !== heroLower && !existingNpcs.has(key) && !isPlaceFragment(name);
    })
    .map(n => ({ name: String(n.name).trim().slice(0, 60), description: String(n.description || `Met near ${state?.currentLocation || 'here'}`).trim().slice(0, 180) }));

  const sceneryRejects = (Array.isArray(data.rejectNames) ? data.rejectNames.slice(0, 6) : [])
    .map(n => String(n || '').trim())
    .filter(clean => clean && addedSet.has(clean.toLowerCase()));

  if (!verifiedNpcs.length && !sceneryRejects.length) return null;
  return { verifiedNpcs, sceneryRejects };
}
