import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { Store } from '../services/storage';
import { ACHIEVEMENTS } from '../services/systems';
import ContextMap from './ContextMap';

export function SaveLoadModal({ onSave, onLoad, onClose }) {
  const { state } = useGame();
  const [, setRevision] = useState(0);
  const saves = Object.entries(Store.get(state.username)).filter(([k]) => k.startsWith('slot_'));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Save / Load</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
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
                  {data && <button className="btn-tiny danger" onClick={() => { Store.delete(state.username, slot); onClose(); }}>Del</button>}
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
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Guide &amp; Shortcuts</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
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
      <div className="modal-content map-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Living World Atlas</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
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

export function GalleryModal({ onClose, onPaintScene }) {
  const { state, dispatch } = useGame();
  const images = [...(state.sceneIllustrations || [])].reverse();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content gallery-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Chronicle Art ({images.length})</h2>
          <div className="modal-header-actions">
            {onPaintScene && state.history?.length > 0 && (
              <button type="button" className="btn-tiny" onClick={onPaintScene}>Paint Current Scene</button>
            )}
            <button className="modal-close" onClick={onClose}>&times;</button>
          </div>
        </div>
        {images.length === 0 ? (
          <div className="gallery-empty">No scene illustrations generated yet.</div>
        ) : (
          <div className="gallery-grid">
            {images.map((img, i) => (
              <figure key={img.id || i} className="gallery-card">
                <img src={img.url} alt={img.description || 'Scene illustration'} loading="lazy" />
                <figcaption className="gallery-caption">
                  <div className="gallery-meta">
                    <strong>{img.location || 'Scene'}</strong>
                    <span>Turn {img.turn || '?'}</span>
                  </div>
                  {img.description && <p>{img.description}</p>}
                  <div className="gallery-actions">
                    <a className="btn-tiny" href={img.url} download={`scene_t${img.turn || i}.png`}>Save</a>
                    <button
                      className="btn-tiny danger"
                      onClick={() => dispatch('REMOVE_SCENE_ILLUSTRATION', img.id || img.url)}
                    >
                      Remove
                    </button>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PortraitModal({ onClose, onRepaint }) {
  const { state } = useGame();
  const char = state.character || {};
  const portrait = state.characterPortrait?.url;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content portrait-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{char.name || 'Adventurer'}</h2>
          <div className="modal-header-actions">
            {onRepaint && <button type="button" className="btn-tiny" onClick={onRepaint}>Repaint Portrait</button>}
            <button className="modal-close" onClick={onClose}>&times;</button>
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
            {char.form && <div><strong>Current Form:</strong> {char.form}</div>}
            {char.formDescription && <div><strong>Appearance:</strong> {char.formDescription}</div>}
            {char.description && <p className="portrait-modal-backstory">{char.description}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
