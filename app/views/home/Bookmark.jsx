export function Bookmark({ save, latest, onResume }) {
  const modeLabel = save.roleMode === 'gm' ? 'Gamemaster' : save.guided ? 'Guided' : 'Player';
  return (
    <button type="button" className={`bookmark ${latest ? 'home-continue-primary' : ''}`} onClick={() => onResume(save)}>
      <span>{latest ? 'Continue' : save.slot === 'auto' ? 'Autosave' : `Slot ${save.slot}`} · {save.name} {save.heroClass && `· ${save.heroClass}`}</span>
      <small>{save.place || 'Aurelia Crossing'} · Day {save.day} · Turn {save.turn}</small>
      <small>{modeLabel}{save.time ? ` · ${new Date(save.time).toLocaleString()}` : ''}</small>
    </button>
  );
}
