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
          >
            ☰
          </button>
        )}
        <h1 className="topbar-title">Arcane Text</h1>
        {screen === 'game' && state.story && (
          <span className="topbar-story">{state.story.title}</span>
        )}
      </div>

      <div className="topbar-right">
        <button
          className="topbar-btn"
          onClick={() => dispatch('SET_THEME', theme === 'dark' ? 'light' : 'dark')}
          title="Toggle theme"
        >
          {theme === 'dark' ? '☀' : '🌙'}
        </button>

        <button
          className="topbar-btn"
          onClick={() => dispatch('SET_MODAL', state.activeModal === 'help' ? null : 'help')}
          title="Help"
        >
          ?
        </button>
      </div>
    </header>
  );
}
