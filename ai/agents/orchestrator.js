import {
  AGENT_SPECS, emitAgentActivity, getAgentCouncilPrefs, isAgentEnabled,
  getWorldPulse, getLastQualityCue, getAtmosphereAnchor, getHostilityWatch, getLastFactCheck,
} from './registry.js';
import { runPooledTasks } from './pool.js';
import { combineSignals, computeTurnChangeMask } from './shared.js';
import { runBundledPreTurnCouncil, runBundledPostTurnCouncil } from './bundles.js';
import { auditCanonLocally, selectNliQuantization } from '../harness/local-nli.js';
import { getLocalTtsSettings } from '../../media/audio/tts-local.js';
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
import {
  runEmotionToneDetector, formatEmotionBrief,
  runSpatialStageDirector, formatSpatialBrief,
  shouldRunEcologyDirector, runEcologyWeatherDirector, formatEcologyBrief,
  shouldRunRumorGossipScout, runRumorGossipScout, formatRumorBrief,
  shouldRunThreatTelegraph, runThreatTelegraphDirector, formatThreatTelegraphBrief,
} from './specialists-scene.js';
import {
  shouldRunVowGoalTracker, runVowGoalTracker,
  shouldRunClockTensionDetector, runClockTensionDetector,
  runHostilitySafetyAuditor, runVisualContinuityAuditor,
  shouldRunCodexLoreCurator, runCodexLoreCurator,
  shouldRunNpcAgendaSimulator, runNpcAgendaSimulator,
} from './specialists-audit.js';

export {
  buildContinuityPatch, buildRelationshipPatch, buildBodyIdentityPatch,
  buildCartographerPatch, buildLootAuditPatch, buildFactionDiplomatPatch,
  buildQuestDetectivePatch, buildAtmospherePatch, buildCompanionPatch,
  buildPersonaAgendaPatch, buildExtractionVerifierPatch,
} from './patches.js';
export {
  buildVowGoalPatch, buildClockTensionPatch, buildVisualContinuityPatch,
  buildCodexLorePatch, buildOffscreenAgendaPatch,
} from './patches-extended.js';

