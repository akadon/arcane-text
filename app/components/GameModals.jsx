export { GalleryModal } from '../views/game/GalleryModal.jsx';
export { PortraitModal } from '../views/game/PortraitModal.jsx';
import { useState, useEffect } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { Store } from '../../media/saves/storage';
import { ACHIEVEMENTS } from '../../engine/world/systems';
import { SRD_52_ATTRIBUTION } from '../../engine/rules/srd52';
import ContextMap from './ContextMap.jsx';

export function SaveLoadModal({ onSave, onLoad, onClose }) {
  const { state } = useGame();
  const [revision, setRevision] = useState(0);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState(null);
  const [idbSaves, setIdbSaves] = useState([]);

  useEffect(() => {
    let active = true;
    Store.adventures()
      .then(list => {
        if (!active) return;
        setIdbSaves(list.filter(s => s.owner === state.username && s.slot !== 'auto'));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [state.username, revision]);

  const localSaves = Object.entries(Store.get(state.username)).filter(([k]) => k.startsWith('slot_'));
  const slotMap = new Map();
  for (const s of idbSaves) {
    slotMap.set(`slot_${s.slot}`, {
      character: { name: s.name, class: s.heroClass },
      currentLocation: s.place,
      turn: s.turn,
      level: s.level || 1,
      savedAt: s.time ? new Date(s.time).toISOString() : '',
    });
  }
  for (const [k, v] of localSaves) slotMap.set(k, v);
  const saves = Array.from(slotMap.entries());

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
            const sorted = [...allSlots].sort((a, b) => a - b);
            const filledSlots = sorted.filter(slot => saves.some(([k]) => k === `slot_${slot}`));
            const emptySlots = sorted.filter(slot => !saves.some(([k]) => k === `slot_${slot}`));
            const nextEmpty = emptySlots[0] ?? (sorted[sorted.length - 1] + 1);

            const renderSlot = (slot) => {
              const key = `slot_${slot}`;
              const data = saves.find(([k]) => k === key);
              return (
                <div key={slot} className="save-slot">
                  <div className="save-slot-num">Slot {slot}</div>
                  {data ? (
                    <div className="save-slot-info">
                      <span>{data[1].character?.name}</span>
                      <span>{data[1].currentLocation || 'Aurelia'} · Turn {data[1].turn}, Lv {data[1].level}</span>
                      <span className="save-date">{data[1].savedAt ? new Date(data[1].savedAt).toLocaleDateString() : ''}</span>
                    </div>
                  ) : (
                    <div className="save-slot-empty">Empty</div>
                  )}
                  <div className="save-slot-actions">
                    <button
                      className="btn-tiny"
                      onClick={async () => {
                        if (data && !window.confirm(`Overwrite Slot ${slot} (${data[1].character?.name || 'Saved Game'} · Turn ${data[1].turn ?? 0})?`)) return;
                        await onSave(slot);
                        setConfirmDeleteSlot(null);
                        setRevision(r => r + 1);
                      }}
                    >
                      {data ? 'Overwrite' : 'Save'}
                    </button>
                    {data && <button className="btn-tiny" onClick={() => { if (window.confirm('Load this save? Current progress will be lost.')) onLoad(slot); }}>Load</button>}
                    {data && (confirmDeleteSlot === slot ? (
                      <>
                        <button className="btn-tiny danger" onClick={() => { Store.delete(state.username, slot); setConfirmDeleteSlot(null); setRevision(r => r + 1); }}>Confirm</button>
                        <button className="btn-tiny" onClick={() => setConfirmDeleteSlot(null)}>Cancel</button>
                      </>
                    ) : (
                      <button className="btn-tiny danger" onClick={() => setConfirmDeleteSlot(slot)}>Del</button>
                    ))}
                  </div>
                </div>
              );
            };

            return (
              <>
                <div className="save-quick-bar">
                  <button
                    type="button"
                    className="arcane-btn-primary"
                    onClick={async () => { await onSave(nextEmpty); setConfirmDeleteSlot(null); setRevision(r => r + 1); }}
                  >
                    + Quick Save (Slot {nextEmpty})
                  </button>
                  <small>{filledSlots.length} saved slot{filledSlots.length === 1 ? '' : 's'}</small>
                </div>
                {filledSlots.length === 0 && (
                  <p className="arcane-empty">No manual saves yet — click Quick Save above or pick an empty slot below.</p>
                )}
                {filledSlots.map(renderSlot)}
                {emptySlots.length > 0 && (
                  <details className="save-submenu">
                    <summary>Empty Slots ({emptySlots.length})</summary>
                    <div className="save-submenu-body">
                      {emptySlots.map(renderSlot)}
                    </div>
                  </details>
                )}
              </>
            );
          })()}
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

          <h3>Rules License</h3>
          <p className="help-license">{SRD_52_ATTRIBUTION}</p>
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

