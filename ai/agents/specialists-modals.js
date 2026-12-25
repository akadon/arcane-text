// Interactive on-demand modal specialists:
// Dream & Campfire Weaver (RestModal), Contract Board Curator (HubBoardModal),
// Item Lore Appraiser (Inventory), and Codex Dossier Historian (Codex).

import { computeMarketSnapshot } from '../../engine/world/economy/market-sim.js';
import { queryEvidenceForSubject } from '../../engine/memory/evidence-graph.js';
import { runSpecialistAgent } from './client.js';
import { scrubVisibleSecrets, getLastNarration } from './shared.js';

export async function runDreamCampfireWeaver(state, { kind = 'long_rest' } = {}, opts = {}) {
  const hero = state.character || {};
  const companion = (state.companions || [])[0];
  const lastScene = getLastNarration(state?.history, 360);
  const fallback = () => ({
    vignette: companion
      ? `${companion.name} keeps watch beside the embers while ${hero.name || 'you'} settle in at ${state.currentLocation || 'camp'}.`
      : `Quiet hours pass at ${state.currentLocation || 'camp'} under ${state.weather || 'clear'} skies.`,
    mood: 'restful',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are a Dream & Campfire Weaver. Write a brief 2-sentence atmospheric rest reflection or dream tied to the hero recent journey, form, and companion (if any). NEVER spoil hidden curses, deal damage, or ambush the resting hero. Return ONLY JSON: {"vignette":"2 grounded sentences","mood":"restful|reflective|uncanny|warm"}.',
    },
    {
      role: 'user',
      content: `Rest: ${kind} | Hero: ${hero.name || 'Wanderer'} (${hero.form || hero.race || 'Human'}) | Location: ${state.currentLocation || 'Aurelia Crossing'} (${state.weather || 'clear'})\nCompanion: ${companion ? `${companion.name} (bond ${companion.bond || 0})` : 'solo'}\nRecent scene: ${lastScene || 'Journey just began'}`,
    },
  ];
  const res = await runSpecialistAgent('dream_campfire_weaver', messages, { ...opts, turn: state.turn || 0, phase: 'interactive', fallback });
  if (res.ok && res.data?.vignette) {
    res.data.vignette = scrubVisibleSecrets(String(res.data.vignette).trim(), state).slice(0, 320);
  }
  return res;
}

export async function runContractBoardCurator(state, opts = {}) {
  const loc = state.currentLocation || 'Aurelia Crossing';
  const market = computeMarketSnapshot(state, loc);
  const factions = (state.factions || []).slice(0, 4).map(f => `${f.name}(${f.standing || 0})`).join(', ');
  const clocks = (state.worldClocks || []).filter(c => c.progress < c.max).slice(0, 3).map(c => `${c.name}(${c.progress}/${c.max})`);
  const fallback = () => ({ contracts: [] });
  const messages = [
    {
      role: 'system',
      content: 'You are a Guild Contract Board Curator. Draft 3 grounded, optional local postings tailored to the location, factions, market, and clocks. Players only accept if they click Take Contract. Return ONLY JSON: {"contracts":[{"id":"","title":"short title","rank":"Copper|Iron|Silver","reward":"e.g. 40 gp","cmd":"player command to take this job"}]}.',
    },
    {
      role: 'user',
      content: `Location: ${loc} (${state.locationEnvironment || 'town'}) | Guild Rank: ${state.guildRank || 'Copper'}\nFactions: ${factions || 'local guild'}\nMarket: ${market.notes.join('; ') || 'steady'}\nActive clocks: ${clocks.join(', ') || 'none'}`,
    },
  ];
  const res = await runSpecialistAgent('contract_board_curator', messages, { ...opts, turn: state.turn || 0, phase: 'interactive', fallback });
  if (res.ok && Array.isArray(res.data?.contracts)) {
    res.data.contracts = res.data.contracts
      .filter(c => c?.title && c?.cmd)
      .slice(0, 3)
      .map((c, idx) => ({
        id: String(c.id || `ai_board_${Date.now().toString(36)}_${idx}`).slice(0, 36),
        title: scrubVisibleSecrets(String(c.title).trim(), state).slice(0, 72),
        rank: ['Copper', 'Iron', 'Silver', 'Gold'].includes(c.rank) ? c.rank : 'Copper',
        reward: String(c.reward || '35 gp').trim().slice(0, 48),
        cmd: String(c.cmd).trim().slice(0, 140),
      }));
  }
  return res;
}

