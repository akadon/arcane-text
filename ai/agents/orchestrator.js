import {
  AGENT_SPECS, emitAgentActivity, getAgentCouncilPrefs, isAgentEnabled,
  getWorldPulse, getLastQualityCue, getAtmosphereAnchor,
} from './registry.js';
import { runPooledTasks } from './pool.js';
import { combineSignals } from './shared.js';
import { compilePrioritySections } from '../harness/index.js';
import {
  formatIntentBrief, formatNpcBrief, formatPacingBrief,
  runIntentAgent, runNpcDirectorAgent, runWorldPacingAgent,
} from './specialists-pre.js';
import {
  runNpcPersonaAgents, formatNpcPersonaBriefs,
  runRulesAdjudicator, formatAdjudicationBrief,
  shouldRunCombatChoreographer, runCombatChoreographer, formatCombatBrief,
  shouldRunAfterlifeDirector, runAfterlifeSpiritDirector, formatAfterlifeBrief,
} from './specialists-adjudication.js';
import {
  shouldRunCompanionMind, runCompanionMindAgent, formatCompanionBrief,
  shouldRunQuestDetective, runQuestDetective,
  shouldRunAtmosphereDirector, runAtmosphereDirector,
} from './specialists-systems.js';
import {
  shouldRunMemoryCurator, runMemoryCuratorAgent, formatMemoryCuratorBrief,
  shouldRunMorphDirector, runMorphDirectorAgent, formatMorphBrief,
  shouldRunArcanaDirector, runArcanaDirectorAgent, formatArcanaBrief,
  runSceneDirectorSynthesizer, formatUnifiedDirectorBrief,
  runFactCheckerAgent, shouldRunFactionDiplomat, runFactionDiplomatAgent,
  shouldRunMysteryWeaver, runMysteryWeaverAgent, formatMysteryBrief,
  shouldRunExtractionVerifier, runExtractionVerifierAgent,
} from './specialists-deep.js';
import {
  runArtDirector, runChoiceArchitect, runChroniclerAgent,
  runContinuityAuditor, shouldRunChronicler,
} from './specialists-post.js';
import {
  shouldRunRelationshipDetector, runRelationshipDetector,
  runBodyIdentityDetector,
  shouldRunDialogueVoiceDirector, runDialogueVoiceDirector,
} from './specialists-social.js';
import {
  shouldRunCartographer, runCartographerAgent,
  shouldRunLootAuditor, runLootInventoryAuditor,
  shouldRunWorldSimulator, runWorldSimulator, runProseCritic,
} from './specialists-world.js';

export {
  buildContinuityPatch, buildRelationshipPatch, buildBodyIdentityPatch,
  buildCartographerPatch, buildLootAuditPatch, buildFactionDiplomatPatch,
  buildQuestDetectivePatch, buildAtmospherePatch, buildCompanionPatch,
  buildPersonaAgendaPatch, buildExtractionVerifierPatch,
} from './patches.js';

