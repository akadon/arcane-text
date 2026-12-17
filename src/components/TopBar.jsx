import { useGame } from '../context/GameContext';

export default function TopBar({ onOpenSettings }) {
  const { state, dispatch } = useGame();
  const { theme, screen } = state;

  return (
    <header className="topbar">
      <div className="topbar-left">
        {screen === 'game' && (
          <button
            className="topbar-hamburger"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
          >
            ☰
          </button>
        )}
        <h1 className="topbar-title">Arcane Text</h1>
        <span className="topbar-adult" title="18+ adult fantasy; consensual explicit content is allowed">18+</span>
      </div>

      <div className="topbar-right">
        <button
          className="topbar-btn"
          onClick={() => dispatch('SET_THEME', theme === 'dark' ? 'light' : 'dark')}
          title="Toggle theme"
          aria-label="Toggle light or dark theme"
        >
          {theme === 'dark' ? '☀' : '🌙'}
        </button>

        {screen === 'game' && (
          <button
            className="topbar-btn"
            onClick={() => dispatch('SET_MODAL', state.activeModal === 'help' ? null : 'help')}
            title="Help"
            aria-label="Help"
          >
            ?
          </button>
        )}
      </div>
    </header>
  );
}
