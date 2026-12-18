import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { Store } from '../services/storage';
import { ACHIEVEMENTS } from '../services/systems';
import { getActiveTransformationSummary, getNextStageInTree } from '../services/transformations';
import { applyAnatomyMutation, createAnatomyGraph } from '../services/anatomy-graph';
import { characterPortraitSignature, getComfySettings, randomSpeciesCoat, setComfySettings } from '../services/media';
import ContextMap from './ContextMap';
import { useMediaSrc } from '../hooks/useMediaSrc';

function MorphTimelineCard({ entry }) {
  const resolvedUrl = useMediaSrc(entry);
  return (
    <div className="morph-timeline-card" title={`${entry.form} · Turn ${entry.turn}`}>
      {resolvedUrl ? <img src={resolvedUrl} alt={entry.form} /> : <div className="morph-timeline-placeholder">✦</div>}
      <span>{entry.form}</span>
    </div>
  );
}

export function SaveLoadModal({ onSave, onLoad, onClose }) {
  const { state } = useGame();
  const [, setRevision] = useState(0);
  const saves = Object.entries(Store.get(state.username)).filter(([k]) => k.startsWith('slot_'));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" role="dialog" aria-modal="true" aria-label="Save and Load" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Save / Load</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close save modal">&times;</button>
        </div>
        <div className="save-slots">
          {(() => {
            const allSlots = new Set([1, 2, 3, 4, 5, 6, 7, 8]);
            saves.forEach(([k]) => { const n = parseInt(k.replace('slot_', ''), 10); if (!isNaN(n)) allSlots.add(n); });
            return [...allSlots].sort((a, b) => a - b);
          })().map(slot => {
            const key = `slot_${slot}`;
            const data = saves.find(([k]) => k === key);
            return (
              <div key={slot} className="save-slot">
                <div className="save-slot-num">Slot {slot}</div>
                {data ? (
                  <div className="save-slot-info">
                    <span>{data[1].character?.name}</span>
                    <span>{data[1].currentLocation || 'Aurelia'} · Turn {data[1].turn}, Lv {data[1].level}</span>
                    <span className="save-date">{new Date(data[1].savedAt).toLocaleDateString()}</span>
                  </div>
                ) : (
                  <div className="save-slot-empty">Empty</div>
                )}
                <div className="save-slot-actions">
                  <button className="btn-tiny" onClick={() => { onSave(slot); setRevision(r => r + 1); }}>Save</button>
                  {data && <button className="btn-tiny" onClick={() => { if (window.confirm('Load this save? Current progress will be lost.')) onLoad(slot); }}>Load</button>}
                  {data && <button className="btn-tiny danger" onClick={() => { Store.delete(state.username, slot); setRevision(r => r + 1); }}>Del</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function HelpModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" role="dialog" aria-modal="true" aria-label="Guide and Shortcuts" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Guide &amp; Shortcuts</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close guide">&times;</button>
        </div>
        <div className="help-content">
          <p>Type any natural action or pick one of the 3 forward choices. The world responds automatically—travel, rumors, shops, creative threats, and transformations unfold directly in the story.</p>

          <h3>Quick Shortcuts</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>1 / 2 / 3</kbd></td><td>Choose one of the 3 forward paths</td></tr>
              <tr><td><kbd>C / I / Q / R</kbd></td><td>Open Hero / Pack / Chronicle / Camp</td></tr>
              <tr><td><kbd>M</kbd></td><td>Expand World Atlas</td></tr>
              <tr><td><kbd>Ctrl+O</kbd></td><td>Oracle of Fate</td></tr>
              <tr><td><kbd>Ctrl+S / Ctrl+Z</kbd></td><td>Save Slots / Undo last turn</td></tr>
              <tr><td><kbd>Esc</kbd></td><td>Close any drawer or overlay</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function MapModal({ onClose }) {
  const { state } = useGame();
  const locations = Object.values(state.worldGraph?.nodes || {}).filter(n => n.status !== 'unseen');

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content map-modal" role="dialog" aria-modal="true" aria-label="Living World Atlas" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Living World Atlas</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close atlas">&times;</button>
        </div>
        <div className="map-container">
          <ContextMap expanded />
          <div className="map-grid">
            {locations.map((loc) => (
              <div key={loc.name} className={`map-node ${loc.name === state.currentLocation ? 'current' : ''}`}>
                <div className="map-node-dot" />
                <span className="map-node-name">{loc.name}{loc.status === 'rumored' ? ' (?)' : ''}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AchievementsModal({ onClose }) {
  const { state } = useGame();
  const unlocked = state.achievements || [];
  const allAch = Object.values(ACHIEVEMENTS);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Achievements ({unlocked.length}/{allAch.length})</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="achievements-list">
          {allAch.map(ach => {
            const earned = unlocked.find(u => u.id === ach.id);
            return (
              <div key={ach.id} className={`achievement-item ${earned ? 'earned' : 'locked'}`}>
                <span className="achievement-icon">{earned ? '★' : '☆'}</span>
                <div className="achievement-info">
                  <span className="achievement-name">{ach.name}</span>
                  <span className="achievement-desc">{ach.description}</span>
                </div>
                {earned && <span className="achievement-turn">T{earned.unlockedAt}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GalleryCard({ img, index, onRemove, onZoom }) {
  const src = useMediaSrc(img);
  const [copied, setCopied] = useState(false);
  const specParts = [
    img.width && img.height ? `${img.width}×${img.height}` : '',
    img.mode && img.mode !== 'default' ? img.mode : '',
    img.elapsedMs ? `${(img.elapsedMs / 1000).toFixed(1)}s` : '',
  ].filter(Boolean);

  return (
    <figure className="gallery-card">
      {src ? (
        <button type="button" className="gallery-img-btn" onClick={() => onZoom?.({ src, img })} title="Inspect full size">
          <img src={src} alt={img.description || 'Scene illustration'} loading="lazy" />
        </button>
      ) : (
        <div className="gallery-empty">Loading art…</div>
      )}
      <figcaption className="gallery-caption">
        <div className="gallery-meta">
          <strong>{img.location || 'Scene'}</strong>
          <span>Turn {img.turn || '?'}</span>
        </div>
        {specParts.length > 0 && <div className="gallery-specs">{specParts.join(' · ')}</div>}
        {img.description && <p>{img.description}</p>}
        {img.prompt && (
          <details className="gallery-prompt-details">
            <summary>Prompt{img.seed !== undefined ? ` (#${img.seed})` : ''}</summary>
            <p className="gallery-prompt-text">{img.prompt}</p>
          </details>
        )}
        <div className="gallery-actions">
          {src && <a className="btn-tiny" href={src} download={`scene_t${img.turn || index}.${img.mediaHash ? 'webp' : 'png'}`}>Save</a>}
          {img.prompt && (
            <button
              type="button"
              className="btn-tiny"
              onClick={() => {
                navigator.clipboard?.writeText(img.prompt).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }).catch(() => {});
              }}
            >
              {copied ? 'Copied!' : 'Copy Prompt'}
            </button>
          )}
          <button
            className="btn-tiny danger"
            onClick={onRemove}
          >
            Remove
          </button>
        </div>
      </figcaption>
    </figure>
  );
}

export function GalleryModal({ onClose, onPaintScene }) {
  const { state, dispatch } = useGame();
  const images = [...(state.sceneIllustrations || [])].reverse();
  const [zoomed, setZoomed] = useState(null);

  return (
    <div className="modal-overlay" onClick={() => (zoomed ? setZoomed(null) : onClose())}>
      <div className="modal-content gallery-modal" role="dialog" aria-modal="true" aria-label="Chronicle Art Gallery" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Chronicle Art ({images.length})</h2>
          <div className="modal-header-actions">
            {onPaintScene && state.history?.length > 0 && (
              <button type="button" className="btn-tiny" disabled={state.loading} onClick={() => onPaintScene()}>Paint Current Scene</button>
            )}
            <button className="modal-close" onClick={onClose} aria-label="Close gallery">&times;</button>
          </div>
        </div>
        {images.length === 0 ? (
          <div className="gallery-empty">No scene illustrations generated yet.</div>
        ) : (
          <div className="gallery-grid">
            {images.map((img, i) => (
              <GalleryCard
                key={img.id || i}
                img={img}
                index={i}
                onZoom={setZoomed}
                onRemove={() => dispatch('REMOVE_SCENE_ILLUSTRATION', img.id || img.url)}
              />
            ))}
          </div>
        )}
      </div>
      {zoomed && (
        <div className="gallery-lightbox" onClick={e => { e.stopPropagation(); setZoomed(null); }}>
          <img src={zoomed.src} alt={zoomed.img?.description || 'Full-size illustration'} />
          <div className="gallery-lightbox-bar">
            <span>{zoomed.img?.location || 'Scene'}{zoomed.img?.width ? ` · ${zoomed.img.width}×${zoomed.img.height}` : ''}</span>
            <button type="button" className="btn-tiny" onClick={() => setZoomed(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function PortraitModal({ onClose, onRepaint }) {
  const { state, dispatch } = useGame();
  const char = state.character || {};
  const [identityDraft, setIdentityDraft] = useState(() => char.portraitIdentity || '');
  const [matureVisuals, setMatureVisuals] = useState(() => Boolean(getComfySettings().matureVisuals));
  const rawPortrait = useMediaSrc(state.characterPortrait);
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
          {portrait ? (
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
                <span className="morph-timeline-label">Morph Timeline ({timeline.length})</span>
                <div className="morph-timeline-strip">
                  {timeline.map(entry => (
                    <MorphTimelineCard key={entry.id} entry={entry} />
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
