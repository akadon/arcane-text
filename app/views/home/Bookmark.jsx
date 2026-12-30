export function Bookmark({ save, latest, onResume }) {
  const modeLabel = save.roleMode === 'gm' ? 'Gamemaster' : save.guided ? 'Guided' : 'Player';
  return (
    <button type="button" className={`bookmark ${latest ? 'home-continue-primary' : ''}`} onClick={() => onResume(save)}>
      <span className="bookmark-title">
        <strong>{latest ? 'Continue' : save.slot === 'auto' ? 'Autosave' : `Slot ${save.slot}`} · {save.name}{save.heroClass ? ` · ${save.heroClass}` : ''}</strong>
        <em className="bookmark-pill">{modeLabel}</em>
      </span>
      <small>{save.place || 'Aurelia Crossing'} · Day {save.day} · Turn {save.turn}</small>
      {save.time && <small className="bookmark-time">{new Date(save.time).toLocaleString()}</small>}
    </button>
  );
}
