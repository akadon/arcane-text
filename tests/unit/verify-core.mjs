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

const { reducer, initialState } = await server.ssrLoadModule('/app/state/reducer.js');
const { buildEncounter } = await server.ssrLoadModule('/engine/world/encounters.js');
const { BESTIARY } = await server.ssrLoadModule('/engine/world/systems.js');
const { Store } = await server.ssrLoadModule('/media/saves/storage.js');
const { generateShop, getBuyPrice, getSellPrice, hagglePrice, SHOP_TYPES } = await server.ssrLoadModule('/engine/world/economy.js');
const { rollStoryMutation } = await server.ssrLoadModule('/engine/world/story-mutations.js');
const { getImageSettings, generateCharacterPortraitPrompt, generateSceneImagePrompt, currentScenePrompt, characterPortraitSignature, setComfySettings, proseToBooruTags, randomSpeciesCoat, speakNarration } = await server.ssrLoadModule('/media/prompts/media.js');
const { heroIsFeral, followIdentity, restoreIdentity, namePatch } = await server.ssrLoadModule('/engine/world/hero-continuity.js');
const { prepareTurnDraft, commitTurnDraft } = await server.ssrLoadModule('/engine/core/turn-engine.js');
const {
  PLAYER_META_DELIMITER,
  STORY_WRITER_MODES,
  parseAiPlayerReply,
  buildAiPlayerPrompt,
  buildStoryWriterPrompt,
  buildOfflineAiPlayerReply,
  buildOfflineStoryWriterDraft,
} = await server.ssrLoadModule('/ai/gm/gm-mode.js');
const { buildNovaFurryWorkflow, buildNovaFurryNegativePrompt } = await server.ssrLoadModule('/media/comfy/comfyui.js');
const { getConfig, buildChatBody } = await server.ssrLoadModule('/ai/routing/ai-config.js');
const { getRaces, getBackgrounds } = await server.ssrLoadModule('/engine/catalog/gameData.js');
const { getRestOptions, isSafeHaven } = await server.ssrLoadModule('/engine/rules/rest-rules.js');
const { buildSystemPrompt } = await server.ssrLoadModule('/ai/narrator/ai-prompt.js');
const { buildActionChoices, fallbackActionChoices, analyzeStoryMomentum, isNearDuplicateChoice, isStallingChoice, getChoiceOddsLabel } = await server.ssrLoadModule('/engine/world/action-choices.js');
const { parseStateBlock, stripNarrativeArtifacts } = await server.ssrLoadModule('/ai/narrator/ai-parser.js');
const { recoverPlace, detectNpcMentions, detectLocationChange, detectCharacterForm } = await server.ssrLoadModule('/engine/extraction/narrative-parser.js');
const { emptyWorldGraph, recordLocationVisit, revealAtlasNode, getConnectedLocations, projectGraphToViewport, inferEnvironment } = await server.ssrLoadModule('/engine/world/world-graph.js');
const { buildChronicleMemory, extractEntityContext } = await server.ssrLoadModule('/engine/memory/chronicle-memory.js');
const { buildOpenWorld, DEFAULT_HUB_LOCATION } = await server.ssrLoadModule('/engine/core/world-genesis.js');
const { rollDirectorEvent, advanceThreatStage, resolveWorldClockClimax, isCalmAction } = await server.ssrLoadModule('/engine/core/director.js');
const { buildTurnPrompt } = await server.ssrLoadModule('/ai/narrator/ai-narrate.js');
const { CREATIVE_THREATS, hydrateTemplate, pickQbnStorylet } = await server.ssrLoadModule('/engine/core/story-deck.js');
const { createSeededRng, stableStateHash } = await server.ssrLoadModule('/engine/rules/prng.js');
const { sanitizeStateDelta, sanitizeChoice } = await server.ssrLoadModule('/engine/extraction/schema-gate.js');
const { computeStatePatch, applyStatePatch } = await server.ssrLoadModule('/engine/rules/patch-undo.js');
const { buildZipArchive, parseZipArchive } = await server.ssrLoadModule('/media/saves/db.js');
const {
  SRD_52_ATTRIBUTION,
  WEAPON_MASTERIES,
  inferWeaponMastery,
  resolveWeaponMasteryEffect,
  canBrewPotion,
  brewPotion,
  canScribeScroll,
  scribeSpellScroll,
} = await server.ssrLoadModule('/engine/rules/srd52.js');
const { pickSeasonalArc, discoverArcClue, summarizeSeasonalArcForPrompt } = await server.ssrLoadModule('/engine/core/seasonal-arcs.js');
const { buildGmControlPanel } = await server.ssrLoadModule('/ai/gm/gm-control-panel.js');
const { exportMarkdownBinderZip, buildFoundryExportPayload } = await server.ssrLoadModule('/media/saves/campaign-export.js');
const { retrieveRelevantMemories } = await server.ssrLoadModule('/engine/memory/rag-index.js');
const { scanProseSlop, buildSlopFeedback } = await server.ssrLoadModule('/ai/narrator/slop-guard.js');
const { getProviderCapabilities, STATE_DELIMITER, splitDelimitedReply } = await server.ssrLoadModule('/ai/routing/ai-adapters.js');
const { filterVisibleSecrets, isVisibilityAllowed } = await server.ssrLoadModule('/engine/memory/chronicle-memory.js');
const { buildFrozenSystemPrefix } = await server.ssrLoadModule('/ai/narrator/ai-prompt.js');
const { findTransformationStage, getActiveTransformationSummary, getNextStageInTree } = await server.ssrLoadModule('/engine/world/transformations.js');
const { derivePositionAndEffect, getEnemyNextIntent, getBossVillainAction, resolveStrainFallout } = await server.ssrLoadModule('/engine/rules/tactical-open.js');
const { runFourInSixFactionTurns, spendFactionFavor } = await server.ssrLoadModule('/engine/world/factions.js');
const { getPointcrawlRoutes, rollOverloadedHazardDie } = await server.ssrLoadModule('/engine/world/world-graph.js');
const { GUILD_RANKS, maxGambitSlotsForRank, evaluateCompanionGambit, advanceSimAdventurers } = await server.ssrLoadModule('/engine/world/companions.js');
const { salvageShardYield, forgeAffixOnItem, getZoneMarketMultiplier, goldToCredits, creditsToGold, ASPIRATIONAL_SINKS } = await server.ssrLoadModule('/engine/world/salvage-forge.js');
const { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng, readCharacterCardPng, cardToSimAdventurer } = await server.ssrLoadModule('/media/saves/card-interop.js');
const { validateModPack, applyJsonPatchPack } = await server.ssrLoadModule('/engine/rules/mod-loader.js');
const { buildPrintableChronicleHtml } = await server.ssrLoadModule('/media/saves/chronicle-export.js');
const { resolveAutoAmbient } = await server.ssrLoadModule('/media/audio/ambient.js');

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
    await fn();
    console.log(`PASS ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL ${name}\n  ${err.message}`);
  }
}
console.log(`\n${passed}/${tests.length} checks passed`);
await server.close();
if (passed !== tests.length) process.exitCode = 1;
