import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { buildMemoryDocuments, retrieveRelevantMemories } from '../../engine/memory/rag-index.js';
import { getActiveTransformationSummary } from '../../engine/world/transformations.js';
import { summarizeZoneChemistry } from '../../engine/rules/zone-chemistry.js';
import { findUnlinkedClueCluster } from '../../engine/memory/evidence-graph.js';
import { getWitnessScopedEvents } from '../../engine/world/society/witness-network.js';
import { runSpecialistAgent } from './client.js';
import { setLastFactCheck, setLastQualityCue } from './registry.js';
import { formatCausalEvent } from './shared.js';

export function shouldRunMemoryCurator(state) {
  return buildMemoryDocuments(state).length >= 5;
}

export async function runMemoryCuratorAgent(state, command, opts = {}) {
  const allDocs = buildMemoryDocuments(state);
  const fallback = () => ({ selectedIds: [], continuityBridge: '', brief: '' });
  if (allDocs.length < 5) return { ok: false, source: 'skipped', agentId: 'memory_curator', data: fallback() };
  const ranked = retrieveRelevantMemories(state, command, 16);
  const docs = ranked.length > 0 ? ranked : allDocs.slice(0, 16);

  const catalog = docs.map(d => `${d.id}: ${d.text.slice(0, 110)}`).join('\n');
  const messages = [
    {
      role: 'system',
      content: 'You are a Semantic Memory Curator for a long-running RPG. Pick up to 4 memory IDs most relevant to the player action so the narrator never forgets older threads. Return ONLY JSON: {"selectedIds":[],"continuityBridge":"1 concise sentence linking past facts to now","brief":"short reminder"}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'}\nAction: ${command}\nMemories:\n${catalog}`,
    },
  ];
  return runSpecialistAgent('memory_curator', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatMemoryCuratorBrief(data) {
  if (!data || (!data.continuityBridge && !data.brief)) return '';
  return `[MEMORY CURATOR] ${data.continuityBridge || data.brief}`.slice(0, 260);
}

export function shouldRunMorphDirector(state) {
  const form = String(state?.character?.form || '').trim();
  if (form && !/^(human|original|normal|true|mortal|baseline)$/i.test(form)) return true;
  return Boolean(state?.character?.formTags?.length);
}

export async function runMorphDirectorAgent(state, command, opts = {}) {
  const hero = state.character || {};
  const isFeral = heroIsFeral(hero);
  const tree = getActiveTransformationSummary(hero);

  const fallback = () => ({
    physicalCue: '',
    practicalLimit: isFeral ? 'four-legged paws; no hands or upright gear' : '',
    bystanderReaction: '',
    brief: isFeral ? 'Honor quadruped form and sensory perception.' : '',
  });

  const messages = [
    {
      role: 'system',
      content: 'You are a Transformation & Body-Form Director. Track active form sensations, paws/tail/wings physics, and grounded bystander reactions. NEVER force an unconsented stage jump. Return ONLY JSON: {"physicalCue":"","practicalLimit":"","bystanderReaction":"","brief":"one short form cue"}.',
    },
    {
      role: 'user',
      content: `Form: ${hero.form || 'baseline'} | Feral: ${isFeral} | Desc: ${hero.formDescription || 'none'}\nTree: ${tree ? `${tree.treeName} (${tree.stage}/${tree.maxStage}) Boon: ${tree.boon} | Flaw: ${tree.flaw}` : 'custom'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('morph_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatMorphBrief(data) {
  if (!data || typeof data !== 'object') return '';
  const parts = [data.practicalLimit ? `limit:${data.practicalLimit}` : '', data.physicalCue || '', data.brief || ''].filter(Boolean);
  return parts.length ? `[MORPH DIRECTOR] ${parts.join(' · ')}`.slice(0, 240) : '';
}

export function shouldRunArcanaDirector(state, command = '', { spellCast = null } = {}) {
  if (spellCast?.summary) return true;
  return /\b(?:cast|spell|rune|ward|ritual|hex|magic|arcane|mana|ley|enchant|channel|summon|divine)\b/i.test(String(command || ''));
}

export async function runArcanaDirectorAgent(state, command, { spellCast = null } = {}, opts = {}) {
  const chem = summarizeZoneChemistry(state.zoneChemistry);
  const fallback = () => ({ resonanceCue: '', environmentalReaction: '', brief: '' });
  const messages = [
    {
      role: 'system',
      content: 'You are an Arcana & Zone Chemistry Director. Describe how spells, wards, or magitek resonate with local terrain and zone surfaces. Return ONLY JSON: {"resonanceCue":"","environmentalReaction":"","brief":"one short magic resonance cue"}.',
    },
    {
      role: 'user',
      content: `Env: ${state.locationEnvironment || 'town'} | ZoneChemistry: ${chem || 'none'} | SpellCast: ${spellCast?.summary || 'none'}\nAction: ${command}`,
    },
  ];
  return runSpecialistAgent('arcana_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatArcanaBrief(data) {
  if (!data || (!data.resonanceCue && !data.brief)) return '';
  return `[ARCANA DIRECTOR] ${data.resonanceCue || data.brief}`.slice(0, 220);
}

export async function runSceneDirectorSynthesizer(state, command, stage1Briefs = [], opts = {}) {
  const joined = (Array.isArray(stage1Briefs) ? stage1Briefs : []).filter(Boolean).join('\n');
  const fallback = () => ({ openingBeat: '', npcStances: '', guardrails: '', payoffTarget: '', unifiedBrief: '' });
  if (!joined) return { ok: false, source: 'skipped', agentId: 'scene_director', data: fallback() };

  const messages = [
    {
      role: 'system',
      content: 'You are the Stage-2 Scene Director Synthesizer. Reconcile the Stage-1 specialist briefs into ONE crisp, contradiction-free beat sheet for the Narrator. Preserve all P1 safety, de-escalation, afterlife, and morph constraints verbatim. Return ONLY JSON: {"openingBeat":"","npcStances":"","guardrails":"","payoffTarget":"","unifiedBrief":"2-3 crisp unified sentences"}.',
    },
    {
      role: 'user',
      content: `Hero: ${state.character?.name || 'Wanderer'} @ ${state.currentLocation || 'Aurelia Crossing'}\nAction: ${command}\nStage-1 Briefs:\n${joined.slice(0, 2800)}`,
    },
  ];
  return runSpecialistAgent('scene_director', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatUnifiedDirectorBrief(data) {
  if (!data || (!data.unifiedBrief && !data.openingBeat)) return '';
  const body = data.unifiedBrief || [data.openingBeat, data.guardrails, data.payoffTarget].filter(Boolean).join(' · ');
  return `[UNIFIED SCENE DIRECTION]\n${body}`.slice(0, 460);
}

export async function runFactCheckerAgent(state, { command = '', prose = '' } = {}, opts = {}) {
  const hero = state.character || {};
  const dead = (state.deathSaves?.failures || 0) >= 3;
  const feral = heroIsFeral(hero);
  const fallback = () => ({ passed: true, severity: 'none', violations: [] });

  const messages = [
    {
      role: 'system',
      content: 'You are an independent RPG Fact & Contradiction Verifier. Check the new prose strictly against ground truth: current hero name (not formerNames), feral quadruped constraints, death state (no silent revival), and location continuity. Return ONLY JSON: {"passed":true,"severity":"none|minor|major","violations":[{"kind":"","detail":"","fixHint":""}]}.',
    },
    {
      role: 'user',
      content: `Ground Truth: Name=${hero.name || 'Wanderer'}, FormerNames=${(hero.formerNames || []).join(',') || 'none'}, Feral=${feral}, Dead=${dead}, Location=${state.currentLocation || 'Aurelia Crossing'}\nAction: ${command}\nProse:\n${String(prose).slice(0, 1600)}`,
    },
  ];
  const res = await runSpecialistAgent('fact_checker', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
  if (res.ok && res.data) {
    const report = {
      passed: Boolean(res.data.passed),
      severity: ['none', 'minor', 'major'].includes(res.data.severity) ? res.data.severity : 'none',
      violations: Array.isArray(res.data.violations) ? res.data.violations.slice(0, 3) : [],
      turn: state.turn || 0,
    };
    setLastFactCheck(report);
    if (report.severity === 'major' && report.violations[0]?.fixHint) {
      setLastQualityCue({
        score: 5,
        note: String(report.violations[0].fixHint).slice(0, 180),
        flags: ['fact_check'],
        turn: state.turn || 0,
      });
    }
    res.data = report;
  }
  return res;
}

export function shouldRunFactionDiplomat(state, { command = '', prose = '' } = {}) {
  const factions = state?.factions || [];
  if (!factions.length) return false;
  const combined = `${command} ${prose}`.toLowerCase();
  if (factions.some(f => f?.name && combined.includes(f.name.toLowerCase()))) return true;
  const turn = Number(state?.turn) || 0;
  return turn >= 3 && turn % 5 === 0;
}

export async function runFactionDiplomatAgent(state, { command = '', prose = '' } = {}, opts = {}) {
  const fallback = () => ({ standingDeltas: [], politicalNote: '' });
  const factionList = (state.factions || []).slice(0, 6).map(f => `${f.name}(standing:${f.standing || 0})`).join(', ');
  const localEvents = getWitnessScopedEvents(state, state.currentLocation)
    .slice(-4)
    .map(formatCausalEvent)
    .filter(Boolean);
  const messages = [
    {
      role: 'system',
      content: 'You are a Faction Diplomat. Adjust faction standing ONLY if a faction actually witnessed or plausibly learned of the hero actions here. Clamp delta to -1..1. Return ONLY JSON: {"standingDeltas":[{"faction":"","delta":0,"reason":""}],"politicalNote":""}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'}\nFactions: ${factionList}\nWitnessed local/recent events: ${localEvents.join('; ') || 'none'}\nAction: ${command}\nScene:\n${String(prose).slice(0, 1300)}`,
    },
  ];
  return runSpecialistAgent('faction_diplomat', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}

export function shouldRunMysteryWeaver(state) {
  return Boolean(findUnlinkedClueCluster(state).needsPayoff);
}

export async function runMysteryWeaverAgent(state, command, opts = {}) {
  const cluster = findUnlinkedClueCluster(state);
  const fallback = () => ({ connectionHint: '', payoffOpportunity: '', brief: '' });
  if (!cluster.needsPayoff) {
    return { ok: false, source: 'skipped', agentId: 'mystery_weaver', data: fallback() };
  }
  const messages = [
    {
      role: 'system',
      content: 'You are a Mystery Weaver. The player has 3+ unlinked clues. Suggest ONE grounded payoff or link the narrator can reveal naturally—never invent a brand new mystery. Return ONLY JSON: {"connectionHint":"","payoffOpportunity":"","brief":"one concise payoff suggestion"}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'}\nAction: ${command}\nUnlinked Clues:\n${cluster.unlinked.slice(0, 6).map(c => `- ${c}`).join('\n')}`,
    },
  ];
  return runSpecialistAgent('mystery_weaver', messages, { ...opts, turn: state.turn || 0, phase: 'pre', fallback });
}

export function formatMysteryBrief(data) {
  if (!data || (!data.brief && !data.connectionHint && !data.payoffOpportunity)) return '';
  const body = data.brief || [data.connectionHint, data.payoffOpportunity].filter(Boolean).join(' · ');
  return `[MYSTERY PAYOFF] ${body}`.slice(0, 260);
}

export function shouldRunExtractionVerifier(turnPayload = {}) {
  return Array.isArray(turnPayload?.lowConfidenceSpans) && turnPayload.lowConfidenceSpans.length > 0;
}

export async function runExtractionVerifierAgent(state, { prose = '', lowConfidenceSpans = [] } = {}, opts = {}) {
  const fallback = () => ({ verifiedNpcs: [], rejectNames: [] });
  if (!Array.isArray(lowConfidenceSpans) || !lowConfidenceSpans.length) {
    return { ok: false, source: 'skipped', agentId: 'extraction_verifier', data: fallback() };
  }
  const spansText = lowConfidenceSpans.slice(0, 6).map(s => `${s.kind}: "${s.text}" (${s.reason || 'ambiguous'})`).join('\n');
  const messages = [
    {
      role: 'system',
      content: 'You are a strict Extraction Verifier. Disambiguate ONLY the flagged low-confidence spans from the scene prose. Separate actual sentient NPCs from objects/scenery/metaphors. Return ONLY JSON: {"verifiedNpcs":[{"name":"","description":""}],"rejectNames":[]}.',
    },
    {
      role: 'user',
      content: `Location: ${state.currentLocation || 'Aurelia Crossing'}\nFlagged spans:\n${spansText}\nScene excerpt:\n${String(prose).slice(0, 1000)}`,
    },
  ];
  return runSpecialistAgent('extraction_verifier', messages, { ...opts, turn: state.turn || 0, phase: 'post', fallback });
}
