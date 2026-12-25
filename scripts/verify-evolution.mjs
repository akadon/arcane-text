import { runChoices } from './suites/evolution/choices.mjs';
import { runPersistence } from './suites/evolution/persistence.mjs';
import { runTimeline } from './suites/evolution/timeline.mjs';
import { runArt } from './suites/evolution/art.mjs';
import { runTurns } from './suites/evolution/turns.mjs';
import { runAdventure } from './suites/evolution/adventure.mjs';
import { runIntegrity } from './suites/evolution/integrity.mjs';
import { runRaces } from './suites/evolution/races.mjs';
import { runAgents } from './suites/evolution/agents.mjs';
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

const { reducer, initialState } = await server.ssrLoadModule('/src/context/reducer.js');
const { Store } = await server.ssrLoadModule('/src/services/storage.js');
const { buildOpenWorld } = await server.ssrLoadModule('/src/engine/world-genesis.js');
const { buildSystemPrompt, buildFrozenSystemPrefix, compressWorldState, buildMinimalPrompt, estimateTokenCount } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { buildChronicleMemory, filterVisibleSecrets } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { parseStateBlock, stripNarrativeArtifacts } = await server.ssrLoadModule('/src/services/ai-parser.js');
const { buildActionChoices, fallbackActionChoices, isStallingChoice, isNearDuplicateChoice, analyzeStoryMomentum } = await server.ssrLoadModule('/src/services/action-choices.js');
const { sanitizeStateDelta } = await server.ssrLoadModule('/src/services/schema-gate.js');
const { STATE_DELIMITER, splitDelimitedReply, PROVIDER_CAPABILITIES } = await server.ssrLoadModule('/src/services/ai-adapters.js');
const { computeStatePatch, applyStatePatch } = await server.ssrLoadModule('/src/services/patch-undo.js');
const { createSeededRng, stableStateHash } = await server.ssrLoadModule('/src/services/prng.js');
const { storeMediaBlob, exportCampaignBundle, buildZipArchive, crc32 } = await server.ssrLoadModule('/src/services/db.js');
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveEnemyTurn, evaluateEnemyMorale, resolveNonLethalDefeat, resolveStrainFallout } = await server.ssrLoadModule('/src/services/tactical-open.js');
const { TRANSFORMATION_TREES, findTransformationStage, getActiveTransformationSummary, getActiveTransformationBuild, getNextStageInTree } = await server.ssrLoadModule('/src/services/transformations.js');
const { runFourInSixFactionTurns } = await server.ssrLoadModule('/src/services/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie, projectGraphToViewport } = await server.ssrLoadModule('/src/services/world-graph.js');
const { salvageShardYield, forgeAffixOnItem, FORGE_AFFIXES, goldToCredits, creditsToGold, getSpeciesAttitudeMarketMultiplier } = await server.ssrLoadModule('/src/services/salvage-forge.js');
const { maxGambitSlotsForRank, evaluateCompanionGambit, executeCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/src/services/companions.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/src/services/chronicle-export.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/src/services/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/src/services/mod-loader.js');
const { scanProseSlop, buildSlopFeedback, TIER1_SLOP_PHRASES } = await server.ssrLoadModule('/src/services/slop-guard.js');
const { retrieveRelevantMemories, buildMemoryDocuments } = await server.ssrLoadModule('/src/services/rag-index.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/src/services/ambient.js');
const { getRestOptions } = await server.ssrLoadModule('/src/services/rest-rules.js');
const { rollDirectorEvent } = await server.ssrLoadModule('/src/engine/director.js');
const { requestStory, narrateStreamWithRetry, narrateStream, buildTurnPrompt, readNarration, resolveTurnSampling } = await server.ssrLoadModule('/src/services/ai-narrate.js');
const { buildChatBody, getConfig, setNarratorPrefs, requestRuleTip, reviewInventory } = await server.ssrLoadModule('/src/services/ai-config.js');
const { buildNovaFurryWorkflow, buildNovaFurryNegativePrompt, buildWorldMapWorkflow, COMFY_QUALITY_PRESETS } = await server.ssrLoadModule('/src/services/comfyui.js');
const { detectCharacterForm, detectAcquiredGold } = await server.ssrLoadModule('/src/services/narrative-parser.js');
const { generateShopMagic } = await server.ssrLoadModule('/src/services/item-generator.js');
const { getMonster } = await server.ssrLoadModule('/src/services/systems.js');
const { createZoneChemistryState, applyZoneChemistry, tickZoneChemistry, summarizeZoneChemistry } = await server.ssrLoadModule('/src/services/zone-chemistry.js');
const { createAnatomyGraph, applyAnatomyMutation, computeAveragedLimbAc, compileAnatomyBooruTags } = await server.ssrLoadModule('/src/services/anatomy-graph.js');
const { createSocialDuel, resolveSocialExchange, getSignatureTraits, getPracticeAffordances } = await server.ssrLoadModule('/src/services/social-duel.js');
const { buildActionSpec, interpretFreeTextIntent } = await server.ssrLoadModule('/src/services/action-spec.js');
const { prepareTurnDraft, commitTurnDraft, claimEligibleReward, buildStructuredRecap, buildSpellPreEvents, buildLocalFallbackReply } = await server.ssrLoadModule('/src/engine/turn-engine.js');
const { buildDawnEvents } = await server.ssrLoadModule('/src/engine/dawn.js');
const { evaluateTransformationDefense } = await server.ssrLoadModule('/src/engine/turn/transformation.js');
const { STORY_ROUTES, AGENT_ROUTES } = await server.ssrLoadModule('/src/services/text-providers.js');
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
} = await server.ssrLoadModule('/src/services/agents/index.js');
const { beginAtMarket } = await server.ssrLoadModule('/src/engine/dock-clerk-adventure.js');
const { upsertOffer, transitionOffer, summarizeOffersForPrompt } = await server.ssrLoadModule('/src/model/world/offers.js');
const { buildDynamicWorldMapPrompt } = await server.ssrLoadModule('/src/infrastructure/media/composition.js');
const { putSaveRecord, getSaveRecord } = await server.ssrLoadModule('/src/services/db.js');
const { classifySceneBeat, detectBeatLoop } = await server.ssrLoadModule('/src/model/narration/beats.js');
const { resolveUpscalerForStyle } = await server.ssrLoadModule('/src/services/render-profiles.js');
const { scoreSceneVisualDelta } = await server.ssrLoadModule('/src/infrastructure/media/scene.js');
const { selectTtsVoiceForSegment, splitSpeechSegments } = await server.ssrLoadModule('/src/services/tts-local.js');
const { tryHandleLocalCommand } = await server.ssrLoadModule('/src/presenters/game/localCommands.js');
const { buildDockClerkOpeningReply, resolveDockClerkGuidedTurn, getClassCylinderClue, DOCK_CLERK_BOUNTY_ID } = await server.ssrLoadModule('/src/engine/dock-clerk-adventure.js');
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
} = await server.ssrLoadModule('/src/services/media.js');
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
} = await server.ssrLoadModule('/src/services/render-profiles.js');
const { castSpell, canCastSpell } = await server.ssrLoadModule('/src/services/spellbook.js');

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
  buildPersonaAgendaPatch, runPooledTasks, markProviderCooldown, isProviderCoolingDown, resetProviderCooldowns,
  runGmCoachAgent,
  runArtDirector, runChroniclerAgent,
  clearAgentTraces, getAgentTraces, getAgentMetrics, setAgentCouncilPrefs,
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
