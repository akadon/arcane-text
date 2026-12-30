// Arcane Text v3.0: 4-Batch Shared-Prefix Domain Council.
// Compiles the 50 specialist contracts into 2 parallel pre-turn bundles sharing one byte-stable
// scene KV prefix + deterministic Stage-2 merger, plus 2 async post-turn audit/extraction bundles.

import { runSpecialistAgent } from './client.js';
import { emitAgentActivity, getAgentCouncilPrefs } from './registry.js';
import { combineSignals, getLastNarration, scrubVisibleSecrets } from './shared.js';
import { mergePreTurnBriefs } from '../../engine/turn/merge-briefs.js';
import { isCalmAction } from '../../engine/core/director.js';

export const COUNCIL_BUNDLES = {
  world_rules_bundle: {
    id: 'world_rules_bundle',
    phase: 'pre',
    members: ['intent', 'spatial_stage_director', 'ecology_weather_director', 'rules_adjudicator', 'combat_choreographer', 'threat_telegraph_director', 'world_pacing', 'arcana_director'],
    maxTokens: 320,
    temperature: 0.2,
    timeoutMs: 3600,
  },
  minds_continuity_bundle: {
    id: 'minds_continuity_bundle',
    phase: 'pre',
    members: ['npc_minds', 'npc_persona', 'companion_mind', 'emotion_tone_detector', 'memory_curator', 'morph_director', 'afterlife_spirit_director'],
    maxTokens: 320,
    temperature: 0.25,
    timeoutMs: 3600,
  },
  delta_extractor_bundle: {
    id: 'delta_extractor_bundle',
    phase: 'post',
    members: ['continuity', 'relationship_detector', 'quest_detective', 'cartographer', 'loot_inventory_auditor', 'extraction_verifier'],
    maxTokens: 340,
    temperature: 0.15,
    timeoutMs: 5000,
  },
  canon_quality_bundle: {
    id: 'canon_quality_bundle',
    phase: 'post',
    members: ['fact_checker', 'hostility_safety_auditor', 'prose_critic', 'art_director', 'visual_continuity_auditor', 'choice_architect'],
    maxTokens: 340,
    temperature: 0.15,
    timeoutMs: 5000,
  },
};

export function buildSharedScenePrefix(state = {}, command = '') {
  const c = state.character || {};
  const loc = state.currentLocation || 'Aurelia Crossing';
  const npcs = (state.codex?.npcs || []).slice(-6).map(n => n?.name).filter(Boolean).join(', ') || 'none';
  const lastProse = scrubVisibleSecrets(getLastNarration(state).slice(-600), state);
  return [
    `[SCENE SNAPSHOT] Hero=${c.name || 'Wanderer'} (${c.race || 'Human'} ${c.class || 'Adventurer'}, form=${c.form || 'baseline'}, HP=${c.hp ?? 10}/${c.maxHp ?? 10})`,
    `Location=${loc} | Time=${state.timeOfDay || 'morning'} | Weather=${state.weather || 'clear'} | Combat=${state.combat?.active ? 'active' : 'none'}`,
    `Present/Known NPCs=${npcs}`,
    `Last Beat=${lastProse}`,
    `Player Input=${String(command || '').slice(0, 240)}`,
  ].join('\n');
}

export async function runBundledPreTurnCouncil(state, command, { signal, timeoutMs = 4200, prefs = getAgentCouncilPrefs() } = {}) {
  const sharedPrefix = buildSharedScenePrefix(state, command);
  const calm = isCalmAction(command);
  const stageSignal = combineSignals(signal, Math.min(3600, timeoutMs));
  emitAgentActivity({ phase: 'pre', activeAgents: ['world_rules_bundle', 'minds_continuity_bundle'], label: 'v3 2-Bundle Pre-Turn…' });

  const [worldRes, mindsRes] = await Promise.all([
    runSpecialistAgent('world_rules_bundle', [
      { role: 'system', content: 'Return strict JSON with evidence first: {"evidence":"1-2 sentences","staging":"...","ecology":"...","rulesNote":"...","combatTempo":"...","telegraph":"...","paceMode":"calm|steady|escalate|resolve","calmBeat":boolean}.' },
      { role: 'user', content: `${sharedPrefix}\n[TASK] World, staging, ecology, rules & pacing brief.` },
    ], { signal: stageSignal, prefs, maxTokens: 320, temperature: 0.2, fallback: () => ({ evidence: 'offline', staging: '', calmBeat: calm, paceMode: calm ? 'calm' : 'steady' }) }),
    runSpecialistAgent('minds_continuity_bundle', [
      { role: 'system', content: 'Return strict JSON with evidence first: {"evidence":"1-2 sentences","playerTone":"...","npcNotes":["..."],"memoryRecall":"...","morphCue":"...","spiritRule":"...","calmBeat":boolean}. Never invent facts absent witnesses do not know.' },
      { role: 'user', content: `${sharedPrefix}\n[TASK] Witness-scoped NPC minds, tone, memory & posture brief.` },
    ], { signal: stageSignal, prefs, maxTokens: 320, temperature: 0.25, fallback: () => ({ evidence: 'offline', playerTone: 'steady', npcNotes: [], calmBeat: calm }) }),
  ]);

  const merged = mergePreTurnBriefs(worldRes?.data || { calmBeat: calm }, mindsRes?.data || { calmBeat: calm }, state);
  return {
    enabled: true,
    bundled: true,
    sharedPrefix,
    briefsText: merged.briefsText,
    merged,
    results: { world_rules_bundle: worldRes?.data || null, minds_continuity_bundle: mindsRes?.data || null },
  };
}

export async function runBundledPostTurnCouncil(state, prose, { signal, prefs = getAgentCouncilPrefs() } = {}) {
  const sharedPrefix = buildSharedScenePrefix(state, '');
  const cleanProse = scrubVisibleSecrets(String(prose || '').slice(0, 1400), state);
  emitAgentActivity({ phase: 'post', activeAgents: ['delta_extractor_bundle', 'canon_quality_bundle'], label: 'v3 2-Bundle Post-Turn…' });

  const [deltaRes, canonRes] = await Promise.all([
    runSpecialistAgent('delta_extractor_bundle', [
      { role: 'system', content: 'Return strict JSON with evidence first: {"evidence":"1-2 sentences","npcs":[],"offers":[],"clues":[],"relationshipShifts":[]}.' },
      { role: 'user', content: `${sharedPrefix}\n[PROSE]\n${cleanProse}\n[TASK] Extract subtle canon deltas & witness facts.` },
    ], { signal, prefs, maxTokens: 340, temperature: 0.15, fallback: () => ({ evidence: 'offline', npcs: [], offers: [], clues: [], relationshipShifts: [] }) }),
    runSpecialistAgent('canon_quality_bundle', [
      { role: 'system', content: 'Return strict JSON with evidence first: {"evidence":"1-2 sentences","passed":true,"severity":"none|minor|major","hostilityDrift":false,"coherenceScore":8,"imageTags":""}.' },
      { role: 'user', content: `${sharedPrefix}\n[PROSE]\n${cleanProse}\n[TASK] Audit canon facts, hostility safety, prose quality & art tags.` },
    ], { signal, prefs, maxTokens: 340, temperature: 0.15, fallback: () => ({ evidence: 'offline', passed: true, severity: 'none', hostilityDrift: false, coherenceScore: 8, imageTags: '' }) }),
  ]);

  return {
    bundled: true,
    delta: deltaRes?.data || null,
    canon: canonRes?.data || null,
  };
}