export async function runPreTurnCouncil(state, command, {
  signal, timeoutMs = 5400, spellCast = null, prefs = getAgentCouncilPrefs(), concurrency = 5,
} = {}) {
  if (state?.guidedMode || !prefs?.enabled) {
    return { enabled: false, briefsText: '', results: {} };
  }
  if (prefs?.preset === 'bundled') {
    return runBundledPreTurnCouncil(state, command, { signal, timeoutMs, prefs });
  }
  const mask = computeTurnChangeMask(state, command);
  const smartShed = prefs?.preset === 'economy' || (prefs?.preset === 'balanced' && mask.tier === 'quiet');
  const allowPre = (id) => {
    if (!isAgentEnabled(id, prefs)) return false;
    if (!smartShed) return true;
    return ['intent', 'npc_minds', 'npc_persona', 'rules_adjudicator', 'morph_director', 'afterlife_spirit_director', 'combat_choreographer'].includes(id);
  };
  const runCombat = allowPre('combat_choreographer') && shouldRunCombatChoreographer(state);
  const runCompanion = allowPre('companion_mind') && shouldRunCompanionMind(state);
  const runAfterlife = allowPre('afterlife_spirit_director') && shouldRunAfterlifeDirector(state);
  const runMemory = allowPre('memory_curator') && shouldRunMemoryCurator(state);
  const runMorph = allowPre('morph_director') && shouldRunMorphDirector(state);
  const runArcana = allowPre('arcana_director') && shouldRunArcanaDirector(state, command, { spellCast });
  const runMystery = allowPre('mystery_weaver') && shouldRunMysteryWeaver(state);
  const runEcology = allowPre('ecology_weather_director') && shouldRunEcologyDirector(state);
  const runGossip = allowPre('rumor_gossip_scout') && shouldRunRumorGossipScout(state);
  const runTelegraph = allowPre('threat_telegraph_director') && shouldRunThreatTelegraph(state);
  const runPersona = allowPre('npc_persona') && (!smartShed || mask.hasNpc);

  const active = [
    allowPre('intent') ? 'intent' : null,
    allowPre('emotion_tone_detector') ? 'emotion_tone_detector' : null,
    allowPre('spatial_stage_director') ? 'spatial_stage_director' : null,
    allowPre('npc_minds') ? 'npc_minds' : null,
    runPersona ? 'npc_persona' : null,
    allowPre('rules_adjudicator') ? 'rules_adjudicator' : null,
    runMemory ? 'memory_curator' : null,
    allowPre('world_pacing') ? 'world_pacing' : null,
    runEcology ? 'ecology_weather_director' : null,
    runGossip ? 'rumor_gossip_scout' : null,
    runTelegraph ? 'threat_telegraph_director' : null,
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
  const stage1Signal = combineSignals(signal, Math.min(3800, timeoutMs));
  try {
    const [
      intentRes, emotionRes, spatialRes, npcRes, personaRes, rulesRes, memRes, pacingRes,
      ecoRes, gossipRes, telegraphRes, combatRes, compRes, spiritRes, morphRes, arcanaRes, mysteryRes,
    ] = await runPooledTasks([
      () => (allowPre('intent') ? runIntentAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (allowPre('emotion_tone_detector') ? runEmotionToneDetector(state, command, { signal: stage1Signal, prefs }) : null),
      () => (allowPre('spatial_stage_director') ? runSpatialStageDirector(state, command, { signal: stage1Signal, prefs }) : null),
      () => (allowPre('npc_minds') ? runNpcDirectorAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runPersona ? runNpcPersonaAgents(state, command, { signal: stage1Signal, prefs }) : []),
      () => (allowPre('rules_adjudicator') ? runRulesAdjudicator(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runMemory ? runMemoryCuratorAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (allowPre('world_pacing') ? runWorldPacingAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runEcology ? runEcologyWeatherDirector(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runGossip ? runRumorGossipScout(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runTelegraph ? runThreatTelegraphDirector(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runCombat ? runCombatChoreographer(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runCompanion ? runCompanionMindAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runAfterlife ? runAfterlifeSpiritDirector(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runMorph ? runMorphDirectorAgent(state, command, { signal: stage1Signal, prefs }) : null),
      () => (runArcana ? runArcanaDirectorAgent(state, command, { spellCast }, { signal: stage1Signal, prefs }) : null),
      () => (runMystery ? runMysteryWeaverAgent(state, command, { signal: stage1Signal, prefs }) : null),
    ], { concurrency, signal: stage1Signal });

    const val = (r) => (r?.status === 'fulfilled' ? r.value?.data || null : null);
    const intent = val(intentRes);
    const emotion = val(emotionRes);
    const spatial = val(spatialRes);
    const npcMinds = val(npcRes);
    const personas = personaRes?.status === 'fulfilled' && Array.isArray(personaRes.value) ? personaRes.value : [];
    const rules = val(rulesRes);
    const memory = val(memRes);
    const pacing = val(pacingRes);
    const ecology = val(ecoRes);
    const gossip = val(gossipRes);
    const telegraph = val(telegraphRes);
    const combat = val(combatRes);
    const companion = val(compRes);
    const afterlife = val(spiritRes);
    const morph = val(morphRes);
    const arcana = val(arcanaRes);
    const mystery = val(mysteryRes);

    const pulse = getWorldPulse();
    const qualityCue = getLastQualityCue();
    const atmosphere = getAtmosphereAnchor();
    const hostilityWatch = getHostilityWatch();
    const factCheck = getLastFactCheck();
    const factCheckNote = factCheck?.severity === 'major' && factCheck?.violations?.[0]?.fixHint
      ? String(factCheck.violations[0].fixHint).slice(0, 140)
      : '';

    const stage1Briefs = [
      formatIntentBrief(intent),
      formatEmotionBrief(emotion),
      formatSpatialBrief(spatial),
      formatNpcBrief(npcMinds),
      formatMemoryCuratorBrief(memory),
      formatPacingBrief(pacing),
      formatAdjudicationBrief(rules),
      formatThreatTelegraphBrief(telegraph),
      formatEcologyBrief(ecology),
      formatRumorBrief(gossip),
      formatCombatBrief(combat),
      formatCompanionBrief(companion),
      formatAfterlifeBrief(afterlife),
      formatMorphBrief(morph),
      formatArcanaBrief(arcana),
      formatMysteryBrief(mystery),
      factCheckNote ? `[FACT CHECK GUARD] ${factCheckNote}` : '',
      hostilityWatch?.note ? `[DE-ESCALATION GUARD] ${hostilityWatch.note.slice(0, 140)}` : '',
      pulse?.brief ? `[WORLD PULSE] ${pulse.brief.slice(0, 140)}` : '',
      qualityCue?.note ? `[QUALITY GUARD] ${qualityCue.note.slice(0, 140)}` : '',
      atmosphere?.sensoryAnchor ? `[SENSORY CONTINUITY] ${atmosphere.sensoryAnchor.slice(0, 120)}` : '',
    ].filter(Boolean);

    const personaBlock = formatNpcPersonaBriefs(personas);
    let sceneDirector = null;
    const remainingMs = timeoutMs - (Date.now() - startedAt);
    if (!smartShed && isAgentEnabled('scene_director', prefs) && stage1Briefs.length >= 3 && remainingMs >= 1100 && !signal?.aborted) {
      emitAgentActivity({ phase: 'pre', activeAgents: ['scene_director'], label: 'Stage 2: Scene Director…' });
      const synSignal = combineSignals(signal, Math.min(1600, remainingMs));
      const synRes = await runSceneDirectorSynthesizer(state, command, stage1Briefs, { signal: synSignal, prefs }).catch(() => null);
      sceneDirector = synRes?.ok ? synRes.data : null;
    }

    const unifiedBlock = formatUnifiedDirectorBrief(sceneDirector);
    const compiled = unifiedBlock
      ? compilePrioritySections([
        { id: 'scene_director', priority: 1, content: unifiedBlock },
        { id: 'fact_check_guard', priority: 1, content: factCheckNote ? `[FACT CHECK GUARD] ${factCheckNote}` : '' },
        { id: 'hostility_guard', priority: 1, content: hostilityWatch?.note ? `[DE-ESCALATION GUARD] ${hostilityWatch.note.slice(0, 140)}` : '' },
        { id: 'npc_personas', priority: 2, content: personaBlock },
      ], 520)
      : compilePrioritySections([
        { id: 'intent', priority: 1, content: formatIntentBrief(intent) },
        { id: 'rules', priority: 1, content: formatAdjudicationBrief(rules) },
        { id: 'fact_check_guard', priority: 1, content: factCheckNote ? `[FACT CHECK GUARD] ${factCheckNote}` : '' },
        { id: 'hostility_guard', priority: 1, content: hostilityWatch?.note ? `[DE-ESCALATION GUARD] ${hostilityWatch.note.slice(0, 140)}` : '' },
        { id: 'afterlife', priority: 1, content: formatAfterlifeBrief(afterlife) },
        { id: 'morph', priority: 1, content: formatMorphBrief(morph) },
        { id: 'emotion', priority: 2, content: formatEmotionBrief(emotion) },
        { id: 'spatial', priority: 2, content: formatSpatialBrief(spatial) },
        { id: 'npc_personas', priority: 2, content: personaBlock },
        { id: 'npc_minds', priority: 2, content: formatNpcBrief(npcMinds) },
        { id: 'telegraph', priority: 2, content: formatThreatTelegraphBrief(telegraph) },
        { id: 'memory', priority: 3, content: formatMemoryCuratorBrief(memory) },
        { id: 'combat', priority: 3, content: formatCombatBrief(combat) },
        { id: 'companion', priority: 3, content: formatCompanionBrief(companion) },
        { id: 'arcana', priority: 3, content: formatArcanaBrief(arcana) },
        { id: 'mystery', priority: 3, content: formatMysteryBrief(mystery) },
        { id: 'ecology', priority: 3, content: formatEcologyBrief(ecology) },
        { id: 'gossip', priority: 4, content: formatRumorBrief(gossip) },
        { id: 'pacing', priority: 4, content: formatPacingBrief(pacing) },
        { id: 'world_pulse', priority: 4, content: pulse?.brief ? `[WORLD PULSE] ${pulse.brief.slice(0, 140)}` : '' },
        { id: 'quality_guard', priority: 4, content: qualityCue?.note ? `[QUALITY GUARD] ${qualityCue.note.slice(0, 140)}` : '' },
        { id: 'atmosphere', priority: 4, content: atmosphere?.sensoryAnchor ? `[SENSORY CONTINUITY] ${atmosphere.sensoryAnchor.slice(0, 120)}` : '' },
      ], 520);

    return {
      enabled: true,
      briefsText: compiled.text.slice(0, 2000),
      results: {
        intent, emotion, spatial, npcMinds, personas, memory, pacing, rules,
        ecology, gossip, telegraph, combat, companion, afterlife, morph, arcana, mystery, sceneDirector,
        pulse, qualityCue, atmosphere, hostilityWatch,
      },
    };
  } finally {
    emitAgentActivity({ phase: 'narrating', activeAgents: [], label: '' });
  }
}

export async function runPostTurnCouncil(state, turnPayload = {}, callbacks = {}, options = {}) {
  const prefs = options.prefs || getAgentCouncilPrefs();
  const { signal, concurrency = 4 } = options;
  if (state?.guidedMode || !prefs?.enabled || signal?.aborted) {
    callbacks.onArtReady?.(null);
    return { active: [] };
  }
  if (prefs?.preset === 'bundled') {
    const res = await runBundledPostTurnCouncil(state, turnPayload.prose || '', { signal, prefs });
    if (res.canon && (res.canon.imageTags || res.canon.cameraShot || res.canon.shouldIllustrate !== undefined)) {
      callbacks.onArtReady?.({
        imageTags: res.canon.imageTags || '',
        imageNegTags: res.canon.imageNegTags || '',
        imageMode: res.canon.imageMode || '',
        cameraShot: res.canon.cameraShot || '',
        expression: res.canon.expression || '',
        lighting: res.canon.lighting || '',
        shouldIllustrate: res.canon.shouldIllustrate ?? Boolean(res.canon.imageTags),
      });
    } else {
      callbacks.onArtReady?.(null);
    }
    if (res.delta) callbacks.onContinuityReady?.(res.delta);
    if (res.canon) {
      callbacks.onFactCheckReady?.(res.canon);
      callbacks.onHostilityReady?.(res.canon);
      callbacks.onProseCriticReady?.(res.canon);
      if (res.canon.outfitTags || res.canon.persistentDetails || res.canon.anatomyMismatch) {
        callbacks.onVisualContinuityReady?.({
          outfitTags: res.canon.outfitTags || '',
          persistentDetails: res.canon.persistentDetails || '',
          anatomyMismatch: Boolean(res.canon.anatomyMismatch),
        });
      }
      if (Array.isArray(res.canon.speechPlan) && res.canon.speechPlan.length > 0) {
        callbacks.onSpeechPlanReady?.(res.canon.speechPlan);
      }
    }
    return { active: ['delta_extractor_bundle', 'canon_quality_bundle'], bundled: true, ...res };
  }
  const active = [];
  const taskFns = [];

  const schedule = (id, shouldRun, runner, cb) => {
    if (!isAgentEnabled(id, prefs) || !shouldRun) return false;
    active.push(id);
    taskFns.push(() => runner().then(res => {
      const payload = Array.isArray(res) ? res : (res?.data || null);
      cb?.(payload);
      return res;
    }).catch(() => { if (id === 'art_director') cb?.(null); }));
    return true;
  };

  // Priority 1: Art Director -> ComfyUI, Continuity, Extraction Verifier, Fact-Checker, Hostility Safety
  if (!schedule('art_director', true, () => runArtDirector(state, turnPayload, { signal, prefs }), callbacks.onArtReady)) {
    callbacks.onArtReady?.(null);
  }
  schedule('continuity', true, () => runContinuityAuditor(state, turnPayload, { signal, prefs }), callbacks.onContinuityReady);
  schedule('extraction_verifier', shouldRunExtractionVerifier(turnPayload), () => runExtractionVerifierAgent(state, turnPayload, { signal, prefs }), callbacks.onExtractionVerifyReady);
  const localNli = auditCanonLocally(turnPayload.prose || '', {
    deadNpcs: Object.entries(state?.npcMemory || {}).filter(([, m]) => m?.dead).map(([n]) => n),
    hiddenSecrets: Object.keys(state?.visibilityTags?.curses || {}).filter(k => state.visibilityTags.curses[k] === 'hidden'),
  });
  const nliProfile = selectNliQuantization({ hasShaderF16: false });
  if (!localNli.passed) {
    callbacks.onFactCheckReady?.({
      severity: 'major',
      localNli: true,
      profile: nliProfile,
      violations: localNli.violations.map(v => ({ fixHint: v.detail, ...v })),
    });
  } else {
    // Local NLI passed cleanly — skip the 6,000 ms external fact_checker LLM call!
    callbacks.onFactCheckReady?.({ severity: 'none', localNli: true, profile: nliProfile, violations: [] });
  }
  schedule('fact_checker', !localNli.passed, () => runFactCheckerAgent(state, turnPayload, { signal, prefs }), callbacks.onFactCheckReady);
  schedule('hostility_safety_auditor', true, () => runHostilitySafetyAuditor(state, turnPayload, { signal, prefs }), callbacks.onHostilityReady);
  schedule('visual_continuity_auditor', true, () => runVisualContinuityAuditor(state, turnPayload, { signal, prefs }), callbacks.onVisualContinuityReady);
  // Priority 2: Social, Body, Clues, Vows, Atlas, Loot, Voices
  schedule('relationship_detector', shouldRunRelationshipDetector(state, turnPayload), () => runRelationshipDetector(state, turnPayload, { signal, prefs }), callbacks.onRelationshipReady);
  schedule('body_identity_detector', true, () => runBodyIdentityDetector(state, turnPayload, { signal, prefs }), callbacks.onBodyReady);
  schedule('quest_detective', shouldRunQuestDetective(state, turnPayload), () => runQuestDetective(state, turnPayload, { signal, prefs }), callbacks.onQuestDetectiveReady);
  schedule('vow_goal_tracker', shouldRunVowGoalTracker(state), () => runVowGoalTracker(state, turnPayload, { signal, prefs }), callbacks.onVowGoalReady);
  schedule('cartographer', shouldRunCartographer(state, turnPayload), () => runCartographerAgent(state, turnPayload, { signal, prefs }), callbacks.onCartographerReady);
  schedule('loot_inventory_auditor', shouldRunLootAuditor(state, turnPayload), () => runLootInventoryAuditor(state, turnPayload, { signal, prefs }), callbacks.onLootAuditReady);
  const ttsAllowsVoice = prefs?.preset === 'full' || getLocalTtsSettings().enabled;
  schedule('dialogue_voice_director', ttsAllowsVoice && shouldRunDialogueVoiceDirector(turnPayload.prose), () => runDialogueVoiceDirector(state, turnPayload, { signal, prefs }), callbacks.onSpeechPlanReady);
  // Priority 3: Choices, Critic, Clocks, Codex Lore, Atmosphere, World Sim, Factions, Offscreen NPCs, Chronicler
  schedule('choice_architect', true, () => runChoiceArchitect(state, turnPayload, { signal, prefs }), callbacks.onChoicesReady);
  schedule('prose_critic', true, () => runProseCritic(state, turnPayload, { signal, prefs }), callbacks.onProseCriticReady);
  schedule('clock_tension_detector', shouldRunClockTensionDetector(state, turnPayload), () => runClockTensionDetector(state, turnPayload, { signal, prefs }), callbacks.onClockTensionReady);
  schedule('codex_lore_curator', shouldRunCodexLoreCurator(state, turnPayload), () => runCodexLoreCurator(state, turnPayload, { signal, prefs }), callbacks.onCodexLoreReady);
  schedule('atmosphere_director', shouldRunAtmosphereDirector(state, turnPayload), () => runAtmosphereDirector(state, turnPayload, { signal, prefs }), callbacks.onAtmosphereReady);
  schedule('world_simulator', shouldRunWorldSimulator(state, turnPayload), () => runWorldSimulator(state, { signal, prefs }), callbacks.onWorldSimReady);
  schedule('faction_diplomat', shouldRunFactionDiplomat(state, turnPayload), () => runFactionDiplomatAgent(state, turnPayload, { signal, prefs }), callbacks.onFactionDiplomatReady);
  schedule('npc_agenda_simulator', shouldRunNpcAgendaSimulator(state, turnPayload), () => runNpcAgendaSimulator(state, turnPayload, { signal, prefs }), callbacks.onNpcAgendaSimReady);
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
