/**
 * Living World Systems: Mutating Rumor Mill, NPC Daily Schedules, Settlements & Black Market,
 * Dawn Letters & Letters to the Future, Diegetic Unreliable Journal, Companion Banter Scheduler,
 * Bonds/Phobias, Deterministic Downtime, and Procedural Religions.
 */

import { transactDatoms, queryTransitiveWitnesses } from '../memory/datalog-store.js';
import { updateRegionalCommodityPrice } from './factions-assets.js';
import { selectNextNpcSpeaker, createFloorState } from './society/floor-control.js';

const RUMOR_MUTATIONS = [
  (text) => text.replace(/\b(\d+)\b/, (_, n) => String(Math.min(999, Math.round(Number(n) * 1.5)))),
  (text) => `${text} — though some whisper it was double that`,
  (text) => text.replace(/\bsmugglers?\b/i, 'masked cultists'),
  (text) => text.replace(/\bmerchant\b/i, 'disgraced noble'),
];

/**
 * Spread a rumor one hop via Datalog `told` edges, mutating details while preserving origin.
 */
export function propagateMutatingRumor(rumor, store, fromNpc, toNpc, turn = 1) {
  const hops = Number(rumor?.hops || 0) + 1;
  const mutator = RUMOR_MUTATIONS[(hops - 1) % RUMOR_MUTATIONS.length];
  const mutatedText = mutator(String(rumor?.currentText || rumor?.originText || ''));
  const nextStore = transactDatoms(store, [
    { e: fromNpc, a: 'witnessed', v: rumor.id },
    { e: fromNpc, a: 'told', v: toNpc },
  ], turn);
  const trail = queryTransitiveWitnesses(nextStore, rumor.id);
  return {
    rumor: {
      ...rumor,
      hops,
      currentText: mutatedText,
      lastCarrier: toNpc,
      trail,
    },
    store: nextStore,
  };
}

const DEFAULT_SLOTS = Object.freeze({
  merchant: { morning: 'Market Square', afternoon: 'Market Square', evening: 'Harbor Tavern', night: 'Guild Quarters' },
  guard: { morning: 'North Gate', afternoon: 'Dock Apron', evening: 'Watch Barracks', night: 'Lantern Patrol' },
  clerk: { morning: 'Harbor Registry', afternoon: 'Berth 4', evening: 'Harbor Tavern', night: 'Clerk Tenement' },
  scholar: { morning: 'Archive Spire', afternoon: 'Archive Spire', evening: 'Tea House', night: 'Study Loft' },
});

export function buildNpcSchedules(npcs = []) {
  const schedules = {};
  for (const npc of npcs) {
    const name = typeof npc === 'string' ? npc : npc?.name;
    if (!name) continue;
    const role = String(npc?.role || 'clerk').toLowerCase();
    const template = DEFAULT_SLOTS[role] || DEFAULT_SLOTS.clerk;
    schedules[name] = { ...template, role };
  }
  return schedules;
}

export function getNpcScheduleLocation(schedules = {}, npcName = '', timeOfDay = 'morning') {
  const entry = schedules?.[npcName];
  if (!entry) return null;
  const key = ['morning', 'afternoon', 'evening', 'night'].includes(timeOfDay) ? timeOfDay : 'morning';
  return entry[key] || entry.morning;
}

export function tickSettlement(settlement = {}, { prosperityDelta = 0, safetyDelta = 0, warDisruption = 0 } = {}) {
  const prosperity = Math.max(0, Math.min(100, Number(settlement.prosperity ?? 55) + prosperityDelta));
  const safety = Math.max(0, Math.min(100, Number(settlement.safety ?? 60) + safetyDelta));
  const popDelta = prosperity >= 65 && safety >= 55 ? 8 : prosperity < 30 || safety < 30 ? -12 : 0;
  const population = Math.max(50, Number(settlement.population ?? 420) + popDelta);
  const priceRes = updateRegionalCommodityPrice({
    basePrice: 100,
    oldPrice: Number(settlement.priceIndex ?? 100),
    supply: Math.max(15, prosperity),
    demand: Math.max(20, 110 - safety * 0.4),
    warDisruption,
  });
  return {
    ...settlement,
    population,
    prosperity,
    safety,
    priceIndex: priceRes.price,
    scarcityIndex: priceRes.scarcityIndex,
    status: prosperity >= 75 ? 'booming' : safety <= 25 ? 'besieged' : prosperity <= 25 ? 'declining' : 'steady',
  };
}

export function getBlackMarketListing(settlement = {}, realmId = 'fantasy') {
  const mult = Number(settlement.scarcityIndex || 1.0);
  const heat = Math.max(0, Math.min(10, Number(settlement.smugglingHeat || 2)));
  if (realmId === 'scifi') {
    return {
      heat,
      fence: 'Zero-Trace Broker',
      items: [
        { id: 'bm_shard', name: 'Ghost-Signed Transit Key', price: Math.round(45 * mult), contraband: true },
        { id: 'bm_coolant', name: 'Military Reactor Coolant', price: Math.round(35 * mult), contraband: true },
      ],
    };
  }
  return {
    heat,
    fence: 'Velvet-Tongue Fence',
    items: [
      { id: 'bm_seal', name: 'Forged Harbor Wax Seal', price: Math.round(40 * mult), contraband: true },
      { id: 'bm_oil', name: 'Alchemist Greek-Fire Flask', price: Math.round(30 * mult), contraband: true },
    ],
  };
}

