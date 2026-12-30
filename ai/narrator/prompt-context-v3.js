/**
 * Live Prompt Context Builder for Volume 2 & Living-World Features.
 * Kept modular so ai/narrator/ai-prompt.js stays well under the 500-line cap.
 */

import { getAttitudeProfile } from '../../engine/world/society/stances.js';
import { listLegalAffordances } from '../../engine/core/affordance-graph.js';
import { retrieveRelevantMemories } from '../../engine/memory/rag-index.js';

export function buildV3LivePromptLines(state = {}) {
  const lines = [];
  const attitude = getAttitudeProfile(state.attitude || 'distanced');
  lines.push(`Player Stance (${attitude.label}): ${attitude.promptCue}`);

  if (state.intensityDirector?.phase) {
    lines.push(`Drama Pacing Phase: ${state.intensityDirector.phase} (intensity ${state.intensityDirector.intensity ?? 0.2}).`);
  }
  if ((state.nemeses || []).length > 0) {
    lines.push(`Active Nemeses: ${state.nemeses.slice(0, 3).map(n => `${n.name} (${n.rank}/${n.grudgeTier}${n.scars?.length ? `, scars:${n.scars.join(',')}` : ''})`).join('; ')}.`);
  }
  if ((state.heroHooks || []).length > 0) {
    lines.push(`Hero Hooks: ${state.heroHooks.slice(0, 3).map(h => `${h.type}: ${h.label}`).join(' | ')}.`);
  }
  if ((state.bonds || []).length > 0) {
    lines.push(`Bonds: ${state.bonds.slice(0, 3).map(b => `${b.target} (${b.kind})`).join(', ')}.`);
  }
  if ((state.phobias || []).length > 0) {
    lines.push(`Phobias/Vices: ${state.phobias.map(p => p.name).join(', ')}.`);
  }
  if ((state.lingeringInjuries || []).length > 0) {
    lines.push(`Lingering Injuries: ${state.lingeringInjuries.map(i => `${i.name} (${i.daysRemaining}d)`).join(', ')}.`);
  }
  if (state.activeChase?.active) {
    lines.push(`ACTIVE CHASE vs ${state.activeChase.target}: Gap ${state.activeChase.gap}/${state.activeChase.goalGap} — Obstacle: ${state.activeChase.obstacle}.`);
  }
  if (state.activeHeist?.active) {
    lines.push(`ACTIVE HEIST (${state.activeHeist.target}): Phase ${state.activeHeist.phase}, Alarm ${state.activeHeist.alarm}/${state.activeHeist.maxAlarm}.`);
  }
  if (state.activeSiege?.active) {
    lines.push(`ACTIVE SIEGE vs ${state.activeSiege.enemyForce}: Ally Morale ${state.activeSiege.allyMorale} vs Enemy ${state.activeSiege.enemyMorale}.`);
  }
  if (state.sceneAffordances) {
    const legal = listLegalAffordances(state.sceneAffordances).slice(0, 6);
    if (legal.length > 0) {
      lines.push(`Legal Scene Affordances: ${legal.map(a => `${a.verb} ${a.label}`).join(', ')}.`);
    }
  }
  if (state.timeLoop?.active) {
    lines.push(`TIME LOOP #${state.timeLoop.loopCount || 1}: Hero retains ${state.timeLoop.retainedKnowledge?.length || 0} memory thread(s) from prior loops.`);
  }
  if (state.narratorPersona?.active) {
    lines.push(`Narrator Persona (${state.narratorPersona.name}, mood: ${state.narratorPersona.mood}): Speak with subtle meta-personality when addressed.`);
  }
  if ((state.worldLegends?.sultans || []).length > 0) {
    lines.push(`Historical Legends: ${state.worldLegends.sultans.slice(0, 2).map(s => `${s.name} (${s.delveSite})`).join('; ')}.`);
  }
  const serendipity = retrieveRelevantMemories(state, state._actionQuery || '', { limit: 6, includeSerendipity: true }).find(m => m.serendipity);
  if (serendipity) {
    lines.push(`Long-Campaign Callback: ${serendipity.text}`);
  }
  return lines;
}
