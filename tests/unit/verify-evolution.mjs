import { runChoices } from './suites/evolution/choices.mjs';
import { runPersistence } from './suites/evolution/persistence.mjs';
import { runTimeline } from './suites/evolution/timeline.mjs';
import { runArt } from './suites/evolution/art.mjs';
import { runTurns } from './suites/evolution/turns.mjs';
import { runAdventure } from './suites/evolution/adventure.mjs';
import { runIntegrity } from './suites/evolution/integrity.mjs';
import { runRaces } from './suites/evolution/races.mjs';
import { runAgents } from './suites/evolution/agents.mjs';
import { runAgentsWave6 } from './suites/evolution/agents-wave6.mjs';
import { runWave2 } from './suites/evolution/wave2.mjs';
import { runWave3 } from './suites/evolution/wave3.mjs';
import { runWave4 } from './suites/evolution/wave4.mjs';
import { runCombatV3 } from './suites/evolution/combat-v3.mjs';
import { runVolume2 } from './suites/evolution/vol2.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
};

const server = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

const { reducer, initialState } = await server.ssrLoadModule('/app/state/reducer.js');
const { Store } = await server.ssrLoadModule('/media/saves/storage.js');
const { buildOpenWorld } = await server.ssrLoadModule('/engine/core/world-genesis.js');
const { buildSystemPrompt, buildFrozenSystemPrefix, compressWorldState, buildMinimalPrompt, estimateTokenCount } = await server.ssrLoadModule('/ai/narrator/ai-prompt.js');
const { buildChronicleMemory, filterVisibleSecrets } = await server.ssrLoadModule('/engine/memory/chronicle-memory.js');
const { parseStateBlock, stripNarrativeArtifacts } = await server.ssrLoadModule('/ai/narrator/ai-parser.js');
const { buildActionChoices, fallbackActionChoices, isStallingChoice, isNearDuplicateChoice, analyzeStoryMomentum } = await server.ssrLoadModule('/engine/world/action-choices.js');
const { sanitizeStateDelta } = await server.ssrLoadModule('/engine/extraction/schema-gate.js');
const { STATE_DELIMITER, splitDelimitedReply, PROVIDER_CAPABILITIES } = await server.ssrLoadModule('/ai/routing/ai-adapters.js');
const { computeStatePatch, applyStatePatch } = await server.ssrLoadModule('/engine/rules/patch-undo.js');
const { createSeededRng, stableStateHash } = await server.ssrLoadModule('/engine/rules/prng.js');
const { storeMediaBlob, exportCampaignBundle, buildZipArchive, crc32 } = await server.ssrLoadModule('/media/saves/db.js');
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveEnemyTurn, evaluateEnemyMorale, resolveNonLethalDefeat, resolveStrainFallout } = await server.ssrLoadModule('/engine/rules/tactical-open.js');
const { TRANSFORMATION_TREES, findTransformationStage, getActiveTransformationSummary, getActiveTransformationBuild, getNextStageInTree } = await server.ssrLoadModule('/engine/world/transformations.js');
const { runFourInSixFactionTurns } = await server.ssrLoadModule('/engine/world/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie, projectGraphToViewport } = await server.ssrLoadModule('/engine/world/world-graph.js');
const { salvageShardYield, forgeAffixOnItem, FORGE_AFFIXES, goldToCredits, creditsToGold, getSpeciesAttitudeMarketMultiplier } = await server.ssrLoadModule('/engine/world/salvage-forge.js');
const { maxGambitSlotsForRank, evaluateCompanionGambit, executeCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/engine/world/companions.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/media/saves/chronicle-export.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/media/saves/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/engine/rules/mod-loader.js');
const { scanProseSlop, buildSlopFeedback, TIER1_SLOP_PHRASES } = await server.ssrLoadModule('/ai/narrator/slop-guard.js');
const { retrieveRelevantMemories, buildMemoryDocuments } = await server.ssrLoadModule('/engine/memory/rag-index.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/media/audio/ambient.js');
const { getRestOptions } = await server.ssrLoadModule('/engine/rules/rest-rules.js');
const { rollDirectorEvent } = await server.ssrLoadModule('/engine/core/director.js');
const { requestStory, narrateStreamWithRetry, narrateStream, buildTurnPrompt, readNarration, resolveTurnSampling } = await server.ssrLoadModule('/ai/narrator/ai-narrate.js');
const { buildChatBody, getConfig, setNarratorPrefs, requestRuleTip, reviewInventory } = await server.ssrLoadModule('/ai/routing/ai-config.js');
const { buildNovaFurryWorkflow, buildNovaFurryNegativePrompt, buildWorldMapWorkflow, COMFY_QUALITY_PRESETS } = await server.ssrLoadModule('/media/comfy/comfyui.js');
const { detectCharacterForm, detectAcquiredGold, detectAcquiredItems, detectLocationChange } = await server.ssrLoadModule('/engine/extraction/narrative-parser.js');
const { parseLooseJson } = await server.ssrLoadModule('/engine/extraction/legacy-narration/artifacts.js');
const { advanceWeatherMarkov, getLocationAtmosphere } = await server.ssrLoadModule('/engine/world/ecology/ecology.js');
const { computeMarketSnapshot } = await server.ssrLoadModule('/engine/world/economy/market-sim.js');
const { queryEvidenceForSubject, findUnlinkedClueCluster } = await server.ssrLoadModule('/engine/memory/evidence-graph.js');
const { getWitnessScopedEvents } = await server.ssrLoadModule('/engine/world/society/witness-network.js');
const { evaluateEnvironmentAffordances } = await server.ssrLoadModule('/engine/rules/survival.js');
const { generateShopMagic } = await server.ssrLoadModule('/engine/world/item-generator.js');
const { getMonster } = await server.ssrLoadModule('/engine/world/systems.js');
const { createZoneChemistryState, applyZoneChemistry, tickZoneChemistry, summarizeZoneChemistry } = await server.ssrLoadModule('/engine/rules/zone-chemistry.js');
const { createAnatomyGraph, applyAnatomyMutation, computeAveragedLimbAc, compileAnatomyBooruTags } = await server.ssrLoadModule('/engine/world/anatomy-graph.js');
const { createSocialDuel, resolveSocialExchange, getSignatureTraits, getPracticeAffordances } = await server.ssrLoadModule('/engine/rules/social-duel.js');
const { interpretFreeTextIntent } = await server.ssrLoadModule('/engine/world/action-spec.js');
const { followIdentity, restoreIdentity } = await server.ssrLoadModule('/engine/world/hero-continuity.js');
const { createBattlefieldZones, moveEntityZone, shoveEntityZone } = await server.ssrLoadModule('/engine/rules/combat/zones.js');
const { applyWeaponMasteryInCombat } = await server.ssrLoadModule('/engine/rules/combat/masteries.js');
const { generateTelegraphedIntent, checkIntentDisruption, applyMookOverflowDamage, tickCombatObjective, resolveCleanFlee, rollStuntDeed } = await server.ssrLoadModule('/engine/rules/combat/intents.js');
const { classifyThreeBandOutcome } = await server.ssrLoadModule('/engine/turn/rolls.js');
const { rollReaction2d6 } = await server.ssrLoadModule('/engine/rules/tactical-open.js');
const { resolveFlashback, computeZoneClaimBonuses } = await server.ssrLoadModule('/engine/rules/flashbacks.js');
const { mergePreTurnBriefs } = await server.ssrLoadModule('/engine/turn/merge-briefs.js');
const { buildSharedScenePrefix } = await server.ssrLoadModule('/ai/agents/bundles.js');
const { buildLocalSamplerConfig, validateLocalQuantization } = await server.ssrLoadModule('/ai/routing/local-adapters.js');
const { recordBiTemporalFact, invalidateBiTemporalFact, queryEvidenceAtTurn, queryWitnessBelief } = await server.ssrLoadModule('/engine/memory/evidence-graph.js');
const { rankNodesWithPPR, queryAssociativeMemories } = await server.ssrLoadModule('/engine/memory/ppr-ranker.js');
const { runSleepConsolidation } = await server.ssrLoadModule('/engine/turn/sleep-consolidation.js');
const { createIntensityDirectorState, advanceIntensityFsm, computeThreatPointBudget, selectDramaticBeat } = await server.ssrLoadModule('/engine/core/intensity-director.js');
const { createAffordanceWorld, executeAffordanceAction, listLegalAffordances, generateDungeonGrid, computeShadowcastFov } = await server.ssrLoadModule('/engine/core/affordance-graph.js');
const { evaluateRuleElements, applyBattleFormRules, detectDecisiveModifiers } = await server.ssrLoadModule('/engine/rules/rule-elements.js');
const { selectStorylet, selectNextTopic, buildSkeinHeatmap, createInkBridge } = await server.ssrLoadModule('/engine/world/ink-storylets.js');
const { simulateWorldLegends, promoteNemesis } = await server.ssrLoadModule('/engine/world/legends-nemesis.js');
const { buildControlVectorArgs, buildSpeculativeConfig, buildSafeLoraSlotRequest, healPromptBoundary } = await server.ssrLoadModule('/ai/routing/local-control.js');
const { isModelAllowedForLane, selectProviderForLane } = await server.ssrLoadModule('/ai/routing/providers-v2.js');
const { scoreRlvrRollout, computeGroupAdvantages } = await server.ssrLoadModule('/engine/turn/rlvr-oracle.js');
const { computeExpectedAttackEv, resolveRecallKnowledge } = await server.ssrLoadModule('/engine/rules/pf2e-actions.js');
const { resolveMythrasDifferential, createPostureState, applyPostureDamage } = await server.ssrLoadModule('/engine/rules/mythras-effects.js');
const { resolveCairnAutoHit, applyDeprivationFatigue } = await server.ssrLoadModule('/engine/rules/cairn-odd.js');
const { createReactorState, applyReactorHeat, triggerOvercharge } = await server.ssrLoadModule('/engine/rules/helios-heat.js');
const { computeMaxStaminaTurns, resolveBlindDuelScript } = await server.ssrLoadModule('/engine/rules/stamina-cards.js');
const { resolveSpontaneousSpell, rollBrindlewoodTheorize } = await server.ssrLoadModule('/engine/rules/spontaneous-magic.js');
const { createFactionEntity, runFactionAssetTurn, updateRegionalCommodityPrice } = await server.ssrLoadModule('/engine/world/factions-assets.js');
const { evaluateUtilityCurve, rankUtilityActions, planGoapActions } = await server.ssrLoadModule('/engine/world/tactical-ai.js');
const { createFloorState, selectNextNpcSpeaker } = await server.ssrLoadModule('/engine/world/society/floor-control.js');
const { resolveStanceModifier } = await server.ssrLoadModule('/engine/world/society/stances.js');
const { selectConsistencyAdapter, buildDmd2FastSampler } = await server.ssrLoadModule('/media/comfy/consistency.js');
const { selectLocalTtsBackend, planVramBudget } = await server.ssrLoadModule('/media/audio/paralinguistic-tts.js');
const { computeHrtfCoordinates, computeAdaptiveAudioMix } = await server.ssrLoadModule('/media/audio/spatial-foley.js');
const { createVadGate, stepVadGate, estimateVoiceTurnaroundMs } = await server.ssrLoadModule('/media/audio/moonshine-stt.js');
const { validateCartridgeManifest, auditCartridgeScript } = await server.ssrLoadModule('/engine/world/cartridge-sandbox.js');
const { prepareTurnDraft, commitTurnDraft, claimEligibleReward, buildStructuredRecap, buildSpellPreEvents, buildLocalFallbackReply } = await server.ssrLoadModule('/engine/core/turn-engine.js');
const { buildDawnEvents } = await server.ssrLoadModule('/engine/core/dawn.js');
const { evaluateTransformationDefense } = await server.ssrLoadModule('/engine/turn/transformation.js');
const { STORY_ROUTES, AGENT_ROUTES, ALLOWED_AGENT_IDS } = await server.ssrLoadModule('/ai/routing/text-providers.js');
const {
  AGENT_IDS,
  COUNCIL_PRESETS,
  resetAgentCircuitBreaker,
  runPreTurnCouncil,
  runPostTurnCouncil,
  buildContinuityPatch,
  buildRelationshipPatch,
  buildBodyIdentityPatch,
  buildCartographerPatch,
  buildLootAuditPatch,
  voiceHintToKokoroVoice,
  setWorldPulse,
  getWorldPulse,
  setLastQualityCue,
  getLastQualityCue,
  setLastFactCheck,
  getLastFactCheck,
  setHostilityWatch,
  getHostilityWatch,
  setVisualContinuity,
  getVisualContinuity,
  runLoreOracleAgent,
  runShopkeeperAgent,
  runHintStrategistAgent,
  runCharacterArchitectAgent,
  runDuelOpponentAgent,
  runNpcPersonaAgents,
  runFactCheckerAgent,
  buildFactionDiplomatPatch,
  buildQuestDetectivePatch,
  buildAtmospherePatch,
  buildCompanionPatch,
  buildPersonaAgendaPatch,
  buildExtractionVerifierPatch,
  buildVowGoalPatch,
  buildClockTensionPatch,
  buildVisualContinuityPatch,
  buildCodexLorePatch,
  buildOffscreenAgendaPatch,
  runSpecialistAgent,
  runDreamCampfireWeaver,
  runContractBoardCurator,
  runItemAppraiserAgent,
  runCodexHistorianAgent,
  shouldRunMysteryWeaver,
  shouldRunExtractionVerifier,
  runPooledTasks,
  markProviderCooldown,
  isProviderCoolingDown,
  resetProviderCooldowns,
  runGmCoachAgent,
  runArtDirector,
  runChroniclerAgent,
  clearAgentTraces,
  getAgentTraces,
  getAgentMetrics,
  setAgentCouncilPrefs,
} = await server.ssrLoadModule('/ai/agents/index.js');
const { beginAtMarket } = await server.ssrLoadModule('/engine/core/dock-clerk-adventure.js');
const { upsertOffer, transitionOffer, summarizeOffersForPrompt } = await server.ssrLoadModule('/engine/world/society/offers.js');
const { buildDynamicWorldMapPrompt } = await server.ssrLoadModule('/media/prompts/composition.js');
const { putSaveRecord, getSaveRecord } = await server.ssrLoadModule('/media/saves/db.js');
const { classifySceneBeat, detectBeatLoop } = await server.ssrLoadModule('/engine/extraction/legacy-narration/beats.js');
const { resolveUpscalerForStyle } = await server.ssrLoadModule('/media/comfy/render-profiles.js');
const { scoreSceneVisualDelta } = await server.ssrLoadModule('/media/prompts/scene.js');
const { selectTtsVoiceForSegment, splitSpeechSegments } = await server.ssrLoadModule('/media/audio/tts-local.js');
const { tryHandleLocalCommand } = await server.ssrLoadModule('/app/presenters/game/localCommands.js');
const { buildDockClerkOpeningReply, resolveDockClerkGuidedTurn, getClassCylinderClue, DOCK_CLERK_BOUNTY_ID } = await server.ssrLoadModule('/engine/core/dock-clerk-adventure.js');
const {
  characterPortraitSignature,
  generateCharacterPortraitPrompt,
  generateSceneImagePrompt,
  currentScenePrompt,
  proseToBooruTags,
  inferSpeciesTexture,
  extractFeralColorCues,
  sanitizeGmImageTags,
  finalizePromptTags,
  buildDuoSubjectConditioning,
  applyComfyPreset,
  getComfySettings,
} = await server.ssrLoadModule('/media/prompts/media.js');
const {
  detectPromptFamily,
  detectPredictionType,
  checkLoraCompatibility,
  adaptPromptForFamily,
  isFullFeralForm,
  resolveRenderMode,
  resolveRenderProfile,
  pickNextBatchedJob,
  setModeOverride,
  resetModeOverrides,
} = await server.ssrLoadModule('/media/comfy/render-profiles.js');
const { castSpell, canCastSpell } = await server.ssrLoadModule('/engine/rules/spellbook.js');
const { heroPosture, snapshotHeroIdentity, describeWitnessIdentityGap } = await server.ssrLoadModule('/engine/world/society/witness-identity.js');
const { translateRealmContext } = await server.ssrLoadModule('/engine/world/realm-lens.js');
const { computeTurnChangeMask } = await server.ssrLoadModule('/ai/agents/shared.js');
const { buildObsidianCanvasJson, exportMarkdownBinderZip } = await server.ssrLoadModule('/media/saves/campaign-export.js');
const { parseZipArchive } = await server.ssrLoadModule('/media/saves/zip.js');
const { buildPurchasedItem } = await server.ssrLoadModule('/engine/world/economy/shop.js');
const { extractProseEntities } = await server.ssrLoadModule('/engine/extraction/entity-extractor.js');
const { detectComfyCapabilities } = await server.ssrLoadModule('/media/comfy/comfyui.js');
const { getSpellsForClass } = await server.ssrLoadModule('/engine/rules/class-spells.js');
const { getSpell } = await server.ssrLoadModule('/engine/rules/spellbook.js');
const { evaluateNarrativeCallings } = await server.ssrLoadModule('/engine/world/callings.js');
const { pruneUnreferencedMedia } = await server.ssrLoadModule('/media/saves/db.js');
const { buildPrintableChronicleHtmlAsync } = await server.ssrLoadModule('/media/saves/chronicle-export.js');
const { duckAmbient } = await server.ssrLoadModule('/media/audio/ambient.js');
const { clearCampaignCouncilCues } = await server.ssrLoadModule('/ai/agents/registry.js');
const { isCalmAction } = await server.ssrLoadModule('/engine/core/director.js');
const { patchByteSize } = await server.ssrLoadModule('/engine/rules/patch-undo.js');
const { generateItem } = await server.ssrLoadModule('/engine/world/item-generator.js');
const { armorClassWithEquipment } = await server.ssrLoadModule('/app/state/equipment.js');
const { quoteTravelRoutes } = await server.ssrLoadModule('/engine/world/route-quote.js');

const clone = (value) => JSON.parse(JSON.stringify(value));
const rng = createSeededRng(90210);
const pick = (list) => list[Math.floor(rng() * list.length)];
const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));
const base = () => {
  const state = clone(initialState);
  state.character = { ...state.character, name: 'Talia', class: 'Warrior', race: 'Human', hp: 30, maxHp: 30, stats: { str: 14, dex: 16, con: 14, int: 10, wis: 12, cha: 10 } };
  state.story = { id: 'evo_test', title: 'Evolution Test', startPrompt: 'A living world.', seed: { villain: 'The Hollow Regent', faction: 'Silver Concord', artifact: 'Sunwell Crown', secret: 'the crown remembers' } };
  state.inventory = [];
  state.equipment = {};
  state.attunedItems = [];
  state.quarters = [];
  state.currentLocation = 'Aurelia Crossing';
  state.locationEnvironment = 'town';
  state.worldGraph = buildOpenWorld(4242).worldGraph;
  state.worldClocks = buildOpenWorld(4242).worldClocks;
  state.factions = buildOpenWorld(4242).factions;
  return state;
};

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const PASSIVE_LEGACY = [
  'Look more closely at the scene',
  'Look again at Aurelia Crossing',
  'Study the signs around Aurelia Crossing',
  'Move carefully through Aurelia Crossing',
  'Read the nearest person’s intent',
  'Ask a direct question about what is happening',
  'Search for something out of place',
  'Sense for a magical trace',
  'Take stock of the situation',
  'Watch and wait',
  'Reconsider what you were told',
];

