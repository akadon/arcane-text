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

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
    load('/src/services/comfyui.js'),
    load('/src/services/schema-gate.js'),
    load('/src/services/ai-parser.js'),
    load('/src/services/ai-config.js'),
    load('/src/services/ai-prompt.js'),
    load('/src/services/transformations.js'),
    load('/src/services/equipment.js'),
    load('/src/services/action-choices.js'),
    load('/src/services/salvage-forge.js'),
    load('/src/services/companions.js'),
    load('/src/services/factions.js'),
    load('/src/services/names.js'),
    load('/src/services/world-graph.js'),
    load('/src/engine/director.js'),
    load('/src/services/prng.js'),
    load('/src/engine/world-genesis.js'),
    load('/src/engine/story-deck.js'),
    load('/src/services/mod-loader.js'),
    load('/src/data/gameData.js'),
    load('/src/services/rest-rules.js'),
    load('/src/services/db.js'),
    load('/src/services/storage.js'),
    load('/src/context/reducer.js'),
    load('/src/services/economy.js'),
    load('/src/services/dice-engine.js'),
    load('/src/services/rag-index.js'),
    load('/src/services/curses.js'),
    load('/src/services/item-generator.js'),
    load('/src/services/patch-undo.js'),
    load('/src/services/relationships.js'),
    load('/src/services/systems.js'),
    load('/src/services/ai-dice.js'),
    load('/src/services/encounters.js'),
    load('/src/services/content/places.js'),
    load('/src/services/content/curses.js'),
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
