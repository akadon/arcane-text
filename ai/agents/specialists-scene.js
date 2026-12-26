// Pre-turn scene, emotional tone, spatial staging, ecology, local gossip & threat-telegraph specialists.

import { isCalmAction } from '../../engine/core/director.js';
import { getLocationAtmosphere, propagateRumorsAcrossGraph } from '../../engine/world/ecology/ecology.js';
import { evaluateEnvironmentAffordances } from '../../engine/rules/survival.js';
import { computeMarketSnapshot } from '../../engine/world/economy/market-sim.js';
import { getWitnessScopedEvents } from '../../engine/world/society/witness-network.js';
import { runSpecialistAgent } from './client.js';
import { getLastNarration } from './shared.js';

export async function runEmotionToneDetector(state, command, opts = {}) {
  const calm = isCalmAction(command);
  const lastText = getLastNarration(state?.history, 420);
  const fallback = () => ({
    playerTone: calm ? 'calm' : 'curious',
    subtext: '',
    emotionalContinuity: '',
    avoidOverwritingAgency: true,
    brief: calm ? 'Keep tone relaxed and grounded.' : '',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are an Emotion & Tone Continuity Detector for a story-first RPG. Read the player command and recent beat. Identify the hero emotional posture and subtext so NPCs respond believably WITHOUT forcing emotions onto the player. Return ONLY JSON: {"playerTone":"calm|curious|warm|playful|guarded|weary|tense|resolute|tender","subtext":"","emotionalContinuity":"1 short cue","brief":"concise tone note"}.',
    },
    {
      role: 'user',
      content: `Mood: ${state.narrativeMood || 'epic'} | Form: ${state.character?.form || 'baseline'}\nLast scene: ${lastText || 'Opening scene'}\nPlayer action: ${command}`,
    },
  ];
  return runSpecialistAgent('emotion_tone_detector', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatEmotionBrief(data) {
  if (!data || (!data.brief && !data.emotionalContinuity && !data.subtext)) return '';
  const parts = [data.playerTone ? `tone:${data.playerTone}` : '', data.subtext || '', data.emotionalContinuity || data.brief || ''].filter(Boolean);
  return parts.length ? `[EMOTION & TONE] ${parts.join(' · ')}`.slice(0, 220) : '';
}

export async function runSpatialStageDirector(state, command, opts = {}) {
  const lastText = getLastNarration(state?.history, 620);
  const equipped = Object.values(state.equipment || {}).filter(Boolean).map(i => i.name).slice(0, 4).join(', ');
  const fallback = () => ({
    positions: '',
    heldItems: equipped || 'none noted',
    exits: '',
    brief: '',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are a Spatial Stage & Continuity Director. Track physical staging from the last scene: where each visible person stands, what the hero currently holds, distances, and exits. Prevent teleporting objects or vanishing bystanders. Return ONLY JSON: {"positions":"","heldItems":"","exits":"","brief":"1 concise physical staging anchor"}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'} (${state.locationEnvironment || 'town'})\nEquipped: ${equipped || 'none'}\nLast scene: ${lastText || 'Opening'}\nPlayer action: ${command}`,
    },
  ];
  return runSpecialistAgent('spatial_stage_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatSpatialBrief(data) {
  if (!data || (!data.brief && !data.positions && !data.exits)) return '';
  const parts = [data.positions || '', data.exits ? `exits:${data.exits}` : '', data.brief || ''].filter(Boolean);
  return parts.length ? `[SPATIAL STAGING] ${parts.join(' · ')}`.slice(0, 240) : '';
}

export function shouldRunEcologyDirector(state) {
  const eco = getLocationAtmosphere(state);
  const surv = evaluateEnvironmentAffordances(state);
  const weather = String(state?.weather || 'clear').toLowerCase();
  return weather !== 'clear' || eco.lightLevel !== 'bright' || surv.needsLight || surv.formPerks.length > 0;
}

export async function runEcologyWeatherDirector(state, command, opts = {}) {
  const eco = getLocationAtmosphere(state);
  const surv = evaluateEnvironmentAffordances(state);
  const fallback = () => ({
    sensoryDetail: '',
    visibilityCue: eco.lightLevel,
    brief: surv.needsLight ? 'Dark surroundings without light source.' : '',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are an Ecology & Weather Sensory Director. Convert weather, light level, biome, and form affordances into ONE crisp tactile sensory detail the narrator can weave naturally into the scene. Return ONLY JSON: {"sensoryDetail":"","visibilityCue":"","brief":"1 short physical atmosphere cue"}.',
    },
    {
      role: 'user',
      content: `Place: ${state.currentLocation || 'Aurelia Crossing'} (${state.locationEnvironment || 'town'}) | Time: ${state.timeOfDay || 'morning'} | Weather: ${state.weather || 'clear'}\nLight: ${eco.lightLevel} | Crowd: ${eco.crowdDensity} | NeedsLight: ${surv.needsLight} | Perks: ${surv.formPerks.join('; ') || 'none'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('ecology_weather_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatEcologyBrief(data) {
  if (!data || (!data.brief && !data.sensoryDetail)) return '';
  return `[ECOLOGY & SENSES] ${data.sensoryDetail || data.brief}`.slice(0, 220);
}

export function shouldRunRumorGossipScout(state) {
  if (state?.combat?.active) return false;
  const env = String(state?.locationEnvironment || 'town').toLowerCase();
  if (!['town', 'scifi'].includes(env)) return false;
  const turn = Number(state?.turn) || 0;
  return turn >= 1 && turn % 3 === 0;
}

export async function runRumorGossipScout(state, command, opts = {}) {
  const scoped = getWitnessScopedEvents(state, state.currentLocation).slice(-4).map(e => e.summary || e.text || e.object).filter(Boolean);
  const market = computeMarketSnapshot(state, state.currentLocation);
  const clocks = (state.worldClocks || []).filter(c => c.progress > 0 && c.progress < c.max).slice(0, 3).map(c => `${c.name}(${c.progress}/${c.max})`);
  const spread = propagateRumorsAcrossGraph(
    state.worldGraph,
    (state.codex?.terms || []).slice(-6).map(t => ({ text: `${t.name}: ${t.description}`, origin: t.location || state.currentLocation, lastSpreadDay: Math.max(0, (state.day || 1) - 1) })),
    state.day || 1,
  ).filter(r => r.knownAt.includes(state.currentLocation || 'Aurelia Crossing')).slice(0, 2).map(r => r.text);
  const fallback = () => ({ overheardLine: '', topic: '', brief: '' });
  const messages = [
    {
      role: 'system',
      content: 'You are a Local Rumor & Tavern Gossip Scout. Produce ONE grounded ambient street/tavern chatter snippet strictly from witnessed local events, market shifts, or active clocks. NEVER invent an unsolicited quest or pushy stranger. Return ONLY JSON: {"overheardLine":"","topic":"","brief":"optional background rumor cue"}.',
    },
    {
      role: 'user',
      content: `Place: ${state.currentLocation || 'Aurelia Crossing'}\nLocal events: ${scoped.join('; ') || 'quiet day'}\nNearby rumors: ${spread.join('; ') || 'none'}\nMarket notes: ${market.notes.join('; ') || 'steady'}\nClocks: ${clocks.join(', ') || 'none'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('rumor_gossip_scout', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatRumorBrief(data) {
  if (!data || (!data.overheardLine && !data.brief)) return '';
  return `[LOCAL CHATTER] ${data.overheardLine || data.brief}`.slice(0, 220);
}

export function shouldRunThreatTelegraph(state) {
  if (state?.combat?.active) return true;
  if ((state?.activeTraps || []).length > 0) return true;
  if ((state?.fate?.dread || 0) >= 3) return true;
  return (state?.worldClocks || []).some(c => c.max > 0 && (c.progress / c.max) >= 0.75 && c.progress < c.max);
}

export async function runThreatTelegraphDirector(state, command, opts = {}) {
  const calm = isCalmAction(command);
  const nearClocks = (state.worldClocks || []).filter(c => c.max > 0 && (c.progress / c.max) >= 0.75 && c.progress < c.max).map(c => `${c.name} (${c.progress}/${c.max})`);
  const fallback = () => ({
    warningSign: '',
    peacefulExit: 'step back or detour safely',
    brief: calm ? 'Hold danger back during calm beat; show only a distant omen if relevant.' : '',
  });
  const messages = [
    {
      role: 'system',
      content: 'You are a Fair Threat Telegraph Director. Whenever real danger approaches (clocks near climax, traps, high dread, or combat), give ONE observable warning sign AND ONE clear peaceful exit or avoidance route. NEVER ambush during a calm beat. Return ONLY JSON: {"warningSign":"","peacefulExit":"","brief":"fair telegraph rule"}.',
    },
    {
      role: 'user',
      content: `Calm action: ${calm} | Combat: ${Boolean(state.combat?.active)} | Dread: ${state.fate?.dread || 0} | Traps: ${(state.activeTraps || []).length}\nNear-climax clocks: ${nearClocks.join(', ') || 'none'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('threat_telegraph_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatThreatTelegraphBrief(data) {
  if (!data || (!data.warningSign && !data.brief)) return '';
  const parts = [data.warningSign ? `sign:${data.warningSign}` : '', data.peacefulExit ? `exit:${data.peacefulExit}` : '', data.brief || ''].filter(Boolean);
  return parts.length ? `[FAIR TELEGRAPH] ${parts.join(' · ')}`.slice(0, 240) : '';
}