export async function runPreTurnCouncil(state, command, {
  signal, timeoutMs = 5200, spellCast = null, prefs = getAgentCouncilPrefs(), concurrency = 4,
} = {}) {
  if (state?.guidedMode || !prefs?.enabled) {
    return { enabled: false, briefsText: '', results: {} };
  }
  const runCombat = isAgentEnabled('combat_choreographer', prefs) && shouldRunCombatChoreographer(state);
  const runCompanion = isAgentEnabled('companion_mind', prefs) && shouldRunCompanionMind(state);
  const runAfterlife = isAgentEnabled('afterlife_spirit_director', prefs) && shouldRunAfterlifeDirector(state);
  const runMemory = isAgentEnabled('memory_curator', prefs) && shouldRunMemoryCurator(state);
  const runMorph = isAgentEnabled('morph_director', prefs) && shouldRunMorphDirector(state);
  const runArcana = isAgentEnabled('arcana_director', prefs) && shouldRunArcanaDirector(state, command, { spellCast });
  const runMystery = isAgentEnabled('mystery_weaver', prefs) && shouldRunMysteryWeaver(state);

  const active = [
    isAgentEnabled('intent', prefs) ? 'intent' : null,
    isAgentEnabled('npc_minds', prefs) ? 'npc_minds' : null,
    isAgentEnabled('npc_persona', prefs) ? 'npc_persona' : null,
    isAgentEnabled('rules_adjudicator', prefs) ? 'rules_adjudicator' : null,
    runMemory ? 'memory_curator' : null,
    isAgentEnabled('world_pacing', prefs) ? 'world_pacing' : null,
    runCombat ? 'combat_choreographer' : null,
    runCompanion ? 'companion_mind' : null,
    runAfterlife ? 'afterlife_spirit_director' : null,
    runMorph ? 'morph_director' : null,
    runArcana ? 'arcana_director' : null,
    runMystery ? 'mystery_weaver' : null,
  ].filter(Boolean);
  if (!active.length) return { enabled: false, briefsText: '', results: {} };

  const startedAt = Date.now();
  emitAgentActivity({ phase: 'pre', activeAgents: active, label: `Stage 1: ${active.length} specialists…` });
  const stage1Signal = combineSignals(signal, Math.min(3600, timeoutMs));
  try {
    const [
      intentRes, npcRes, personaRes, rulesRes, memRes, pacingRes,
      combatRes, compRes, spiritRes, morphRes, arcanaRes, mysteryRes,
    ] = await runPooledTasks([
      () => (isAgentEnabled('intent', prefs) ? runIntentAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (isAgentEnabled('npc_minds', prefs) ? runNpcDirectorAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (isAgentEnabled('npc_persona', prefs) ? runNpcPersonaAgents(state, command, { signal: stage1Signal, prefs }) : []),
      () => (isAgentEnabled('rules_adjudicator', prefs) ? runRulesAdjudicator(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runMemory ? runMemoryCuratorAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (isAgentEnabled('world_pacing', prefs) ? runWorldPacingAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runCombat ? runCombatChoreographer(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runCompanion ? runCompanionMindAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runAfterlife ? runAfterlifeSpiritDirector(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runMorph ? runMorphDirectorAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runArcana ? runArcanaDirectorAgent(state, command, { spellCast }, { signal: stage1Signal, prefs }) : null),
      () => (runMystery ? runMysteryWeaverAgent(state, command, { signal: stage1Signal, prefs }) : null),
    ], { concurrency, signal: stage1Signal });

    const val = (r) => (r?.status === 'fulfilled' ? r.value?.data || null : null);
    const intent = val(intentRes);
    const npcMinds = val(npcRes);
    const personas = personaRes?.status === 'fulfilled' && Array.isArray(personaRes.value) ? personaRes.value : [];
    const rules = val(rulesRes);
    const memory = val(memRes);
    const pacing = val(pacingRes);
    const combat = val(combatRes);
    const companion = val(compRes);
    const afterlife = val(spiritRes);
    const morph = val(morphRes);
    const arcana = val(arcanaRes);
    const mystery = val(mysteryRes);

    const pulse = getWorldPulse();
    const qualityCue = getLastQualityCue();
    const atmosphere = getAtmosphereAnchor();

    const stage1Briefs = [
      formatIntentBrief(intent),
      formatNpcBrief(npcMinds),
      formatMemoryCuratorBrief(memory),
      formatPacingBrief(pacing),
      formatAdjudicationBrief(rules),
      formatCombatBrief(combat),
      formatCompanionBrief(companion),
      formatAfterlifeBrief(afterlife),
      formatMorphBrief(morph),
      formatArcanaBrief(arcana),
      formatMysteryBrief(mystery),
      pulse?.brief ? `[WORLD PULSE] ${pulse.brief.slice(0, 140)}` : '',
      qualityCue?.note ? `[QUALITY GUARD] ${qualityCue.note.slice(0, 140)}` : '',
      atmosphere?.sensoryAnchor ? `[SENSORY CONTINUITY] ${atmosphere.sensoryAnchor.slice(0, 120)}` : '',
    ].filter(Boolean);

    const personaBlock = formatNpcPersonaBriefs(personas);
    let sceneDirector = null;
    const remainingMs = timeoutMs - (Date.now() - startedAt);
    if (isAgentEnabled('scene_director', prefs) && stage1Briefs.length >= 3 && remainingMs >= 1100 && !signal?.aborted) {
      emitAgentActivity({ phase: 'pre', activeAgents: ['scene_director'], label: 'Stage 2: Scene Director…' });
      const synSignal = combineSignals(signal, Math.min(1600, remainingMs));
      const synRes = await runSceneDirectorSynthesizer(state, command, stage1Briefs, { signal: synSignal, prefs }).catch(() => null);
      sceneDirector = synRes?.ok ? synRes.data : null;
    }

    const unifiedBlock = formatUnifiedDirectorBrief(sceneDirector);
    const compiled = unifiedBlock
      ? compilePrioritySections([
        { id: 'scene_director', priority: 1, content: unifiedBlock },
        { id: 'npc_personas', priority: 2, content: personaBlock },
      ], 480)
      : compilePrioritySections([
        { id: 'intent', priority: 1, content: formatIntentBrief(intent) },
        { id: 'rules', priority: 1, content: formatAdjudicationBrief(rules) },
        { id: 'afterlife', priority: 1, content: formatAfterlifeBrief(afterlife) },
        { id: 'morph', priority: 1, content: formatMorphBrief(morph) },
        { id: 'npc_personas', priority: 2, content: personaBlock },
        { id: 'npc_minds', priority: 2, content: formatNpcBrief(npcMinds) },
        { id: 'memory', priority: 3, content: formatMemoryCuratorBrief(memory) },
        { id: 'combat', priority: 3, content: formatCombatBrief(combat) },
        { id: 'companion', priority: 3, content: formatCompanionBrief(companion) },
        { id: 'arcana', priority: 3, content: formatArcanaBrief(arcana) },
        { id: 'mystery', priority: 3, content: formatMysteryBrief(mystery) },
        { id: 'pacing', priority: 4, content: formatPacingBrief(pacing) },
        { id: 'world_pulse', priority: 4, content: pulse?.brief ? `[WORLD PULSE] ${pulse.brief.slice(0, 140)}` : '' },
        { id: 'quality_guard', priority: 4, content: qualityCue?.note ? `[QUALITY GUARD] ${qualityCue.note.slice(0, 140)}` : '' },
        { id: 'atmosphere', priority: 4, content: atmosphere?.sensoryAnchor ? `[SENSORY CONTINUITY] ${atmosphere.sensoryAnchor.slice(0, 120)}` : '' },
      ], 480);

    return {
      enabled: true,
      briefsText: compiled.text.slice(0, 1800),
      results: {
        intent, npcMinds, personas, memory, pacing, rules,
        combat, companion, afterlife, morph, arcana, mystery, sceneDirector,
        pulse, qualityCue, atmosphere,
      },
    };
  } finally {
    emitAgentActivity({ phase: 'narrating', activeAgents: [], label: '' });
  }
}

export async function runPostTurnCouncil(state, turnPayload = {}, callbacks = {}, options = {}) {
  const prefs = options.prefs || getAgentCouncilPrefs();
  const { signal, concurrency = 3 } = options;
  const active = [];
  const taskFns = [];

  const schedule = (id, shouldRun, runner, cb) => {
    if (!isAgentEnabled(id, prefs) || !shouldRun) return false;
    active.push(id);
    taskFns.push(() => runner().then(res => { cb?.(res?.data || null); return res; }).catch(() => { if (id === 'art_director') cb?.(null); }));
    return true;
  };

  // Priority 1: Art Director -> ComfyUI, Continuity Auditor, Fact-Checker
  if (!schedule('art_director', true, () => runArtDirector(state, turnPayload, { signal, prefs }), callbacks.onArtReady)) {
    callbacks.onArtReady?.(null);
  }
  schedule('continuity', true, () => runContinuityAuditor(state, turnPayload, { signal, prefs }), callbacks.onContinuityReady);
  schedule('extraction_verifier', shouldRunExtractionVerifier(turnPayload), () => runExtractionVerifierAgent(state, turnPayload, { signal, prefs }), callbacks.onExtractionVerifyReady);
  schedule('fact_checker', true, () => runFactCheckerAgent(state, turnPayload, { signal, prefs }), callbacks.onFactCheckReady);
  // Priority 2: Social, Body, Clues, Atlas, Loot, Voices
  schedule('relationship_detector', shouldRunRelationshipDetector(state, turnPayload), () => runRelationshipDetector(state, turnPayload, { signal, prefs }), callbacks.onRelationshipReady);
  schedule('body_identity_detector', true, () => runBodyIdentityDetector(state, turnPayload, { signal, prefs }), callbacks.onBodyReady);
  schedule('quest_detective', shouldRunQuestDetective(state, turnPayload), () => runQuestDetective(state, turnPayload, { signal, prefs }), callbacks.onQuestDetectiveReady);
  schedule('cartographer', shouldRunCartographer(state, turnPayload), () => runCartographerAgent(state, turnPayload, { signal, prefs }), callbacks.onCartographerReady);
  schedule('loot_inventory_auditor', shouldRunLootAuditor(state, turnPayload), () => runLootInventoryAuditor(state, turnPayload, { signal, prefs }), callbacks.onLootAuditReady);
  schedule('dialogue_voice_director', shouldRunDialogueVoiceDirector(turnPayload.prose), () => runDialogueVoiceDirector(state, turnPayload, { signal, prefs }), callbacks.onSpeechPlanReady);
  // Priority 3: Choices, Critic, Atmosphere, World Sim, Factions, Chronicler
  schedule('choice_architect', true, () => runChoiceArchitect(state, turnPayload, { signal, prefs }), callbacks.onChoicesReady);
  schedule('prose_critic', true, () => runProseCritic(state, turnPayload, { signal, prefs }), callbacks.onProseCriticReady);
  schedule('atmosphere_director', shouldRunAtmosphereDirector(state, turnPayload), () => runAtmosphereDirector(state, turnPayload, { signal, prefs }), callbacks.onAtmosphereReady);
  schedule('world_simulator', shouldRunWorldSimulator(state, turnPayload), () => runWorldSimulator(state, { signal, prefs }), callbacks.onWorldSimReady);
  schedule('faction_diplomat', shouldRunFactionDiplomat(state, turnPayload), () => runFactionDiplomatAgent(state, turnPayload, { signal, prefs }), callbacks.onFactionDiplomatReady);
  schedule('chronicler', shouldRunChronicler(state, turnPayload), () => runChroniclerAgent(state, { signal, prefs }), callbacks.onChroniclerReady);

  if (!active.length) return { active: [] };
  const label = active.length > 4
    ? `Refining: ${active.length} specialists…`
    : `Refining: ${active.map(id => AGENT_SPECS[id].shortLabel).join(' · ')}…`;
  emitAgentActivity({ phase: 'post', activeAgents: active, label });
  try {
    await runPooledTasks(taskFns, { concurrency, signal });
  } finally {
    emitAgentActivity({ phase: 'idle', activeAgents: [], label: '' });
  }
  return { active };
}