await runChoices({
  test, PASSIVE_LEGACY, assert, isStallingChoice, base,
  pick, rng, fallbackActionChoices, isNearDuplicateChoice, buildActionChoices,
  sanitizeStateDelta, randInt, parseStateBlock, stripNarrativeArtifacts, STATE_DELIMITER,
  splitDelimitedReply, buildSystemPrompt, buildMinimalPrompt, buildChronicleMemory, compressWorldState,
  filterVisibleSecrets, buildFrozenSystemPrefix, estimateTokenCount,
});
await runPersistence({
  test, base, Store, assert, storage,
  clone, stableStateHash, buildMinimalPngBytes, storeMediaBlob, exportCampaignBundle,
  buildZipArchive, crc32, buildOpenWorld, createSeededRng, pick,
  randInt, rng, rollDirectorEvent, initialState, reducer,
  narrateStreamWithRetry, narrateStream,
});
await runTimeline({
  test, clone, randInt, computeStatePatch, assert,
  applyStatePatch, rng, pick, derivePositionAndEffect, getEnemyNextIntent,
  getBossVillainAction, resolveStrainFallout, TRANSFORMATION_TREES, findTransformationStage, getActiveTransformationSummary,
  getNextStageInTree, buildOpenWorld, runFourInSixFactionTurns, getPointcrawlRoutes, rollOverloadedHazardDie,
  maxGambitSlotsForRank, evaluateCompanionGambit, advanceSimAdventurers, salvageShardYield, FORGE_AFFIXES,
  forgeAffixOnItem, goldToCredits, creditsToGold, buildMinimalPngBytes, base,
  buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer, buildPrintableChronicleHtml,
  validateModPack, applyJsonPatchPack, TIER1_SLOP_PHRASES, scanProseSlop, buildSlopFeedback,
  retrieveRelevantMemories, buildMemoryDocuments, PROVIDER_CAPABILITIES, resolveAutoAmbient, getRestOptions,
  analyzeStoryMomentum, buildNovaFurryWorkflow, buildWorldMapWorkflow,
});
await runArt({
  test, buildNovaFurryWorkflow, COMFY_QUALITY_PRESETS, assert, applyComfyPreset,
  getComfySettings, inferSpeciesTexture, generateCharacterPortraitPrompt, buildNovaFurryNegativePrompt, buildDuoSubjectConditioning,
  proseToBooruTags, generateSceneImagePrompt, detectPromptFamily, adaptPromptForFamily, isFullFeralForm,
  resolveRenderMode, resetModeOverrides, setModeOverride, resolveRenderProfile, pickNextBatchedJob,
  extractFeralColorCues, sanitizeGmImageTags, finalizePromptTags, detectPredictionType, checkLoraCompatibility,
  sanitizeStateDelta, base, prepareTurnDraft, commitTurnDraft, currentScenePrompt,
  reducer, readNarration, requestRuleTip, reviewInventory, buildTurnPrompt,
  clone, resolveTurnSampling, setNarratorPrefs, getConfig, scanProseSlop,
  buildSlopFeedback, buildChatBody,
});
await runTurns({
  test, assert, detectAcquiredGold, detectCharacterForm, createSeededRng,
  generateShopMagic, getMonster, base, resolveEnemyTurn, evaluateEnemyMorale,
  resolveNonLethalDefeat, reducer, getActiveTransformationBuild, buildOpenWorld, getSpeciesAttitudeMarketMultiplier,
  fallbackActionChoices, createZoneChemistryState, applyZoneChemistry, summarizeZoneChemistry, tickZoneChemistry,
  createAnatomyGraph, applyAnatomyMutation, computeAveragedLimbAc, compileAnatomyBooruTags, createSocialDuel,
  resolveSocialExchange, getSignatureTraits, getPracticeAffordances, requestStory, commitTurnDraft,
  prepareTurnDraft, buildSpellPreEvents, castSpell, canCastSpell, buildLocalFallbackReply,
  STATE_DELIMITER, buildActionChoices, interpretFreeTextIntent, claimEligibleReward, buildDawnEvents,
  Store, stableStateHash,
});
await runAdventure({
  test, base, Store, assert, commitTurnDraft,
  buildDockClerkOpeningReply, prepareTurnDraft, resolveDockClerkGuidedTurn, DOCK_CLERK_BOUNTY_ID, buildActionChoices,
  getClassCylinderClue, characterPortraitSignature, buildStructuredRecap, clone, buildOpenWorld,
  projectGraphToViewport, createAnatomyGraph, applyAnatomyMutation, generateCharacterPortraitPrompt, applyZoneChemistry,
  createZoneChemistryState, reducer, buildTurnPrompt, estimateTokenCount, executeCompanionGambit,
  sanitizeStateDelta,
});
await runIntegrity({
  test, assert, clone, initialState, reducer, Store, storage,
  prepareTurnDraft, commitTurnDraft, parseStateBlock, STATE_DELIMITER,
  evaluateTransformationDefense, requestStory, STORY_ROUTES,
  characterPortraitSignature, generateCharacterPortraitPrompt, generateSceneImagePrompt,
  beginAtMarket, resolveDockClerkGuidedTurn,
  upsertOffer, transitionOffer, summarizeOffersForPrompt,
  applyComfyPreset, resolveRenderProfile, proseToBooruTags, buildDynamicWorldMapPrompt,
  buildMemoryDocuments,
});
await runRaces({
  test, assert, putSaveRecord, getSaveRecord,
  sanitizeStateDelta, classifySceneBeat, detectBeatLoop,
  resolveUpscalerForStyle, scoreSceneVisualDelta,
  selectTtsVoiceForSegment, splitSpeechSegments,
  tryHandleLocalCommand,
});
await runAgents({
  test, assert, base, reducer, AGENT_ROUTES, AGENT_IDS, COUNCIL_PRESETS, buildTurnPrompt,
  resetAgentCircuitBreaker, runPreTurnCouncil, runPostTurnCouncil,
  buildContinuityPatch, buildRelationshipPatch, buildBodyIdentityPatch,
  buildCartographerPatch, buildLootAuditPatch, voiceHintToKokoroVoice,
  setWorldPulse, getWorldPulse, setLastQualityCue, getLastQualityCue,
  setLastFactCheck, getLastFactCheck,
  runLoreOracleAgent, runShopkeeperAgent, runHintStrategistAgent,
  runCharacterArchitectAgent, runDuelOpponentAgent,
  runNpcPersonaAgents, runFactCheckerAgent, buildFactionDiplomatPatch,
  buildQuestDetectivePatch, buildAtmospherePatch, buildCompanionPatch,
  buildPersonaAgendaPatch, buildExtractionVerifierPatch,
  shouldRunMysteryWeaver, shouldRunExtractionVerifier,
  detectAcquiredItems, detectLocationChange, detectCharacterForm, detectAcquiredGold, parseLooseJson,
  advanceWeatherMarkov, getLocationAtmosphere, computeMarketSnapshot,
  queryEvidenceForSubject, findUnlinkedClueCluster, getWitnessScopedEvents, evaluateEnvironmentAffordances,
  runPooledTasks, markProviderCooldown, isProviderCoolingDown, resetProviderCooldowns,
  runGmCoachAgent,
  runArtDirector, runChroniclerAgent,
  clearAgentTraces, getAgentTraces, getAgentMetrics, setAgentCouncilPrefs,
});
await runAgentsWave6({
  test, assert, base, reducer, AGENT_IDS, ALLOWED_AGENT_IDS,
  resetAgentCircuitBreaker, setAgentCouncilPrefs, runPreTurnCouncil, runPostTurnCouncil,
  setHostilityWatch, getHostilityWatch, setVisualContinuity, getVisualContinuity,
  buildVowGoalPatch, buildClockTensionPatch, buildVisualContinuityPatch,
  buildCodexLorePatch, buildOffscreenAgendaPatch,
  runDreamCampfireWeaver, runContractBoardCurator, runItemAppraiserAgent, runCodexHistorianAgent,
  runSpecialistAgent, requestStory, resetProviderCooldowns, generateSceneImagePrompt,
});
await runWave2({
  test, assert, base, prepareTurnDraft, commitTurnDraft,
  heroPosture, snapshotHeroIdentity, describeWitnessIdentityGap,
  translateRealmContext, computeTurnChangeMask,
  resetAgentCircuitBreaker, setAgentCouncilPrefs, runPreTurnCouncil,
  buildObsidianCanvasJson, exportMarkdownBinderZip, parseZipArchive,
  buildPrintableChronicleHtml, buildPurchasedItem, buildSpellPreEvents, castSpell, canCastSpell,
});
await runWave3({
  test, assert, base, buildStructuredRecap, isCalmAction,
  markProviderCooldown, isProviderCoolingDown, resetProviderCooldowns,
  extractProseEntities, buildNovaFurryWorkflow, detectComfyCapabilities,
  computeStatePatch, applyStatePatch, patchByteSize,
  getSpellsForClass, getSpell, evaluateNarrativeCallings,
  storeMediaBlob, pruneUnreferencedMedia, buildPrintableChronicleHtmlAsync,
  resolveAutoAmbient, duckAmbient, clearCampaignCouncilCues, setWorldPulse, getWorldPulse,
  generateItem, armorClassWithEquipment, quoteTravelRoutes,
});
await runWave4({
  test, assert, base, reducer, initialState, Store,
  putSaveRecord, getSaveRecord, resolveDockClerkGuidedTurn,
  followIdentity, restoreIdentity, prepareTurnDraft, commitTurnDraft,
  upsertOffer, summarizeOffersForPrompt,
});
await runCombatV3({
  test, assert, base,
  createBattlefieldZones, moveEntityZone, shoveEntityZone,
  applyWeaponMasteryInCombat, generateTelegraphedIntent, checkIntentDisruption,
  applyMookOverflowDamage, tickCombatObjective, resolveCleanFlee, rollStuntDeed,
  classifyThreeBandOutcome, rollReaction2d6, resolveEnemyTurn,
  resolveFlashback, computeZoneClaimBonuses,
  mergePreTurnBriefs, buildSharedScenePrefix, buildLocalSamplerConfig, validateLocalQuantization,
  recordBiTemporalFact, invalidateBiTemporalFact, queryEvidenceAtTurn, queryWitnessBelief,
  rankNodesWithPPR, queryAssociativeMemories, runSleepConsolidation,
});
await runVolume2({
  test, assert, base,
  createIntensityDirectorState, advanceIntensityFsm, computeThreatPointBudget, selectDramaticBeat,
  createAffordanceWorld, executeAffordanceAction, listLegalAffordances, generateDungeonGrid, computeShadowcastFov,
  evaluateRuleElements, applyBattleFormRules, detectDecisiveModifiers,
  selectStorylet, selectNextTopic, buildSkeinHeatmap, createInkBridge,
  simulateWorldLegends, promoteNemesis, retrieveRelevantMemories,
  buildControlVectorArgs, buildSpeculativeConfig, buildSafeLoraSlotRequest, healPromptBoundary,
  isModelAllowedForLane, selectProviderForLane, scoreRlvrRollout, computeGroupAdvantages,
  computeExpectedAttackEv, resolveRecallKnowledge,
  resolveMythrasDifferential, createPostureState, applyPostureDamage,
  resolveCairnAutoHit, applyDeprivationFatigue,
  createReactorState, applyReactorHeat, triggerOvercharge,
  computeMaxStaminaTurns, resolveBlindDuelScript,
  resolveSpontaneousSpell, rollBrindlewoodTheorize,
  createFactionEntity, runFactionAssetTurn, updateRegionalCommodityPrice,
  evaluateUtilityCurve, rankUtilityActions, planGoapActions,
  createFloorState, selectNextNpcSpeaker, resolveStanceModifier,
  selectConsistencyAdapter, buildDmd2FastSampler, selectLocalTtsBackend, planVramBudget,
  computeHrtfCoordinates, computeAdaptiveAudioMix, createVadGate, stepVadGate, estimateVoiceTurnaroundMs,
  validateCartridgeManifest, auditCartridgeScript,
});
let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${name}\n  ${err.message}`);
  }
}
console.log(`\n${passed}/${tests.length} deep checks passed`);
await server.close();
if (passed !== tests.length) process.exitCode = 1;
