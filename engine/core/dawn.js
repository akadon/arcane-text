// Unified Dawn Procedure
// Shared by explicit DAY_BREAK, implicit night->morning wrap, and RestModal Long Rest.
// Processes day advance, calendar, day_break marker, supplies, conditions, dawn curses,
// 4-in-6 faction agendas, and roaming SimAdventurers ONCE per dawn.
// Waiting for dawn NEVER grants free Long Rest HP/slot recovery.

import { resolveDawnCurses } from '../rules/curses';
import { runFourInSixFactionTurns } from '../world/factions';
import { advanceSimAdventurers } from '../world/companions';
import { createSeededRng } from '../rules/prng';
import { advanceWeatherMarkov } from '../world/ecology/ecology.js';
import { runSleepConsolidation } from '../turn/sleep-consolidation.js';
import { runFactionAssetTurn, updateRegionalCommodityPrice } from '../world/factions-assets.js';
import { generateDawnLetters, tickSettlement } from '../world/living-systems.js';
import { tickInjuryRecovery } from '../rules/encounters-special.js';
import { triggerTimeLoopReset } from './campaign-modes.js';

export function buildDawnEvents(state = {}, { random = null, includeWorldTick = true } = {}) {
  const currentDay = Number(state.day) || 1;
  const nextDay = currentDay + 1;
  const rand = random || createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 17 + currentDay * 31);
  const events = [];

  events.push({ type: 'SET_FLAG', payload: { key: 'factions_ticked_day', value: nextDay } });
  events.push({ type: 'SET_FLAG', payload: { key: 'day_phase_turns', value: 0 } });
  events.push({ type: 'SET_FLAG', payload: { key: 'night_turns_awake', value: 0 } });
  events.push({ type: 'SET_FLAG', payload: { key: 'skill_focus', value: 3 } });
  events.push({ type: 'SET_FLAG', payload: { key: 'skill_cooldowns', value: {} } });
  events.push({ type: 'SET_FLAG', payload: { key: 'active_channel', value: null } });
  events.push({ type: 'INCREMENT_DAY' });
  events.push({ type: 'ADD_DAY_BREAK_MARKER' });
  events.push({ type: 'SET_TIME', payload: 'morning' });
  events.push({ type: 'ADVANCE_CALENDAR', payload: 1 });
  events.push({ type: 'CONSUME_RESOURCES' });
  events.push({ type: 'TICK_CONDITIONS' });

  const dawn = resolveDawnCurses(state);
  (dawn.revealIds || []).forEach(id => events.push({ type: 'REVEAL_CURSE', payload: id }));
  if (dawn.goldLoss) {
    events.push({ type: 'ADJUST_RESOURCE', payload: { resource: 'gold', delta: -dawn.goldLoss } });
  }
  if (dawn.hpLoss) {
    events.push({ type: 'DAMAGE_CHARACTER', payload: { amount: dawn.hpLoss, source: 'dawn_curse' } });
  }
  (dawn.messages || []).forEach(message => {
    events.push({ type: 'ADD_SYSTEM', payload: { text: `Curse: ${message}` } });
  });

  if (includeWorldTick && state.flags?.factions_ticked_day !== nextDay) {
    const factionStep = runFourInSixFactionTurns(state.factions || [], rand);
    if (Array.isArray(factionStep.factions)) {
      events.push({ type: 'SET_FACTIONS', payload: factionStep.factions });
    }
    for (const zc of (factionStep.zoneChanges || [])) {
      events.push({ type: 'SET_ZONE_STATE', payload: { location: zc.location, zoneState: zc.zoneState } });
    }
    if ((factionStep.news || []).length > 0) {
      events.push({ type: 'ADD_SYSTEM', payload: { text: `Faction Agenda: ${factionStep.news[0]}` } });
    }
    if ((state.simAdventurers || []).length > 0) {
      events.push({
        type: 'SET_SIM_ADVENTURERS',
        payload: advanceSimAdventurers(state.simAdventurers, state.worldGraph, rand),
      });
    }
    const weatherRand = createSeededRng((state.rngSeed || 1337) + nextDay * 97);
    const seasons = ['spring', 'summer', 'autumn', 'winter'];
    const season = state.calendar?.season || seasons[Math.floor(((nextDay - 1) % 120) / 30)];
    const nextWeather = advanceWeatherMarkov(
      state.weather || 'clear',
      state.locationEnvironment || 'town',
      season,
      weatherRand,
    );
    if (nextWeather && nextWeather !== state.weather) {
      events.push({ type: 'SET_WEATHER', payload: nextWeather });
    }
    if (Array.isArray(state.biTemporalFacts) && state.biTemporalFacts.length > 0) {
      const consolidated = runSleepConsolidation({ ...state, day: nextDay });
      events.push({ type: 'SET_BITEMPORAL_FACTS', payload: consolidated.biTemporalFacts });
    }
    // Volume 2 + Living World dawn updates: faction assets, settlements, letters, injuries, time-loop
    if (Array.isArray(state.factions) && state.factions.length >= 2) {
      const clash = runFactionAssetTurn(
        { id: state.factions[0].id || 'f1', force: 3, cunning: 3, wealth: 3, hp: 12, facCreds: 5 },
        { id: state.factions[1].id || 'f2', force: 3, cunning: 3, wealth: 3, hp: 12, facCreds: 5 }
      );
      if (clash.incomeEarned > 0 && state.settlements && Object.keys(state.settlements).length > 0) {
        const nextSettlements = {};
        for (const [name, s] of Object.entries(state.settlements)) {
          const updated = tickSettlement(s, { warDisruption: clash.winner === 'tie' ? 0 : 0.1 });
          const econ = updateRegionalCommodityPrice({ basePrice: 100, oldPrice: updated.priceIndex, supply: updated.prosperity, demand: 70 });
          nextSettlements[name] = { ...updated, priceIndex: econ.price };
        }
        events.push({ type: 'SET_SETTLEMENTS', payload: nextSettlements });
      }
    }
    const mail = generateDawnLetters(state, nextDay);
    for (const letter of mail.delivered) {
      events.push({ type: 'ADD_LETTER', payload: letter });
      events.push({ type: 'ADD_SYSTEM', payload: { text: `✉ Dawn Letter from ${letter.from}: ${letter.subject}` } });
    }
    if ((state.lingeringInjuries || []).length > 0) {
      const rec = tickInjuryRecovery(state.lingeringInjuries);
      events.push({ type: 'SET_LINGERING_INJURIES', payload: rec.remaining });
      for (const h of rec.healed) {
        events.push({ type: 'ADD_SYSTEM', payload: { text: `🩹 Recovered from lingering injury: ${h.name}.` } });
      }
    }
    if (state.timeLoop?.active && nextDay > (state.timeLoop.dayAnchor || 1) + 2) {
      const reset = triggerTimeLoopReset(state);
      events.push({ type: 'UPDATE_TIME_LOOP', payload: reset.timeLoop });
      events.push({ type: 'ADD_SYSTEM', payload: { text: reset.notice } });
    }
  }

  return { nextDay, events, dawn };
}