export function sealFutureLetter(text = '', deliverOnDay = 3, currentDay = 1) {
  return {
    id: `flet_${currentDay}_${Date.now().toString(36)}`,
    writtenDay: currentDay,
    deliverOnDay: Math.max(currentDay + 1, Number(deliverOnDay || currentDay + 2)),
    text: String(text || '').trim().slice(0, 280),
  };
}

export function generateDawnLetters(state = {}, nextDay = 2) {
  const delivered = [];
  const remainingFuture = [];
  for (const fl of (state.futureLetters || [])) {
    if (Number(fl.deliverOnDay) <= nextDay) {
      delivered.push({
        id: `mail_${fl.id}`,
        day: nextDay,
        from: `${state.character?.name || 'Your Past Self'} (Sealed Day ${fl.writtenDay})`,
        subject: 'Letter to the Future',
        body: fl.text,
        read: false,
      });
    } else {
      remainingFuture.push(fl);
    }
  }
  const activeNemesis = (state.nemeses || [])[0];
  if (activeNemesis && nextDay % 3 === 0) {
    delivered.push({
      id: `mail_nem_${nextDay}_${activeNemesis.id}`,
      day: nextDay,
      from: `${activeNemesis.name} (${activeNemesis.rank})`,
      subject: 'A Mark Left at Dawn',
      body: `A charcoal note pinned to the doorframe: "${activeNemesis.name} has not forgotten your last meeting."`,
      read: false,
    });
  } else if (nextDay % 2 === 0 && (state.factions || []).length > 0) {
    const f = state.factions[nextDay % state.factions.length];
    delivered.push({
      id: `mail_fac_${nextDay}`,
      day: nextDay,
      from: f.name || 'Harbor Guild',
      subject: 'Dawn Dispatch',
      body: `${f.name || 'The Guild'} posted fresh work near ${state.currentLocation || 'Aurelia Crossing'}.`,
      read: false,
    });
  }
  return { delivered, remainingFuture };
}

/**
 * Diegetic hero-voice journal entry. If hero is cursed, corrupted, or transformed,
 * subtly flags/distorts belief so truth vs. belief becomes playable.
 */
export function composeJournalEntry(state = {}, summaryText = '') {
  const clean = String(summaryText || '').trim().slice(0, 220);
  if (!clean) return null;
  const cursed = (state.curses || []).length > 0 || (state.corruption?.level || 0) >= 3;
  const distortedText = cursed
    ? `${clean} (Yet my hand shakes as I write this — I swear the shadows agreed with me.)`
    : clean;
  return {
    id: `jrn_${state.turn || 0}_${Date.now().toString(36)}`,
    day: state.day || 1,
    turn: state.turn || 0,
    location: state.currentLocation || 'Aurelia Crossing',
    text: distortedText,
    unreliable: cursed,
  };
}

/**
 * Companion banter scheduler using ISO 24617-2 floor control on calm turns.
 */
export function maybeTriggerCompanionBanter(state = {}, turn = 0) {
  if (state.combat?.active || turn < 2 || turn % 4 !== 0) return null;
  const companions = Array.isArray(state.companions) ? state.companions : [];
  if (companions.length === 0) return null;
  const floor = createFloorState(companions.map(c => c.name));
  const pick = selectNextNpcSpeaker(
    floor,
    companions.map(c => ({ id: c.name, name: c.name, urgency: 0.4, assertiveness: 0.6 })),
    { topicTags: [state.currentLocation || 'travel'] }
  );
  if (!pick.winner) return null;
  return {
    speaker: pick.winner.name,
    line: `${pick.winner.name} glances across ${state.currentLocation || 'the road'}: "Quiet stretch. Makes me wonder what we missed back there."`,
  };
}

export function resolveDowntimeAction(state = {}, actionId = 'recover') {
  const actions = {
    train: { label: 'Train', xpDelta: 35, goldDelta: -5, note: 'Drilled forms and footwork (+35 XP, -5 gp).' },
    craft: { label: 'Craft', xpDelta: 15, goldDelta: 10, note: 'Assembled field supplies and sold surplus (+10 gp, +15 XP).' },
    carouse: { label: 'Carouse', sparkDelta: 1, goldDelta: -8, note: 'Shared drinks and gathered dockside gossip (+1 Spark, -8 gp).' },
    investigate: { label: 'Investigate', clueText: `Downtime lead traced near ${state.currentLocation || 'Aurelia Crossing'}`, note: 'Followed cold threads and logged a fresh Mystery Board clue.' },
    recover: { label: 'Recover', healHp: 12, healInjury: true, note: 'Rested and tended wounds (+12 HP, accelerated injury recovery).' },
    safehouse: { label: 'Tend Safehouse', guildPointsDelta: 10, note: 'Reinforced quarters and ledger contacts (+10 Guild Points).' },
  };
  return actions[actionId] || actions.recover;
}

export function generateReligionsFromLegends(legends = {}) {
  const sultans = Array.isArray(legends?.sultans) ? legends.sultans : [];
  if (sultans.length === 0) {
    return [
      { id: 'rel_lantern', name: 'Order of the Twin Lanterns', tenet: 'Never extinguish a traveler’s light.', rival: 'Salt-Debt Heresy' },
      { id: 'rel_salt', name: 'Covenant of Salt & Ledger', tenet: 'Every oath carries exact weight.', rival: 'Order of the Twin Lanterns' },
    ];
  }
  return sultans.slice(0, 3).map((s, idx) => ({
    id: `rel_${idx + 1}`,
    name: `Faith of ${s.name}`,
    tenet: `Honor the charter of ${s.favoredFaction}; oppose ${s.rivalFaction}.`,
    sacredSite: s.delveSite,
    rival: s.rivalFaction,
  }));
}
