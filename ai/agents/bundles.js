// Arcane Text v3.1: Fine-Tuned 4-Batch Shared-Prefix Domain Council.
// Compiles the 50 specialist contracts into 2 parallel pre-turn bundles sharing one byte-stable
// KV prefix + deterministic Stage-2 merger, plus 2 async post-turn audit/extraction bundles
// backed by local NLI pre-checks and full visual/voice continuity feedback.

import { runSpecialistAgent } from './client.js';
import {
  emitAgentActivity,
  getAgentCouncilPrefs,
  setVisualContinuity,
  setHostilityWatch,
  setLastQualityCue,
  setLastFactCheck,
} from './registry.js';
import { combineSignals, getLastNarration, scrubVisibleSecrets } from './shared.js';
import { mergePreTurnBriefs } from '../../engine/turn/merge-briefs.js';
import { isCalmAction } from '../../engine/core/director.js';
import { isNpcVisible } from '../../engine/memory/chronicle-memory.js';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { auditCanonLocally } from '../harness/local-nli.js';

export const COUNCIL_BUNDLES = {
  world_rules_bundle: {
    id: 'world_rules_bundle',
    phase: 'pre',
    members: ['intent', 'spatial_stage_director', 'ecology_weather_director', 'rules_adjudicator', 'combat_choreographer', 'threat_telegraph_director', 'world_pacing', 'arcana_director'],
    maxTokens: 340,
    temperature: 0.18,
    timeoutMs: 3600,
  },
  minds_continuity_bundle: {
    id: 'minds_continuity_bundle',
    phase: 'pre',
    members: ['npc_minds', 'npc_persona', 'companion_mind', 'emotion_tone_detector', 'memory_curator', 'morph_director', 'afterlife_spirit_director'],
    maxTokens: 340,
    temperature: 0.22,
    timeoutMs: 3600,
  },
  delta_extractor_bundle: {
    id: 'delta_extractor_bundle',
    phase: 'post',
    members: ['continuity', 'relationship_detector', 'quest_detective', 'cartographer', 'loot_inventory_auditor', 'extraction_verifier'],
    maxTokens: 360,
    temperature: 0.12,
    timeoutMs: 5000,
  },
  canon_quality_bundle: {
    id: 'canon_quality_bundle',
    phase: 'post',
    members: ['fact_checker', 'hostility_safety_auditor', 'prose_critic', 'art_director', 'visual_continuity_auditor', 'dialogue_voice_director', 'choice_architect'],
    maxTokens: 420,
    temperature: 0.15,
    timeoutMs: 5200,
  },
};

