// Pure state enrichment reducer helper for Specialist Multi-Agent Council outputs.
// Never imports React/UI. Never mutates HP, gold, XP, combat, or forced hero transformations.

import { upsertOffer } from '../world/society/offers.js';
import { revealAtlasNode } from '../world/world-graph.js';

export function applyAgentEnrichment(state, patch = {}) {
  if (!patch || typeof patch !== 'object') return state;
  let next = state;

  if (Array.isArray(patch.offers) && patch.offers.length) {
    let worldOffers = next.worldOffers || {};
    for (const offer of patch.offers) {
      worldOffers = upsertOffer(worldOffers, offer, next.turn || 0);
    }
    next = { ...next, worldOffers };
  }

  if (Array.isArray(patch.witnessFacts) && patch.witnessFacts.length) {
    const npcMemory = { ...(next.npcMemory || {}) };
    for (const w of patch.witnessFacts) {
      const prev = npcMemory[w.npc] || { conversationHistory: [], lastMet: next.turn || 0, relationship: 0, knowledgeAbout: [] };
      const knowledgeAbout = prev.knowledgeAbout?.includes(w.fact)
        ? prev.knowledgeAbout
        : [...(prev.knowledgeAbout || []), w.fact].slice(-20);
      npcMemory[w.npc] = {
        ...prev,
        location: prev.location || next.currentLocation,
        knowledgeAbout,
        ...(w.agenda ? { agenda: w.agenda } : {}),
      };
    }
    next = { ...next, npcMemory };
  }

  if (Array.isArray(patch.relationshipDeltas) && patch.relationshipDeltas.length) {
    const npcMemory = { ...(next.npcMemory || {}) };
    for (const r of patch.relationshipDeltas) {
      if (!r?.npc) continue;
      const clamped = Math.max(-2, Math.min(2, Math.round(Number(r.delta) || 0)));
      if (!clamped) continue;
      const prev = npcMemory[r.npc] || { conversationHistory: [], lastMet: next.turn || 0, relationship: 0, knowledgeAbout: [] };
      npcMemory[r.npc] = {
        ...prev,
        location: prev.location || next.currentLocation,
        relationship: Math.max(-10, Math.min(10, (Number(prev.relationship) || 0) + clamped)),
      };
    }
    next = { ...next, npcMemory };
  }

  if (Array.isArray(patch.npcRefusals) && patch.npcRefusals.length) {
    const npcRefusals = { ...(next.npcRefusals || {}) };
    for (const ref of patch.npcRefusals) {
      if (!ref?.npc || !ref?.topic) continue;
      const key = `${String(ref.npc).toLowerCase()}::${String(ref.topic).toLowerCase()}`;
      npcRefusals[key] = {
        npc: ref.npc,
        topic: ref.topic,
        reason: ref.reason || '',
        requiredLeverage: ref.requiredLeverage || '',
        turn: next.turn || 0,
        count: (npcRefusals[key]?.count || 0) + 1,
      };
    }
    next = { ...next, npcRefusals };
  }

  if (Array.isArray(patch.clearedRefusals) && patch.clearedRefusals.length && next.npcRefusals) {
    const npcRefusals = { ...next.npcRefusals };
    let changed = false;
    for (const ref of patch.clearedRefusals) {
      if (!ref?.npc || !ref?.topic) continue;
      const key = `${String(ref.npc).toLowerCase()}::${String(ref.topic).toLowerCase()}`;
      if (npcRefusals[key]) { delete npcRefusals[key]; changed = true; }
    }
    if (changed) next = { ...next, npcRefusals };
  }

  if (Array.isArray(patch.npcVoices) && patch.npcVoices.length) {
    const npcVoices = { ...(next.npcVoices || {}) };
    let changed = false;
    for (const v of patch.npcVoices) {
      if (!v?.npc || npcVoices[v.npc]) continue;
      npcVoices[v.npc] = { tone: v.tone || 'neutral', mannerisms: v.mannerisms || '' };
      changed = true;
    }
    if (changed) next = { ...next, npcVoices };
  }

  if (Array.isArray(patch.sceneryRejects) && patch.sceneryRejects.length && Array.isArray(next.codex?.npcs)) {
    const rejectSet = new Set(patch.sceneryRejects.map(n => String(n).toLowerCase()));
    next = {
      ...next,
      codex: {
        ...next.codex,
        npcs: next.codex.npcs.filter(n => !rejectSet.has(String(n?.name || '').toLowerCase())),
      },
    };
  }

  if (Array.isArray(patch.verifiedNpcs) && patch.verifiedNpcs.length && Array.isArray(next.codex?.npcs)) {
    const existing = new Set(next.codex.npcs.map(n => String(n?.name || '').toLowerCase()));
    const additions = patch.verifiedNpcs.filter(n => n?.name && !existing.has(String(n.name).toLowerCase()));
    if (additions.length) {
      next = { ...next, codex: { ...next.codex, npcs: [...next.codex.npcs, ...additions] } };
    }
  }

  if (patch.canonRule?.key && patch.canonRule?.rule && !next.establishedRules?.[patch.canonRule.key]) {
    next = {
      ...next,
      establishedRules: {
        ...(next.establishedRules || {}),
        [patch.canonRule.key]: { rule: patch.canonRule.rule, establishedTurn: next.turn || 0 },
      },
    };
  }

  if (patch.bodyPatch && typeof patch.bodyPatch === 'object') {
    const hero = next.character || {};
    const pref = hero.bodyPreference || 'auto';
    let charPatch = null;
    if ((patch.bodyPatch.storyBody === 'feral' || patch.bodyPatch.storyBody === 'upright') && pref === 'auto') {
      if (hero.storyBody !== patch.bodyPatch.storyBody) {
        charPatch = { ...(charPatch || {}), storyBody: patch.bodyPatch.storyBody };
      }
    }
    if (patch.bodyPatch.visualCue) {
      const existingDesc = String(hero.formDescription || '');
      if (!existingDesc.toLowerCase().includes(patch.bodyPatch.visualCue.toLowerCase())) {
        const nextDesc = [existingDesc, patch.bodyPatch.visualCue].filter(Boolean).join('; ').slice(0, 220);
        charPatch = { ...(charPatch || {}), formDescription: nextDesc };
      }
    }
    if (charPatch) next = { ...next, character: { ...hero, ...charPatch } };
  }

  if (patch.cartographer && typeof patch.cartographer === 'object') {
    let worldGraph = next.worldGraph;
    const loc = next.currentLocation;
    if (loc && worldGraph?.nodes?.[loc] && patch.cartographer.currentSummary) {
      const cur = worldGraph.nodes[loc];
      if (!cur.summary || cur.summary === 'Discovered during your travels.') {
        worldGraph = {
          ...worldGraph,
          nodes: {
            ...worldGraph.nodes,
            [loc]: { ...cur, summary: patch.cartographer.currentSummary },
          },
        };
      }
    }
    for (const r of (patch.cartographer.rumoredLocations || [])) {
      worldGraph = revealAtlasNode(worldGraph, r.name, {
        summary: r.summary || '',
        environment: r.environment || null,
      });
    }
    if (worldGraph !== next.worldGraph) next = { ...next, worldGraph };
  }

  if (patch.lootAudit && Array.isArray(next.inventory)) {
    const removeIds = new Set([
      ...(patch.lootAudit.spuriousItemIds || []),
      ...(patch.lootAudit.consumedItemIds || []),
    ]);
    if (removeIds.size > 0) {
      next = { ...next, inventory: next.inventory.filter(i => !removeIds.has(i?.id)) };
    }
  }

  if (patch.worldRumor?.name && patch.worldRumor?.description && next.codex) {
    const terms = next.codex.terms || [];
    if (!terms.some(t => String(t?.name || '').toLowerCase() === patch.worldRumor.name.toLowerCase())) {
      next = {
        ...next,
        codex: {
          ...next.codex,
          terms: [...terms, patch.worldRumor].slice(-40),
        },
      };
    }
  }

  if (patch.questProgress && typeof patch.questProgress === 'object') {
    const doneObjs = patch.questProgress.completedObjectives || [];
    if (doneObjs.length && Array.isArray(next.quests?.active)) {
      const active = next.quests.active.map(q => {
        const matches = doneObjs.filter(o => o.questTitle.toLowerCase() === String(q?.title || '').toLowerCase());
        if (!matches.length || !Array.isArray(q.objectives)) return q;
        const objectives = q.objectives.map(obj => {
          const hit = matches.some(m => String(obj?.text || '').toLowerCase().includes(m.objectiveText.toLowerCase()));
          return hit ? { ...obj, done: true } : obj;
        });
        return { ...q, objectives };
      });
      next = { ...next, quests: { ...next.quests, active } };
    }
    const newClue = patch.questProgress.newClue;
    if (newClue?.text) {
      const existing = next.pinnedClues || [];
      if (!existing.some(c => String(c?.text || '').toLowerCase() === newClue.text.toLowerCase())) {
        next = {
          ...next,
          pinnedClues: [{
            id: `clue_ai_${next.turn || 0}_${newClue.text.slice(0, 12).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            text: newClue.text,
            speaker: newClue.speaker || '',
            location: next.currentLocation || 'Aurelia Crossing',
            day: next.day || 1,
            turn: next.turn || 0,
            pinnedAt: new Date().toISOString(),
          }, ...existing].slice(0, 40),
        };
      }
    }
  }

  if (patch.companionUpdate?.name && Array.isArray(next.companions) && next.companions.length) {
    const targetLower = String(patch.companionUpdate.name).toLowerCase();
    next = {
      ...next,
      companions: next.companions.map(c => {
        if (String(c?.name || '').toLowerCase() !== targetLower) return c;
        const bond = Math.max(0, Math.min(10, (Number(c.bond) || 0) + (patch.companionUpdate.bondDelta || 0)));
        const prevMem = Array.isArray(c.memories) ? c.memories : [];
        const note = patch.companionUpdate.note;
        const memories = note && !prevMem.some(m => m.note === note)
          ? [...prevMem, { note, turn: next.turn || 0 }].slice(-8)
          : prevMem;
        return { ...c, bond, memories };
      }),
    };
  }

  if (patch.atmosphere?.weather) {
    next = { ...next, weather: patch.atmosphere.weather };
  }

  if (Array.isArray(patch.factionDeltas) && patch.factionDeltas.length && Array.isArray(next.factions)) {
    const factions = next.factions.map(f => {
      const hit = patch.factionDeltas.find(d => d.faction.toLowerCase() === String(f?.name || '').toLowerCase());
      if (!hit) return f;
      const standing = Math.max(-100, Math.min(100, (Number(f.standing) || 0) + hit.delta));
      return { ...f, standing };
    });
    next = { ...next, factions };
  }

  if (Array.isArray(patch.personaAgendas) && patch.personaAgendas.length) {
    const npcMemory = { ...(next.npcMemory || {}) };
    for (const item of patch.personaAgendas) {
      if (!item?.npc || !item.agenda) continue;
      const prev = npcMemory[item.npc] || { conversationHistory: [], lastMet: next.turn || 0, relationship: 0, knowledgeAbout: [] };
      npcMemory[item.npc] = { ...prev, agenda: item.agenda };
    }
    next = { ...next, npcMemory };
  }

  if (Array.isArray(patch.offscreenNpcUpdates) && patch.offscreenNpcUpdates.length) {
    const npcMemory = { ...(next.npcMemory || {}) };
    for (const item of patch.offscreenNpcUpdates) {
      if (!item?.npc || !npcMemory[item.npc]) continue;
      const prev = npcMemory[item.npc];
      npcMemory[item.npc] = {
        ...prev,
        ...(item.agenda ? { agenda: item.agenda } : {}),
        ...(item.offscreenNote ? { offscreenNote: item.offscreenNote, lastOffscreenDay: next.day || 1 } : {}),
      };
    }
    next = { ...next, npcMemory };
  }

  if (Array.isArray(patch.vowUpdates) && patch.vowUpdates.length && Array.isArray(next.vows)) {
    const vows = next.vows.map(v => {
      const hit = patch.vowUpdates.find(u => u.id === v.id);
      if (!hit || v.completed) return v;
      const max = Number(v.max) || 10;
      const progress = Math.min(max, (Number(v.progress) || 0) + Math.max(1, Math.min(2, hit.boxes || 1)));
      return { ...v, progress, completed: progress >= max };
    });
    next = { ...next, vows };
  }

  if (Array.isArray(patch.clockDeltas) && patch.clockDeltas.length && Array.isArray(next.worldClocks)) {
    const worldClocks = next.worldClocks.map(c => {
      const hit = patch.clockDeltas.find(d => d.id === c.id);
      const max = Number(c.max) || 4;
      if (!hit || (Number(c.progress) || 0) >= max) return c;
      const delta = Math.max(-1, Math.min(1, Math.round(Number(hit.delta) || 0)));
      const progress = Math.max(0, Math.min(max, (Number(c.progress) || 0) + delta));
      return { ...c, progress, completed: progress >= max };
    });
    next = { ...next, worldClocks };
  }

  if (patch.visualNotes && typeof patch.visualNotes === 'string') {
    next = {
      ...next,
      character: {
        ...(next.character || {}),
        visualNotes: patch.visualNotes.slice(0, 220),
      },
    };
  }

  if (Array.isArray(patch.codexTerms) && patch.codexTerms.length && next.codex) {
    const existing = next.codex.terms || [];
    const seen = new Set(existing.map(t => String(t?.name || '').toLowerCase()));
    const added = patch.codexTerms.filter(t => t?.name && !seen.has(t.name.toLowerCase()));
    if (added.length) {
      next = {
        ...next,
        codex: {
          ...next.codex,
          terms: [...existing, ...added].slice(-48),
        },
      };
    }
  }

  return next;
}
