export {
  AGENT_SPECS, AGENT_IDS, COUNCIL_PRESETS,
  getAgentCouncilPrefs, setAgentCouncilPrefs, isAgentEnabled,
  recordAgentTrace, getAgentTraces, clearAgentTraces, getAgentMetrics,
  setWorldPulse, getWorldPulse, setLastQualityCue, getLastQualityCue,
  setAtmosphereAnchor, getAtmosphereAnchor, setLastFactCheck, getLastFactCheck,
  setHostilityWatch, getHostilityWatch, setVisualContinuity, getVisualContinuity, emitAgentActivity,
} from './registry.js';

export { parseAgentJson, resetAgentCircuitBreaker, runSpecialistAgent } from './client.js';
export { runPooledTasks, markProviderCooldown, isProviderCoolingDown, resetProviderCooldowns } from './pool.js';
export { KOKORO_VOICE_MAP, voiceHintToKokoroVoice, scrubVisibleSecrets, getLastNarration, combineSignals } from './shared.js';

export {
  formatIntentBrief, formatNpcBrief, formatPacingBrief,
  runIntentAgent, runNpcDirectorAgent, runWorldPacingAgent,
} from './specialists-pre.js';

export {
  selectPresentNpcNames, runNpcPersonaAgents, formatNpcPersonaBriefs,
  runRulesAdjudicator, formatAdjudicationBrief,
  shouldRunCombatChoreographer, runCombatChoreographer, formatCombatBrief,
  shouldRunAfterlifeDirector, runAfterlifeSpiritDirector, formatAfterlifeBrief,
} from './specialists-adjudication.js';

export {
  shouldRunCompanionMind, runCompanionMindAgent, formatCompanionBrief, runCompanionCampfireAgent,
  shouldRunQuestDetective, runQuestDetective,
  shouldRunAtmosphereDirector, runAtmosphereDirector,
} from './specialists-systems.js';

export {
  shouldRunChronicler, runContinuityAuditor, runArtDirector,
  runChoiceArchitect, runChroniclerAgent,
} from './specialists-post.js';

export {
  shouldRunRelationshipDetector, runRelationshipDetector,
  runBodyIdentityDetector, shouldRunDialogueVoiceDirector, runDialogueVoiceDirector,
} from './specialists-social.js';

export {
  shouldRunCartographer, runCartographerAgent,
  shouldRunLootAuditor, runLootInventoryAuditor,
  shouldRunWorldSimulator, runWorldSimulator, runProseCritic,
} from './specialists-world.js';

export {
  shouldRunMemoryCurator, runMemoryCuratorAgent, formatMemoryCuratorBrief,
  shouldRunMorphDirector, runMorphDirectorAgent, formatMorphBrief,
  shouldRunArcanaDirector, runArcanaDirectorAgent, formatArcanaBrief,
  runSceneDirectorSynthesizer, formatUnifiedDirectorBrief,
  runFactCheckerAgent, shouldRunFactionDiplomat, runFactionDiplomatAgent,
  shouldRunMysteryWeaver, runMysteryWeaverAgent, formatMysteryBrief,
  shouldRunExtractionVerifier, runExtractionVerifierAgent,
} from './specialists-deep.js';

export {
  runLoreOracleAgent, runShopkeeperAgent, runHintStrategistAgent,
  runCharacterArchitectAgent, runDuelOpponentAgent, runGmCoachAgent,
} from './specialists-interactive.js';

export {
  runEmotionToneDetector, formatEmotionBrief,
  runSpatialStageDirector, formatSpatialBrief,
  shouldRunEcologyDirector, runEcologyWeatherDirector, formatEcologyBrief,
  shouldRunRumorGossipScout, runRumorGossipScout, formatRumorBrief,
  shouldRunThreatTelegraph, runThreatTelegraphDirector, formatThreatTelegraphBrief,
} from './specialists-scene.js';

export {
  shouldRunVowGoalTracker, runVowGoalTracker,
  shouldRunClockTensionDetector, runClockTensionDetector,
  runHostilitySafetyAuditor, runVisualContinuityAuditor,
  shouldRunCodexLoreCurator, runCodexLoreCurator,
  shouldRunNpcAgendaSimulator, runNpcAgendaSimulator,
} from './specialists-audit.js';

export {
  runDreamCampfireWeaver, runContractBoardCurator,
  runItemAppraiserAgent, runCodexHistorianAgent,
} from './specialists-modals.js';

export {
  runPreTurnCouncil, runPostTurnCouncil,
  buildContinuityPatch, buildRelationshipPatch, buildBodyIdentityPatch,
  buildCartographerPatch, buildLootAuditPatch, buildFactionDiplomatPatch,
  buildQuestDetectivePatch, buildAtmospherePatch, buildCompanionPatch,
  buildPersonaAgendaPatch, buildExtractionVerifierPatch,
  buildVowGoalPatch, buildClockTensionPatch, buildVisualContinuityPatch,
  buildCodexLorePatch, buildOffscreenAgendaPatch,
} from './orchestrator.js';
