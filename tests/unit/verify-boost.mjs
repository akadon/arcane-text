import { runRules } from './suites/boost/rules.mjs';
import { runContracts } from './suites/boost/contracts.mjs';
// Comprehensive deterministic verification suite for Arcane Text master-plan boosts & bug fixes.
// Uses Vite's module loader so extensionless relative imports resolve identically to the production bundle.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

function makeStorageMock() {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    get length() { return map.size; },
  };
}

globalThis.localStorage = makeStorageMock();
globalThis.sessionStorage = makeStorageMock();

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const vite = await createServer({
  root: rootDir,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom',
});

let passed = 0;
try {
  const load = (p) => vite.ssrLoadModule(p);

  const [
    { getEngineHealthSnapshot },
    { sanitizeStateDelta },
    { parseStateBlock },
    { buildChatBody, checkServerStatus },
    { buildSystemPrompt, buildFrozenSystemPrefix },
    {
      TRANSFORMATION_TREES,
      getActiveTransformationSummary,
      getNextStageInTree,
      getTransformationModifiers,
      getTransformationSkillBonus,
      getTransformationAcBonus,
    },
    { skillBonus },
    { getChoiceOddsLabel },
    {
      forgeAffixOnItem,
      getEligibleForgeAffixes,
      computeRiftExchangeRate,
      quoteRiftExchange,
      goldToCredits,
      creditsToGold,
      getCrossRealmTradeBonus,
    },
    { pickCampfireVignette, advanceSimAdventurers },
    { runFourInSixFactionTurns },
    { getFullNpcName },
    { rollOverloadedHazardDie },
    { rollDirectorEvent },
    { createSeededRng },
    { buildOpenWorld },
    { pickCreativeThreat, pickQbnStorylet },
    { validateModPack, saveModPacks, applyActiveModPacks },
    { getRaces, getClasses },
    { getRestOptions },
    {
      storeMediaBlob,
      getMediaBlobRecord,
      exportCampaignBundle,
      parseZipArchive,
      importCampaignBundle,
    },
    { Store },
    { reducer, initialState },
    { getBuyPrice, getChaPricePct, getSellPrice, generateShop, hagglePrice },
    { inferCheck, rollD20, rollSkillCheck, rollExpression },
    { retrieveRelevantMemories },
    { curseForCheck },
    { generateItem, generateLoot },
    { computeStatePatch, applyStatePatch },
    { getProactiveReaction },
    { rollLoot, getRandomEncounter, generateHints, generateTrapForArea, rollInitiative, simulatePriceFluctuation, simulateFactionTurn },
    { Dice, Oracle, getWildSurge },
    { buildEncounter, harvestMonster },
    { getRandomPlace },
    { getRandomCurse },
  ] = await Promise.all([
    load('/media/comfy/comfyui.js'),
    load('/engine/extraction/schema-gate.js'),
    load('/ai/narrator/ai-parser.js'),
    load('/ai/routing/ai-config.js'),
    load('/ai/narrator/ai-prompt.js'),
    load('/engine/world/transformations.js'),
    load('/engine/rules/equipment.js'),
    load('/engine/world/action-choices.js'),
    load('/engine/world/salvage-forge.js'),
    load('/engine/world/companions.js'),
    load('/engine/world/factions.js'),
    load('/engine/world/names.js'),
    load('/engine/world/world-graph.js'),
    load('/engine/core/director.js'),
    load('/engine/rules/prng.js'),
    load('/engine/core/world-genesis.js'),
    load('/engine/core/story-deck.js'),
    load('/engine/rules/mod-loader.js'),
    load('/engine/catalog/gameData.js'),
    load('/engine/rules/rest-rules.js'),
    load('/media/saves/db.js'),
    load('/media/saves/storage.js'),
    load('/app/state/reducer.js'),
    load('/engine/world/economy.js'),
    load('/engine/rules/dice-engine.js'),
    load('/engine/memory/rag-index.js'),
    load('/engine/rules/curses.js'),
    load('/engine/world/item-generator.js'),
    load('/engine/rules/patch-undo.js'),
    load('/engine/world/relationships.js'),
    load('/engine/world/systems.js'),
    load('/ai/narrator/ai-dice.js'),
    load('/engine/world/encounters.js'),
    load('/engine/catalog/content/places.js'),
    load('/engine/catalog/content/curses.js'),
  ]);

async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('Running Arcane Text boost verification suite...');

await runRules({
  check, getEngineHealthSnapshot, assert, sanitizeStateDelta, parseStateBlock,
  TRANSFORMATION_TREES, getTransformationModifiers, getActiveTransformationSummary, getTransformationAcBonus, getTransformationSkillBonus,
  getNextStageInTree, reducer, initialState, skillBonus, getChoiceOddsLabel,
  getEligibleForgeAffixes, forgeAffixOnItem, computeRiftExchangeRate, goldToCredits, creditsToGold,
  quoteRiftExchange, getCrossRealmTradeBonus, createSeededRng, rollDirectorEvent, runFourInSixFactionTurns,
  advanceSimAdventurers, rollOverloadedHazardDie, getFullNpcName, validateModPack, saveModPacks,
  getRaces, getClasses, buildOpenWorld, pickCreativeThreat, pickQbnStorylet,
  storeMediaBlob, exportCampaignBundle, importCampaignBundle, getMediaBlobRecord, parseZipArchive,
  Store,
});
await runContracts({
  check, buildChatBody, assert, initialState, buildFrozenSystemPrefix,
  buildSystemPrompt, pickCampfireVignette, createSeededRng, getRestOptions, parseStateBlock,
  sanitizeStateDelta, goldToCredits, creditsToGold, getBuyPrice, getSellPrice,
  inferCheck, curseForCheck, retrieveRelevantMemories, checkServerStatus, Store,
  exportCampaignBundle, importCampaignBundle, reducer, validateModPack, saveModPacks,
  applyActiveModPacks, generateItem, computeStatePatch, applyStatePatch, computeRiftExchangeRate,
  quoteRiftExchange, getChaPricePct, generateShop, hagglePrice, generateLoot,
  rollSkillCheck, rollExpression, Oracle, Dice, getWildSurge,
  getProactiveReaction, rollLoot, getRandomEncounter, generateHints, generateTrapForArea,
  rollInitiative, simulatePriceFluctuation, simulateFactionTurn, buildEncounter, harvestMonster,
  getRandomPlace, getRandomCurse, rollD20,
});
console.log(`\nALL ${passed} BOOST VERIFICATION CHECKS PASSED!`);
} finally {
  await vite.close();
}
