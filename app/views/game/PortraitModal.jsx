import { useState } from 'react';
import { useGame } from '../../state/GameContext.jsx';
import { getActiveTransformationSummary, getNextStageInTree } from '../../../engine/world/transformations';
import { applyAnatomyMutation, createAnatomyGraph } from '../../../engine/world/anatomy-graph';
import { characterPortraitSignature, getComfySettings, randomSpeciesCoat, setComfySettings } from '../../../media/prompts/media';
import { useMediaSrc } from '../../hooks/useMediaSrc';

function MorphTimelineCard({ entry, selected, onSelect }) {
  const resolvedUrl = useMediaSrc(entry);
  return (
    <button
      type="button"
      className={`morph-timeline-card ${selected ? 'active' : ''}`}
      onClick={() => onSelect?.(entry)}
      title={`${entry.form} · Turn ${entry.turn || 0}`}
    >
      {resolvedUrl ? <img src={resolvedUrl} alt={entry.form} /> : <div className="morph-timeline-placeholder">✦</div>}
      <span>{entry.form}</span>
      <small>T{entry.turn || 0}</small>
    </button>
  );
}


export function PortraitModal({ onClose, onRepaint }) {
  const { state, dispatch } = useGame();
  const char = state.character || {};
  const [identityDraft, setIdentityDraft] = useState(() => char.portraitIdentity || '');
  const [matureVisuals, setMatureVisuals] = useState(() => Boolean(getComfySettings().matureVisuals));
  const [previewEntry, setPreviewEntry] = useState(null);
  const rawPortrait = useMediaSrc(state.characterPortrait);
  const previewSrc = useMediaSrc(previewEntry);
  const portraitFormMismatch = Boolean(
    rawPortrait
    && state.characterPortrait?.promptSignature !== characterPortraitSignature(char, state.bodyAnatomy)
    && String(state.characterPortrait?.form || 'Baseline').toLowerCase() !== String(char.form || 'Baseline').toLowerCase(),
  );
  const portrait = portraitFormMismatch ? '' : rawPortrait;
  const activeTransform = getActiveTransformationSummary(char);
  const timeline = state.portraitHistory || [];
  const nextStage = activeTransform ? getNextStageInTree(activeTransform.treeId, activeTransform.stage) : null;
  const isStabilized = Boolean(activeTransform && Number(state.flags?.[`stabilized_${activeTransform.treeId}`] || 0) >= activeTransform.stage);

  const purgeForm = () => {
    const cost = 150;
    const hexShards = (state.shards?.hex || 0) + (state.shards?.arcane || 0);
    if ((state.resources?.gold || 0) < cost || hexShards < 1) {
      dispatch('SET_TOAST', 'High Consecration requires 150 gp + 1 Arcane/Hex Shard');
      setTimeout(() => dispatch('SET_TOAST', null), 2600);
      return;
    }
    dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -cost });
    if ((state.shards?.hex || 0) >= 1) dispatch('ADJUST_SHARDS', { type: 'hex', delta: -1 });
    else dispatch('ADJUST_SHARDS', { type: 'arcane', delta: -1 });
    dispatch('UPDATE_CHARACTER_FORM', { form: '', description: '' });
    dispatch('UPDATE_CHARACTER_FORM_TAGS', []);
    const purgedAnatomy = applyAnatomyMutation(
      createAnatomyGraph({ ...char, form: '' }),
      { id: 'consecration_purge', label: 'Purge Rite', scar: `faint purge-brand from ${char.form || 'wild hex'}` },
    );
    dispatch('SET_BODY_ANATOMY', purgedAnatomy);
    if (activeTransform) {
      dispatch('SET_FLAG', { key: `stabilized_${activeTransform.treeId}`, value: 0 });
    }
    dispatch('ADJUST_CORRUPTION', { delta: 0, churchNotorietyDelta: 1, scar: `faint purge-brand from ${char.form || 'wild hex'}` });
    dispatch('ADD_SYSTEM', { text: `Consecration Purge Rite (150 gp + 1 Shard): ${char.form || 'Your form'} recedes painfully, leaving a faint ritual scar and drawing Church notice.` });
  };

  const stabilizeForm = () => {
    if (!activeTransform || isStabilized) return;
    dispatch('SET_FLAG', { key: `stabilized_${activeTransform.treeId}`, value: activeTransform.stage });
    dispatch('ADD_EPIPHANY', { name: `Stabilized: ${activeTransform.form}`, note: activeTransform.boon });
    dispatch('ADD_SYSTEM', { text: `Form Stabilized: ${activeTransform.form} — ${activeTransform.boon}` });
    dispatch('SET_TOAST', `Stabilized ${activeTransform.form}`);
    setTimeout(() => dispatch('SET_TOAST', null), 2200);
  };

  const catalyzeForm = () => {
    if (!activeTransform || !nextStage) return;
    const arcaneCount = state.shards?.arcane || 0;
    const hexCount = state.shards?.hex || 0;
    const goldCount = state.resources?.gold || 0;
    let costText;
    if (arcaneCount >= 1) {
      dispatch('ADJUST_SHARDS', { type: 'arcane', delta: -1 });
      costText = '1 Arcane Shard';
    } else if (hexCount >= 1) {
      dispatch('ADJUST_SHARDS', { type: 'hex', delta: -1 });
      costText = '1 Hex Shard';
    } else if (goldCount >= 35) {
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -35 });
      costText = '35 gp';
    } else {
      dispatch('SET_TOAST', 'Need 1 Arcane/Hex Shard or 35 gp to catalyze stage');
      setTimeout(() => dispatch('SET_TOAST', null), 2200);
      return;
    }
    dispatch('UPDATE_CHARACTER_FORM', { form: nextStage.form, description: `${nextStage.form} — ${nextStage.boon}` });
    dispatch('UPDATE_CHARACTER_FORM_TAGS', activeTransform.tags || []);
    const nextAnatomy = applyAnatomyMutation(
      state.bodyAnatomy || createAnatomyGraph(char),
      {
        id: `catalyze_${nextStage.form.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        label: nextStage.form,
        tags: activeTransform.tags || [],
      },
    );
    dispatch('SET_BODY_ANATOMY', nextAnatomy);
    dispatch('ADD_SYSTEM', { text: `Morph Catalyzed (${costText}): You ascend to Stage ${nextStage.stage} — ${nextStage.form} (${nextStage.boon}).` });
    dispatch('SET_TOAST', `Evolved into ${nextStage.form}`);
    setTimeout(() => dispatch('SET_TOAST', null), 2400);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content portrait-modal" role="dialog" aria-modal="true" aria-label="Character Portrait and Form" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{char.name || 'Adventurer'}</h2>
          <div className="modal-header-actions">
            {portrait && (
              <a
                className="btn-tiny"
                href={portrait}
                download={`${(char.name || 'hero').toLowerCase().replace(/[^a-z0-9]+/g, '_')}_portrait.${state.characterPortrait?.mediaHash ? 'webp' : 'png'}`}
              >
                Save
              </a>
            )}
            {onRepaint && (
              <button type="button" className="btn-tiny" onClick={() => onRepaint?.()} title="Generate a fresh portrait with a new seed">
                Repaint Portrait
              </button>
            )}
            <button className="modal-close" onClick={onClose} aria-label="Close portrait modal">&times;</button>
          </div>
        </div>
        <div className="portrait-modal-body">
          {previewEntry && previewSrc ? (
            <div className="portrait-preview-wrap">
              <img src={previewSrc} alt={`${previewEntry.form} (Turn ${previewEntry.turn || 0})`} className="portrait-modal-img" />
              <div className="portrait-preview-bar">
                <span>Chronicle of Form · {previewEntry.form} (Turn {previewEntry.turn || 0})</span>
                <button type="button" className="btn-tiny" onClick={() => setPreviewEntry(null)}>Back to Current</button>
              </div>
            </div>
          ) : portrait ? (
            <img src={portrait} alt={`${char.name || 'Adventurer'} portrait`} className="portrait-modal-img" />
          ) : (
            <div className="portrait-modal-empty">Portrait is still being painted…</div>
          )}
          <div className="portrait-modal-meta">
            <div><strong>Identity:</strong> {[char.sex, char.race, char.class].filter(Boolean).join(' · ')} (Lv {state.level || 1})</div>
            {(state.characterPortrait?.width || char.portraitSeed) && (
              <div className="gallery-specs">
                {[
                  state.characterPortrait?.width && state.characterPortrait?.height ? `${state.characterPortrait.width}×${state.characterPortrait.height}` : '',
                  state.characterPortrait?.sampler || '',
                  state.characterPortrait?.steps ? `${state.characterPortrait.steps}st` : '',
                  state.characterPortrait?.cfg ? `CFG ${state.characterPortrait.cfg}` : '',
                  state.characterPortrait?.cfgZeroStar ? 'Zero*' : '',
                  char.portraitSeed ? `Seed #${char.portraitSeed}` : '',
                  state.characterPortrait?.elapsedMs ? `${(state.characterPortrait.elapsedMs / 1000).toFixed(1)}s` : '',
                ].filter(Boolean).join(' · ')}
              </div>
            )}
            {char.form && <div><strong>Current Form:</strong> {char.form}</div>}
            {char.formDescription && <div><strong>Appearance:</strong> {char.formDescription}</div>}
            <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="setup-input"
                style={{ flex: 1, minWidth: 160 }}
                value={identityDraft}
                onChange={e => setIdentityDraft(e.target.value)}
                placeholder="Coat, scales, markings, eyes, physique..."
                aria-label="Character coat and appearance anchor"
              />
              <button
                type="button"
                className="btn-tiny"
                onClick={() => setIdentityDraft(randomSpeciesCoat(char.form || char.race))}
                title="Roll matching species coat & markings"
              >
                🎲 Look
              </button>
              <button
                type="button"
                className="btn-tiny"
                onClick={() => {
                  const trimmed = identityDraft.trim();
                  if (!trimmed) return;
                  dispatch('UPDATE_CHARACTER', { portraitIdentity: trimmed });
                  onRepaint?.({ portraitIdentity: trimmed, keepSeed: true });
                }}
                title="Save updated look and repaint using the same locked seed"
              >
                Save &amp; Repaint
              </button>
              <button
                type="button"
                className={`btn-tiny ${matureVisuals ? 'active' : ''}`}
                onClick={() => {
                  const next = !matureVisuals;
                  setMatureVisuals(next);
                  setComfySettings({ matureVisuals: next });
                }}
                title="Toggle 18+ uncensored visual prompt cues for Nova Furry XL"
              >
                18+ Art: {matureVisuals ? 'On' : 'Safe'}
              </button>
            </div>
            {activeTransform && (
              <div className="morph-build-card">
                <div className="morph-build-head">
                  <strong>{activeTransform.treeName}</strong>
                  <span>Stage {activeTransform.stage}/{activeTransform.maxStage}{isStabilized ? ' · ✓ Stabilized' : ''}</span>
                </div>
                <div className="morph-boon">+ Boon: {activeTransform.boon}</div>
                <div className="morph-flaw">− Flaw: {activeTransform.flaw}</div>
                <div className="morph-actions">
                  <button type="button" className="btn-tiny" disabled={isStabilized} onClick={stabilizeForm}>
                    {isStabilized ? '✓ Form Stabilized' : 'Stabilize Form'}
                  </button>
                  {nextStage && (
                    <button type="button" className="btn-tiny" onClick={catalyzeForm} title={`Evolve into ${nextStage.form}`}>
                      Catalyze → {nextStage.form}
                    </button>
                  )}
                  <button type="button" className="btn-tiny danger" onClick={purgeForm} title="High Consecration costs 150 gp + 1 Shard and leaves a faint scar">Purge Rite (150 gp + 1 Shard)</button>
                </div>
              </div>
            )}
            {timeline.length > 0 && (
              <div className="morph-timeline morph-timeline-section">
                <span className="morph-timeline-label">Chronicle of Form ({timeline.length})</span>
                <div className="morph-timeline-strip">
                  {timeline.map(entry => (
                    <MorphTimelineCard
                      key={entry.id}
                      entry={entry}
                      selected={previewEntry?.id === entry.id}
                      onSelect={e => setPreviewEntry(prev => (prev?.id === e.id ? null : e))}
                    />
                  ))}
                </div>
              </div>
            )}
            {char.description && <p className="portrait-modal-backstory">{char.description}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