export async function runItemAppraiserAgent(state, item = {}, opts = {}) {
  const unidentified = item?.identified === false;
  const visibleName = unidentified ? 'Unidentified item' : (item?.name || 'Item');
  const fallback = () => ({
    appraisal: unidentified
      ? 'Its exact enchantments remain opaque without proper identification, though the workmanship feels deliberate.'
      : `${visibleName} looks serviceable and well-balanced for travel around ${state.currentLocation || 'the frontier'}.`,
    practicalTip: unidentified ? 'Identify it before trusting or selling it.' : 'Keep it ready when its strengths match the terrain.',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are an RPG Item Craftsmanship & Lore Appraiser. Describe the item’s visible workmanship, origin flavor, and practical tip strictly from visible fields. If unidentified=true, describe ONLY outward physical look and NEVER guess or reveal hidden curses or secret powers. Return ONLY JSON: {"appraisal":"2 concise sentences","practicalTip":"1 short practical tip"}.',
    },
    {
      role: 'user',
      content: `Item: ${visibleName} | Type: ${unidentified ? 'unknown' : (item.type || 'misc')} | Rarity: ${unidentified ? 'unknown' : (item.rarity || 'common')} | Identified: ${!unidentified}\nVisible description: ${unidentified ? 'Unidentified physical object' : (item.description || 'none')}\nHero class: ${state.character?.class || 'Adventurer'}`,
    },
  ];
  const res = await runSpecialistAgent('item_appraiser_agent', messages, { ...opts, turn: state.turn || 0, phase: 'interactive', entity: visibleName, fallback });
  if (res.ok && res.data?.appraisal) {
    res.data.appraisal = scrubVisibleSecrets(String(res.data.appraisal).trim(), state).slice(0, 300);
    res.data.practicalTip = scrubVisibleSecrets(String(res.data.practicalTip || '').trim(), state).slice(0, 160);
  }
  return res;
}

export async function runCodexHistorianAgent(state, { category = 'npcs', entry = {} } = {}, opts = {}) {
  const name = String(entry?.name || '').trim();
  const mem = category === 'npcs' ? (state.npcMemory?.[name] || null) : null;
  const evidence = queryEvidenceForSubject(state, name).slice(0, 6).map(e => `${e.kind}: ${e.label}`);
  const fallback = () => ({
    dossier: entry?.description || `Known ${category.slice(0, -1)} recorded in your chronicle.`,
    openQuestion: evidence.length ? `Follow up on ${evidence[0]}.` : '',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are a Chronicle Codex Historian. Synthesize ONLY witnessed facts, recorded memories, and evidence-graph links for this Codex entry. NEVER invent unrevealed secrets or spoil hidden curses. Return ONLY JSON: {"dossier":"2-3 crisp factual sentences","openQuestion":"1 grounded open question or empty"}.',
    },
    {
      role: 'user',
      content: `Category: ${category} | Name: ${name}\nRecorded description: ${entry?.description || 'none'}\nNPC memory: ${mem ? `rel ${mem.relationship || 0}, agenda: ${mem.agenda || 'unknown'}, facts: ${(mem.knowledgeAbout || []).slice(-5).join('; ')}` : 'n/a'}\nConnected evidence: ${evidence.join(' | ') || 'none'}`,
    },
  ];
  const res = await runSpecialistAgent('codex_historian_agent', messages, { ...opts, turn: state.turn || 0, phase: 'interactive', entity: name, fallback });
  if (res.ok && res.data?.dossier) {
    res.data.dossier = scrubVisibleSecrets(String(res.data.dossier).trim(), state).slice(0, 340);
    res.data.openQuestion = scrubVisibleSecrets(String(res.data.openQuestion || '').trim(), state).slice(0, 160);
  }
  return res;
}
