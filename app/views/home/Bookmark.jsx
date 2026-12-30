import { useState } from 'react';

export function Bookmark({ save, latest, onResume, onDelete = null }) {
  const [confirming, setConfirming] = useState(false);
  const modeLabel = save.roleMode === 'gm' ? 'Gamemaster' : save.guided ? 'Guided' : 'Player';

  const card = (
    <button type="button" className={`bookmark ${latest ? 'home-continue-primary' : ''}`} onClick={() => onResume(save)}>
      <span className="bookmark-title">
        <strong>{latest ? 'Continue' : save.slot === 'auto' ? 'Autosave' : `Slot ${save.slot}`} · {save.name}{save.heroClass ? ` · ${save.heroClass}` : ''}</strong>
        <em className="bookmark-pill">{modeLabel}</em>
      </span>
      <small>{save.place || 'Aurelia Crossing'} · Day {save.day} · Turn {save.turn}</small>
      {save.time && <small className="bookmark-time">{new Date(save.time).toLocaleString()}</small>}
    </button>
  );

  if (!onDelete) return card;

  return (
    <div className="bookmark-row">
      {card}
      <div className="bookmark-row-actions">
        {confirming ? (
          <>
            <button type="button" className="btn-tiny danger" onClick={() => { setConfirming(false); onDelete(save); }}>Confirm</button>
            <button type="button" className="btn-tiny" onClick={() => setConfirming(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" className="btn-tiny danger bookmark-del-btn" onClick={() => setConfirming(true)} title="Delete this save">
            Del
          </button>
        )}
      </div>
    </div>
  );
}
