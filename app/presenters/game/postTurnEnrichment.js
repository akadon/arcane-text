// Post-turn specialist council callback dispatcher extracted from useTurnRunner.js.

import {
  runPostTurnCouncil,
  buildContinuityPatch,
  buildRelationshipPatch,
  buildBodyIdentityPatch,
  buildCartographerPatch,
  buildLootAuditPatch,
  buildFactionDiplomatPatch,
  buildQuestDetectivePatch,
  buildAtmospherePatch,
  buildCompanionPatch,
  buildPersonaAgendaPatch,
  buildExtractionVerifierPatch,
  buildVowGoalPatch,
  buildClockTensionPatch,
  buildVisualContinuityPatch,
  buildCodexLorePatch,
  buildOffscreenAgendaPatch,
} from '../../../ai/agents/index';

export function dispatchPostTurnEnrichment({
  draft, result, dispatch, setTurnNotice, stateRef, isStillCurrent, paintWithMeta,
}) {
  if (draft._agentPreResults?.companion) {
    const cPatch = buildCompanionPatch(draft._agentPreResults.companion);
    if (cPatch) dispatch('APPLY_AGENT_ENRICHMENT', cPatch);
  }
  if (Array.isArray(draft._agentPreResults?.personas) && draft._agentPreResults.personas.length) {
    const pPatch = buildPersonaAgendaPatch(draft._agentPreResults.personas);
    if (pPatch) dispatch('APPLY_AGENT_ENRICHMENT', pPatch);
  }

  const beforeNpcSet = new Set((draft.committedState?.codex?.npcs || []).map(n => String(n?.name || '').toLowerCase()));
  const turnNpcNamesAdded = (result.committedState.codex?.npcs || [])
    .filter(n => n?.name && !beforeNpcSet.has(String(n.name).toLowerCase()))
    .map(n => n.name);
  const beforeItemIds = new Set((draft.committedState?.inventory || []).map(i => i?.id).filter(Boolean));
  const turnItemsAdded = (result.committedState.inventory || []).filter(i => i?.id && !beforeItemIds.has(i.id));

  runPostTurnCouncil(result.committedState, {
    command: draft.command,
    prose: result.cleanProse,
    locationChanged: result.locationChanged,
    dayChanged: (result.committedState.day || 1) !== (draft.committedState.day || 1),
    formChanged: result.formChanged,
    clockClimax: result.clockClimax,
    turnItemsAdded,
    lowConfidenceSpans: result.extractionReport?.lowConfidenceSpans || [],
    narratorImageTags: result.imageTags,
    narratorImageMode: result.imageMode,
    narratorImageNegTags: result.imageNegTags,
    narratorImageChanged: result.imageChanged,
    baselineChoices: result.committedState.actionChoices,
  }, {
    onArtReady: paintWithMeta,
    onContinuityReady(audit) {
      if (!isStillCurrent()) return;
      const patch = buildContinuityPatch(stateRef.current, audit, { turnNpcNamesAdded });
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onExtractionVerifyReady(verified) {
      if (!isStillCurrent()) return;
      const patch = buildExtractionVerifierPatch(stateRef.current, verified, { turnNpcNamesAdded });
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onRelationshipReady(rel) {
      if (!isStillCurrent()) return;
      const patch = buildRelationshipPatch(stateRef.current, rel);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onBodyReady(body) {
      if (!isStillCurrent()) return;
      const patch = buildBodyIdentityPatch(body);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onCartographerReady(cart) {
      if (!isStillCurrent()) return;
      const patch = buildCartographerPatch(cart);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onLootAuditReady(loot) {
      if (!isStillCurrent()) return;
      const patch = buildLootAuditPatch(stateRef.current, loot, { turnItemsAdded });
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onQuestDetectiveReady(qData) {
      if (!isStillCurrent()) return;
      const patch = buildQuestDetectivePatch(stateRef.current, qData);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onAtmosphereReady(atmo) {
      if (!isStillCurrent()) return;
      const patch = buildAtmospherePatch(atmo);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
      if (atmo?.ambientTrack && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('arcane-ambient-hint', { detail: { track: atmo.ambientTrack } }));
      }
    },
    onFactionDiplomatReady(fac) {
      if (!isStillCurrent()) return;
      const patch = buildFactionDiplomatPatch(stateRef.current, fac);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onFactCheckReady(report) {
      if (!isStillCurrent()) return;
      if (report?.severity === 'major' && report.violations?.[0]?.detail) {
        setTurnNotice({
          kind: 'continuity',
          text: `Continuity slip: ${String(report.violations[0].detail).slice(0, 120)}`,
        });
      }
    },
    onVisualContinuityReady(vis) {
      if (!isStillCurrent()) return;
      const patch = buildVisualContinuityPatch(vis);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onVowGoalReady(vowData) {
      if (!isStillCurrent()) return;
      const patch = buildVowGoalPatch(stateRef.current, vowData);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onClockTensionReady(clkData) {
      if (!isStillCurrent()) return;
      const patch = buildClockTensionPatch(stateRef.current, clkData, { command: draft.command });
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onCodexLoreReady(loreData) {
      if (!isStillCurrent()) return;
      const patch = buildCodexLorePatch(stateRef.current, loreData);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onNpcAgendaSimReady(simList) {
      if (!isStillCurrent()) return;
      const patch = buildOffscreenAgendaPatch(stateRef.current, simList);
      if (patch) dispatch('APPLY_AGENT_ENRICHMENT', patch);
    },
    onChoicesReady(choiceRes) {
      if (!isStillCurrent()) return;
      if (choiceRes?.upgrade && choiceRes.choices?.length >= 3) {
        dispatch('SET_ACTION_CHOICES', choiceRes.choices);
      }
    },
    onSpeechPlanReady(voiceRes) {
      if (!isStillCurrent()) return;
      const segs = Array.isArray(voiceRes) ? voiceRes : voiceRes?.segments;
      if (Array.isArray(segs) && segs.length > 0) {
        dispatch('UPDATE_LAST_NARRATION_SPEECH_PLAN', segs);
      }
    },
    onWorldSimReady(simRes) {
      if (!isStillCurrent()) return;
      if (simRes?.rumor) {
        dispatch('APPLY_AGENT_ENRICHMENT', {
          worldRumor: { name: simRes.sourceFaction || simRes.location || 'World Rumor', description: simRes.rumor },
        });
      }
    },
    onChroniclerReady(chron) {
      if (!isStillCurrent()) return;
      if (chron?.recap) dispatch('SET_SESSION_RECAP', chron.recap);
    },
  }).catch(() => {});
}
