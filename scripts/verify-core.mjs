import { runRules } from './suites/core/rules.mjs';
import { runCampaign } from './suites/core/campaign.mjs';
import { runSimulation } from './suites/core/simulation.mjs';
import { runIntegration } from './suites/core/integration.mjs';
import { runCampaignFiles } from './suites/core/campaign-files.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Vite's SSR loader lets us exercise the real ES modules without booting React.
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.has(key) ? storage.get(key) : null,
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
const { buildEncounter } = await server.ssrLoadModule('/src/services/encounters.js');
const { BESTIARY } = await server.ssrLoadModule('/src/services/systems.js');
const { Store } = await server.ssrLoadModule('/src/services/storage.js');
const { generateShop, getBuyPrice, getSellPrice, hagglePrice, SHOP_TYPES } = await server.ssrLoadModule('/src/services/economy.js');
const { rollStoryMutation } = await server.ssrLoadModule('/src/services/story-mutations.js');
const { getImageSettings, generateCharacterPortraitPrompt, generateSceneImagePrompt, currentScenePrompt, characterPortraitSignature, setComfySettings, proseToBooruTags, randomSpeciesCoat, speakNarration } = await server.ssrLoadModule('/src/services/media.js');
const { heroIsFeral, followIdentity, restoreIdentity, namePatch } = await server.ssrLoadModule('/src/services/hero-continuity.js');
const { prepareTurnDraft, commitTurnDraft } = await server.ssrLoadModule('/src/engine/turn-engine.js');
const {
  PLAYER_META_DELIMITER,
  STORY_WRITER_MODES,
  parseAiPlayerReply,
  buildAiPlayerPrompt,
  buildStoryWriterPrompt,
  buildOfflineAiPlayerReply,
  buildOfflineStoryWriterDraft,
} = await server.ssrLoadModule('/src/services/gm-mode.js');
const { buildNovaFurryWorkflow, buildNovaFurryNegativePrompt } = await server.ssrLoadModule('/src/services/comfyui.js');
const { getConfig, buildChatBody } = await server.ssrLoadModule('/src/services/ai-config.js');
const { getRaces, getBackgrounds } = await server.ssrLoadModule('/src/data/gameData.js');
const { getRestOptions, isSafeHaven } = await server.ssrLoadModule('/src/services/rest-rules.js');
const { buildSystemPrompt } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { buildActionChoices, fallbackActionChoices, analyzeStoryMomentum, isNearDuplicateChoice, isStallingChoice, getChoiceOddsLabel } = await server.ssrLoadModule('/src/services/action-choices.js');
const { parseStateBlock, stripNarrativeArtifacts } = await server.ssrLoadModule('/src/services/ai-parser.js');
const { recoverPlace, detectNpcMentions, detectLocationChange, detectCharacterForm } = await server.ssrLoadModule('/src/services/narrative-parser.js');
const { emptyWorldGraph, recordLocationVisit, revealAtlasNode, getConnectedLocations, projectGraphToViewport, inferEnvironment } = await server.ssrLoadModule('/src/services/world-graph.js');
const { buildChronicleMemory, extractEntityContext } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { buildOpenWorld, DEFAULT_HUB_LOCATION } = await server.ssrLoadModule('/src/engine/world-genesis.js');
const { rollDirectorEvent, advanceThreatStage, resolveWorldClockClimax, isCalmAction } = await server.ssrLoadModule('/src/engine/director.js');
const { buildTurnPrompt } = await server.ssrLoadModule('/src/services/ai-narrate.js');
const { CREATIVE_THREATS, hydrateTemplate, pickQbnStorylet } = await server.ssrLoadModule('/src/engine/story-deck.js');
const { createSeededRng, stableStateHash } = await server.ssrLoadModule('/src/services/prng.js');
const { sanitizeStateDelta, sanitizeChoice } = await server.ssrLoadModule('/src/services/schema-gate.js');
const { computeStatePatch, applyStatePatch } = await server.ssrLoadModule('/src/services/patch-undo.js');
const { buildZipArchive, parseZipArchive } = await server.ssrLoadModule('/src/services/db.js');
const {
  SRD_52_ATTRIBUTION,
  WEAPON_MASTERIES,
  inferWeaponMastery,
  resolveWeaponMasteryEffect,
  canBrewPotion,
  brewPotion,
  canScribeScroll,
  scribeSpellScroll,
} = await server.ssrLoadModule('/src/services/srd52.js');
const { pickSeasonalArc, discoverArcClue, summarizeSeasonalArcForPrompt } = await server.ssrLoadModule('/src/engine/seasonal-arcs.js');
const { buildGmControlPanel } = await server.ssrLoadModule('/src/services/gm-control-panel.js');
const { exportMarkdownBinderZip, buildFoundryExportPayload } = await server.ssrLoadModule('/src/services/campaign-export.js');
const { retrieveRelevantMemories } = await server.ssrLoadModule('/src/services/rag-index.js');
const { scanProseSlop, buildSlopFeedback } = await server.ssrLoadModule('/src/services/slop-guard.js');
const { getProviderCapabilities, STATE_DELIMITER, splitDelimitedReply } = await server.ssrLoadModule('/src/services/ai-adapters.js');
const { filterVisibleSecrets, isVisibilityAllowed } = await server.ssrLoadModule('/src/services/chronicle-memory.js');
const { buildFrozenSystemPrefix } = await server.ssrLoadModule('/src/services/ai-prompt.js');
const { findTransformationStage, getActiveTransformationSummary, getNextStageInTree } = await server.ssrLoadModule('/src/services/transformations.js');
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveStrainFallout } = await server.ssrLoadModule('/src/services/tactical-open.js');
const { runFourInSixFactionTurns, spendFactionFavor } = await server.ssrLoadModule('/src/services/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie } = await server.ssrLoadModule('/src/services/world-graph.js');
const { GUILD_RANKS, maxGambitSlotsForRank, evaluateCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/src/services/companions.js');
const { salvageShardYield, forgeAffixOnItem, getZoneMarketMultiplier, goldToCredits, creditsToGold, ASPIRATIONAL_SINKS } = await server.ssrLoadModule('/src/services/salvage-forge.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/src/services/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/src/services/mod-loader.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/src/services/chronicle-export.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/src/services/ambient.js');

const clone = (value) => JSON.parse(JSON.stringify(value));
const base = () => {
  const state = clone(initialState);
  state.character = { ...state.character, class: 'Warrior', hp: 30, maxHp: 30, stats: { str: 14, dex: 16, con: 12, int: 10, wis: 10, cha: 10 } };
  state.inventory = [];
  state.equipment = {};
  state.attunedItems = [];
  state.buffs = [];
  state.curses = [];
  state.armorClass = 10;
  return state;
};

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

await runRules({
  test, base, reducer, assert, buildEncounter,
  BESTIARY, Store, initialState, clone, getImageSettings,
  generateCharacterPortraitPrompt, buildSystemPrompt, rollStoryMutation, generateShop, getBuyPrice,
  getSellPrice, hagglePrice, isStallingChoice, isNearDuplicateChoice, buildActionChoices,
  fallbackActionChoices,
});
await runCampaign({
  test, base, analyzeStoryMomentum, assert, buildSystemPrompt,
  fallbackActionChoices, isStallingChoice, reducer, clone, initialState,
  Store, parseStateBlock, detectLocationChange, detectNpcMentions, buildActionChoices,
  recoverPlace, prepareTurnDraft, buildTurnPrompt, emptyWorldGraph, recordLocationVisit,
  getConnectedLocations, projectGraphToViewport, buildChronicleMemory, extractEntityContext, buildOpenWorld,
  DEFAULT_HUB_LOCATION, inferEnvironment, rollDirectorEvent, revealAtlasNode, CREATIVE_THREATS,
  advanceThreatStage, hydrateTemplate, getChoiceOddsLabel,
});
await runSimulation({
  test, buildOpenWorld, resolveWorldClockClimax, assert, reducer,
  clone, initialState, SHOP_TYPES, generateShop, base,
  isSafeHaven, getRestOptions, speakNarration, createSeededRng, stableStateHash,
  sanitizeChoice, sanitizeStateDelta, computeStatePatch, applyStatePatch, buildZipArchive,
  buildFrozenSystemPrefix, isVisibilityAllowed, filterVisibleSecrets, buildChronicleMemory, retrieveRelevantMemories,
  scanProseSlop, buildSlopFeedback, getProviderCapabilities, STATE_DELIMITER, splitDelimitedReply,
  parseStateBlock, findTransformationStage, getActiveTransformationSummary, getNextStageInTree, derivePositionAndEffect,
  getEnemyNextIntent, getBossVillainAction, resolveStrainFallout, pickQbnStorylet, runFourInSixFactionTurns,
  spendFactionFavor, getPointcrawlRoutes, rollOverloadedHazardDie, maxGambitSlotsForRank, GUILD_RANKS,
  evaluateCompanionGambit, advanceSimAdventurers, salvageShardYield, ASPIRATIONAL_SINKS, forgeAffixOnItem,
  getZoneMarketMultiplier, goldToCredits, creditsToGold,
});
await runIntegration({
  test, base, writeCharacterCardPng, buildMinimalPngBytes, buildCharacterCardV3Payload,
  readCharacterCardPng, assert, cardToSimAdventurer, validateModPack, applyJsonPatchPack,
  buildPrintableChronicleHtml, resolveAutoAmbient, generateCharacterPortraitPrompt, buildNovaFurryNegativePrompt, generateSceneImagePrompt,
  buildNovaFurryWorkflow, setComfySettings, proseToBooruTags, randomSpeciesCoat, fallbackActionChoices,
  buildOpenWorld, buildSystemPrompt, detectCharacterForm, getConfig, buildChatBody,
  stripNarrativeArtifacts, parseStateBlock, getRaces, findTransformationStage, restoreIdentity,
  heroIsFeral, followIdentity, namePatch, characterPortraitSignature, currentScenePrompt,
  reducer, prepareTurnDraft, commitTurnDraft, initialState, Store,
  parseAiPlayerReply, PLAYER_META_DELIMITER, buildAiPlayerPrompt, STORY_WRITER_MODES, buildStoryWriterPrompt,
  buildOfflineAiPlayerReply, buildOfflineStoryWriterDraft, isCalmAction, rollDirectorEvent, buildTurnPrompt,
});
await runCampaignFiles({
  test, assert, WEAPON_MASTERIES, inferWeaponMastery, resolveWeaponMasteryEffect,
  getRaces, getBackgrounds, base, canBrewPotion, brewPotion,
  canScribeScroll, scribeSpellScroll, SRD_52_ATTRIBUTION, pickSeasonalArc, discoverArcClue,
  summarizeSeasonalArcForPrompt, buildOpenWorld, reducer, initialState, Store,
  buildGmControlPanel, exportMarkdownBinderZip, parseZipArchive, buildFoundryExportPayload,
});
let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL ${name}\n  ${err.message}`);
  }
}
console.log(`\n${passed}/${tests.length} checks passed`);
await server.close();
if (passed !== tests.length) process.exitCode = 1;
