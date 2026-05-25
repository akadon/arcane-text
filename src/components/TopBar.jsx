import { useGame } from '../context/GameContext';

export default function TopBar() {
  const { state, dispatch } = useGame();
  const { theme, fontSize, screen } = state;

  return (
    <header className="topbar">
      <div className="topbar-left">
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

        <select
          className="topbar-select"
          value={fontSize}
          onChange={e => dispatch('SET_FONT_SIZE', e.target.value)}
        >
          <option value="small">Small</option>
          <option value="medium">Medium</option>
          <option value="large">Large</option>
        </select>

        {screen === 'game' && (
          <>
            <button
              className="topbar-btn"
              onClick={() => dispatch('SET_MODAL', state.activeModal === 'save' ? null : 'save')}
              title="Save/Load"
            >
              💾
            </button>
            <button
              className="topbar-btn"
              onClick={() => {
                if (window.confirm('Start a new game? Unsaved progress will be lost.')) {
                  window.location.reload();
                }
              }}
              title="New Game"
            >
              ✦
            </button>
          </>
        )}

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