export function buildSharedScenePrefix(state = {}, command = '') {
  const c = state.character || {};
  const loc = state.currentLocation || 'Aurelia Crossing';
  const npcs = (state.codex?.npcs || [])
    .filter(n => n?.name && isNpcVisible(state, n.name))
    .slice(-6)
    .map(n => n.name)
    .join(', ') || 'none';
  const encounters = [
    state.combat?.active ? 'combat' : '',
    state.activeChase?.active ? `chase(gap ${state.activeChase.gap}/${state.activeChase.goalGap})` : '',
    state.activeHeist?.active ? `heist(alarm ${state.activeHeist.alarm}/${state.activeHeist.maxAlarm})` : '',
    state.activeSiege?.active ? `siege(R${state.activeSiege.round})` : '',
  ].filter(Boolean).join(', ') || 'none';
  const injuries = (state.lingeringInjuries || []).slice(0, 3).map(i => i.name).join(', ') || 'none';
  const nemeses = (state.nemeses || []).slice(0, 2).map(n => `${n.name}(${n.rank})`).join(', ') || 'none';
  const lastProse = scrubVisibleSecrets(getLastNarration(state.history, 600), state);
  return [
    `[CAMPAIGN ANCHOR] Hero=${c.name || 'Wanderer'} (${c.race || 'Human'} ${c.class || 'Adventurer'}, form=${c.form || 'baseline'}, feral=${heroIsFeral(c)}, HP=${c.hp ?? 10}/${c.maxHp ?? 10}, stance=${state.attitude || 'distanced'})`,
    `[SCENE SNAPSHOT] Location=${loc} | Time=${state.timeOfDay || 'morning'} | Weather=${state.weather || 'clear'} | Pacing=${state.intensityDirector?.phase || 'build_up'} | Encounters=${encounters}`,
    `Visible NPCs=${npcs} | Nemeses=${nemeses} | Injuries=${injuries}`,
    `Last Beat=${lastProse || '(opening scene)'}`,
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
      {
        role: 'system',
        content: 'You are the World & Rules Council Bundle. Cite concrete evidence BEFORE verdicts. On calm beats NEVER invent ambushes or forced crises; always provide a peaceful exit if danger is telegraphed. Return strict JSON: {"evidence":"1-2 grounded sentences","staging":"positions & held items","ecology":"1 tactile sensory detail","sensoryAnchor":"short atmospheric cue","affordanceHint":"key interactive object/exit","rulesNote":"mechanical adjudication cue","combatTempo":"decisive|tactical|standoff","telegraph":"observable warning + peaceful exit","paceMode":"calm|steady|escalate|resolve","calmBeat":boolean}.',
      },
      { role: 'user', content: `${sharedPrefix}\n[TASK] Synthesize physical staging, atmosphere, affordances, rules & fair pacing brief.` },
    ], { signal: stageSignal, prefs, maxTokens: 340, temperature: 0.18, turn: state.turn || 0, phase: 'pre', fallback: () => ({ evidence: 'offline', staging: '', calmBeat: calm, paceMode: calm ? 'calm' : 'steady' }) }),
    runSpecialistAgent('minds_continuity_bundle', [
      {
        role: 'system',
        content: 'You are the Minds & Continuity Council Bundle. Cite evidence FIRST. Strictly obey epistemic visibility: NEVER leak hidden curses or facts absent witnesses could not know, and NEVER overwrite player agency or emotions. Return strict JSON: {"evidence":"1-2 grounded sentences","playerTone":"calm|curious|warm|playful|guarded|weary|tense|resolute|tender","npcNotes":["NPC: grounded reaction/motivation"],"voiceCue":"distinct NPC speech cadence","memoryRecall":"1 relevant witnessed callback","morphCue":"posture/form continuity note","spiritRule":"afterlife rule if dead","calmBeat":boolean}.',
      },
      { role: 'user', content: `${sharedPrefix}\n[TASK] Synthesize witness-scoped NPC minds, voice cadence, memory & posture continuity brief.` },
    ], { signal: stageSignal, prefs, maxTokens: 340, temperature: 0.22, turn: state.turn || 0, phase: 'pre', fallback: () => ({ evidence: 'offline', playerTone: 'steady', npcNotes: [], calmBeat: calm }) }),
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
  const cleanProse = scrubVisibleSecrets(String(prose || '').slice(0, 1500), state);
  const localNli = auditCanonLocally(cleanProse, {
    deadNpcs: Object.entries(state?.npcMemory || {}).filter(([, m]) => m?.dead).map(([n]) => n),
    hiddenSecrets: Object.keys(state?.visibilityTags?.curses || {}).filter(k => state.visibilityTags.curses[k] === 'hidden'),
  });
  const nliHint = localNli.passed
    ? 'Local NLI canon check passed.'
    : `Local NLI flagged: ${localNli.violations.map(v => v.detail).join('; ')}`;

  emitAgentActivity({ phase: 'post', activeAgents: ['delta_extractor_bundle', 'canon_quality_bundle'], label: 'v3 2-Bundle Post-Turn…' });

  const [deltaRes, canonRes] = await Promise.all([
    runSpecialistAgent('delta_extractor_bundle', [
      {
        role: 'system',
        content: 'You are the Delta & Entity Extractor Bundle. Cite evidence FIRST. Extract ONLY newly narrated, witness-verified entities, offers, clues, and relationship shifts; reject scenery nouns and never invent gold or items. Return strict JSON: {"evidence":"1-2 sentences","npcs":[{"name":"","description":""}],"offers":[{"id":"","title":"","status":"heard|offered|accepted|declined|paid","npc":""}],"clues":[],"relationshipShifts":[{"npc":"","delta":0,"reason":""}]}.',
      },
      { role: 'user', content: `${sharedPrefix}\n[PROSE]\n${cleanProse}\n[TASK] Extract grounded canon deltas & witness facts.` },
    ], { signal, prefs, maxTokens: 360, temperature: 0.12, turn: state.turn || 0, phase: 'post', fallback: () => ({ evidence: 'offline', npcs: [], offers: [], clues: [], relationshipShifts: [] }) }),
    runSpecialistAgent('canon_quality_bundle', [
      {
        role: 'system',
        content: 'You are the Canon, Quality, Cinematography & Voice Bundle for Nova Furry XL + Kokoro TTS. Cite evidence FIRST. For imageTags emit ONLY pure Danbooru booru visual tags depicting THIS EXACT STORY MOMENT (concrete action/pose, interacting NPC species/outfit if present, focal prop/spell, expression, lighting — NEVER generic "medieval fantasy town, crowd in background" filler; spaces, NO proper names, NO full sentences). Keep feral forms strictly four-legged quadruped with no clothes. Return strict JSON: {"evidence":"1-2 sentences","passed":true,"severity":"none|minor|major","hostilityDrift":false,"coherenceScore":8,"correctionNote":"","shouldIllustrate":true,"imageMode":"default|feral|duo|scifi","cameraShot":"wide_establishing|medium_action|close_up|dutch_combat|overhead_tactical","expression":"","lighting":"","imageTags":"tag1, tag2","imageNegTags":"","outfitTags":"","persistentDetails":"","anatomyMismatch":false,"speechPlan":[{"quote":"","voiceHint":"warm_female|crisp_female|playful_female|gruff_male|gentle_male|ethereal"}]}.',
      },
      { role: 'user', content: `${sharedPrefix}\n[LOCAL NLI] ${nliHint}\n[PROSE]\n${cleanProse}\n[TASK] Audit canon facts, hostility safety, prose quality, ComfyUI cinematography/visual lock & dialogue voice hints.` },
    ], { signal, prefs, maxTokens: 420, temperature: 0.15, turn: state.turn || 0, phase: 'post', fallback: () => ({ evidence: 'offline', passed: localNli.passed, severity: localNli.passed ? 'none' : 'major', hostilityDrift: false, coherenceScore: 8, imageTags: '', imageMode: heroIsFeral(state.character) ? 'feral' : 'default' }) }),
  ]);

  const canon = canonRes?.data || null;
  if (canon) {
    if (canon.outfitTags || canon.persistentDetails || canon.anatomyMismatch) {
      const correctiveNegTags = canon.anatomyMismatch && heroIsFeral(state.character)
        ? 'anthro, humanoid, bipedal, standing upright, clothing'
        : (canon.anatomyMismatch ? 'wrong anatomy, mismatched species' : '');
      setVisualContinuity({
        outfitTags: String(canon.outfitTags || '').slice(0, 140),
        persistentDetails: String(canon.persistentDetails || '').slice(0, 160),
        anatomyMismatch: Boolean(canon.anatomyMismatch),
        correctiveNegTags,
        turn: state.turn || 0,
      });
    }
    if (canon.hostilityDrift && canon.correctionNote) {
      setHostilityWatch({ severity: 'mild', hostilityDrift: true, note: String(canon.correctionNote).slice(0, 160), turn: state.turn || 0 });
    }
    if (!canon.passed || canon.severity === 'major') {
      setLastFactCheck({
        severity: canon.severity || 'major',
        violations: [{ fixHint: canon.correctionNote || nliHint }],
        turn: state.turn || 0,
      });
    }
    if (Number(canon.coherenceScore) <= 6 && canon.correctionNote) {
      setLastQualityCue({ note: String(canon.correctionNote).slice(0, 160), score: Number(canon.coherenceScore), turn: state.turn || 0 });
    }
  }

  return {
    bundled: true,
    localNli,
    delta: deltaRes?.data || null,
    canon,
  };
}
