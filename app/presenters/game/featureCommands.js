/**
 * Slash command handlers for Volume 2 & New Gameplay Features.
 * Called by localCommands.js so every live feature is 1-command accessible.
 */

import { buildDailySeedConfig, generateOneShotCampaign, advanceGenerationLegacy, buildCampaignEpilogue, triggerTimeLoopReset, exportTurnPacket, buildHeliosGuidedOpening, resolveHeliosGuidedTurn, decodeCampaignSeed } from '../../../engine/core/campaign-modes.js';
import { createChaseEncounter, createHeistPlan, createSiegeBattle, createLogicPuzzle } from '../../../engine/rules/encounters-special.js';
import { createReactorState, triggerOvercharge, stabilizeReactor } from '../../../engine/rules/helios-heat.js';
import { resolveSpontaneousSpell, spendOmen } from '../../../engine/rules/spontaneous-magic.js';
import { getNpcScheduleLocation, propagateMutatingRumor, resolveDowntimeAction, sealFutureLetter } from '../../../engine/world/living-systems.js';

export function tryHandleFeatureCommand({ rawInput, cmd, cmdLower, current, dispatch }) {
  const hasSlash = String(rawInput || '').trim().startsWith('/');
  if (!hasSlash) return { handled: false, readOnly: false };

  if (cmdLower === 'session0') {
    dispatch('SET_MODAL', 'session_zero');
    return { handled: true, readOnly: true };
  }
  if (/^(hub|mystery|downtime|cartridge|letters)$/.test(cmdLower)) {
    dispatch('SET_MODAL', 'adventure_hub');
    return { handled: true, readOnly: true };
  }
  if (cmdLower === 'campfire') {
    dispatch('SET_SCENE_FRAME', 'Calm campfire scene — time paused, companions speak freely.');
    dispatch('ADD_SYSTEM', { text: '🔥 Campfire Mode active (clock paused).' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'chase') {
    dispatch('SET_ACTIVE_CHASE', createChaseEncounter());
    dispatch('ADD_SYSTEM', { text: '🏃 Chase Scene started (Gap 2/5).' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'heist') {
    dispatch('SET_ACTIVE_HEIST', createHeistPlan());
    dispatch('ADD_SYSTEM', { text: '🗝 Heist Planning started (Alarm 0/6).' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'siege') {
    dispatch('SET_ACTIVE_SIEGE', createSiegeBattle());
    dispatch('ADD_SYSTEM', { text: '🏰 Siege Battle started (Ally 6 vs Enemy 6 Morale).' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'puzzle') {
    dispatch('SET_ACTIVE_PUZZLE', createLogicPuzzle());
    dispatch('ADD_SYSTEM', { text: '⚙ Logic Puzzle spawned: Three-Lever Sluice Lock.' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'overcharge') {
    const res = triggerOvercharge(current.reactor || createReactorState());
    dispatch('SET_REACTOR', res.state);
    dispatch('ADD_SYSTEM', { text: `⚡ Overcharge (+${res.heatAdded} Heat → ${res.state.heat}/${res.state.heatCap}).` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'stabilize') {
    dispatch('SET_REACTOR', stabilizeReactor(current.reactor || createReactorState()));
    dispatch('ADD_SYSTEM', { text: '❄ Reactor stabilized (0 Heat).' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'omen') {
    const res = spendOmen(current.fate?.spark ?? 1, 'max_damage');
    if (res.ok) {
      dispatch('ADJUST_SPARK', -1);
      dispatch('ADD_SYSTEM', { text: `✦ Omen spent: ${res.effect.label}.` });
    } else {
      dispatch('ADD_SYSTEM', { text: 'No Spark/Omens remaining.' });
    }
    return { handled: true, readOnly: false };
  }
  if (cmdLower.startsWith('spontaneous')) {
    const [, tech = 'creo', form = 'ignem'] = cmdLower.split(/\s+/);
    const sp = resolveSpontaneousSpell({ technique: tech, form, techniqueScore: 6, formScore: 6, dieRoll: 6, targetLevel: 5 });
    dispatch('ADD_SYSTEM', { text: sp.ok ? `✨ Spontaneous ${tech} ${form}: total ${sp.castingTotal} (${sp.succeeded ? 'SUCCESS' : 'FIZZLE'}).` : 'Use /spontaneous <technique> <form>.' });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'oneshot') {
    const os = generateOneShotCampaign(current.rngSeed || 2026);
    dispatch('SET_CAMPAIGN_MODE', 'oneshot');
    dispatch('ADD_SYSTEM', { text: `🗺 One-Shot: ${os.rooms[0].title} — ${os.rooms[0].beat}` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'daily') {
    const daily = buildDailySeedConfig();
    dispatch('SET_RNG_SEED', daily.seed);
    dispatch('TOGGLE_IRONMAN', true);
    dispatch('ADD_SYSTEM', { text: `📅 Daily Seed ${daily.code} (${daily.date}) active.` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower.startsWith('seed ')) {
    const parsed = decodeCampaignSeed(cmd.slice(5));
    dispatch('SET_RNG_SEED', parsed.seed);
    dispatch('ADD_SYSTEM', { text: `🎲 Loaded seed ${parsed.seed} (${parsed.mode}/${parsed.crunch}).` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'timeloop') {
    const res = triggerTimeLoopReset(current);
    dispatch('UPDATE_TIME_LOOP', res.timeLoop);
    dispatch('ADD_SYSTEM', { text: res.notice });
    return { handled: true, readOnly: false };
  }
  if (cmdLower.startsWith('legacy')) {
    const heir = cmd.slice(6).trim() || `${current.character?.name || 'Hero'} II`;
    const leg = advanceGenerationLegacy(current, heir);
    dispatch('ADVANCE_LEGACY_GENERATION', leg);
    dispatch('ADD_SYSTEM', { text: `🏛 Generation ${leg.generation}: ${leg.nextCharacter.name} inherits the frontier.` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'epilogue') {
    const ep = buildCampaignEpilogue(current);
    dispatch('SET_EPILOGUE', ep);
    dispatch('SET_MODAL', 'adventure_hub');
    return { handled: true, readOnly: true };
  }
  if (cmdLower === 'pbp') {
    const pkt = exportTurnPacket(current);
    dispatch('ADD_SYSTEM', { text: `📨 Play-by-Post Packet (T${pkt.turn}, hash ${pkt.hash}) ready.` });
    return { handled: true, readOnly: true };
  }
  if (cmdLower.startsWith('schedule')) {
    const npc = cmd.slice(8).trim() || 'Ottilie';
    const loc = getNpcScheduleLocation(current.npcSchedules, npc, current.timeOfDay);
    dispatch('ADD_SYSTEM', { text: loc ? `🕒 ${npc} is typically at ${loc} (${current.timeOfDay}).` : `No schedule logged for ${npc}.` });
    return { handled: true, readOnly: true };
  }
  if (cmdLower === 'rumors') {
    const baseRumor = (current.rumors || [])[0] || { id: 'rum_1', originText: '3 smugglers hid a relic at Berth 4', currentText: '3 smugglers hid a relic at Berth 4', hops: 0 };
    const spread = propagateMutatingRumor(baseRumor, current.datalog, 'Ottilie', 'Hask', current.turn || 1);
    dispatch('SET_DATALOG', spread.store);
    dispatch('ADD_RUMOR', spread.rumor);
    dispatch('ADD_SYSTEM', { text: `🗣 Rumor (hop ${spread.rumor.hops}): "${spread.rumor.currentText}"` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower.startsWith('future ')) {
    const note = cmd.slice(7).trim();
    if (note) {
      dispatch('ADD_FUTURE_LETTER', sealFutureLetter(note, (current.day || 1) + 2, current.day || 1));
      dispatch('ADD_SYSTEM', { text: `✉ Sealed Letter to the Future for Day ${(current.day || 1) + 2}.` });
    }
    return { handled: true, readOnly: false };
  }
  if (cmdLower.startsWith('downtime ')) {
    const act = resolveDowntimeAction(current, cmdLower.slice(9).trim());
    dispatch('ADD_SYSTEM', { text: `🏕 Downtime (${act.label}): ${act.note}` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower.startsWith('helios')) {
    const sub = cmd.slice(6).trim();
    const reply = sub ? resolveHeliosGuidedTurn(current, sub) : buildHeliosGuidedOpening(current.character);
    dispatch('ADD_SYSTEM', { text: `🛰 Helios-9: ${reply}` });
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'voice') {
    const next = !current.voiceMode?.handsFree;
    dispatch('SET_VOICE_MODE', { active: next, handsFree: next });
    dispatch('ADD_SYSTEM', { text: `🎙 Hands-Free Voice Mode ${next ? 'ENABLED' : 'disabled'}.` });
    return { handled: true, readOnly: true };
  }

  return { handled: false, readOnly: false };
}
