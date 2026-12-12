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
        {screen === 'game' && (
          <div className="topbar-quick">
            {[
              { icon: '👤', label: 'Character (C)', tab: 'character' },
              { icon: '🎒', label: 'Inventory (I)', tab: 'inventory' },
              { icon: '📖', label: 'Spellbook (B)', tab: 'spells' },
              { icon: '📜', label: 'Quests (Q)', tab: 'quests' },
              { icon: '📚', label: 'Codex (L)', tab: 'codex' },
            ].map(btn => (
              <button
                key={btn.tab}
                className="topbar-btn"
                onClick={() => window.dispatchEvent(new CustomEvent('arcane-panel', { detail: { tab: btn.tab } }))}
                title={btn.label}
                aria-label={btn.label}
              >
                {btn.icon}
              </button>
            ))}
            <button className="topbar-btn" onClick={() => dispatch('SET_MODAL', state.activeModal === 'map' ? null : 'map')} title="World map (M)" aria-label="World map">🗺</button>
            <button className="topbar-btn" onClick={() => dispatch('SET_MODAL', state.activeModal === 'journal' ? null : 'journal')} title="Session journal (J)" aria-label="Session journal">📓</button>
            <button className="topbar-btn" onClick={() => dispatch('SET_MODAL', state.activeModal === 'rest' ? null : 'rest')} title="Rest & recovery" aria-label="Rest and recovery">🏕</button>
            <button className="topbar-btn" onClick={() => dispatch('SET_MODAL', state.activeModal === 'dice' ? null : 'dice')} title="Dice tray (D)" aria-label="Open dice tray">🎲</button>
            <button className="topbar-btn" onClick={() => dispatch('SET_MODAL', state.activeModal === 'save' ? null : 'save')} title="Save / Load (Ctrl+S)" aria-label="Save or load">💾</button>
            <button className="topbar-btn" onClick={() => window.dispatchEvent(new CustomEvent('arcane-toggle', { detail: { what: 'hints' } }))} title="Hints (Ctrl+H)" aria-label="Hints">💡</button>
            <button className="topbar-btn" onClick={() => window.dispatchEvent(new CustomEvent('arcane-toggle', { detail: { what: 'oracle' } }))} title="Oracle (Ctrl+O)" aria-label="Oracle">🔮</button>
            <button className="topbar-btn" onClick={() => window.dispatchEvent(new CustomEvent('arcane-toggle', { detail: { what: 'context' } }))} title="AI context viewer (W)" aria-label="AI context viewer">🧠</button>
          </div>
        )}
        <button
          className="topbar-btn"
          onClick={() => dispatch('SET_THEME', theme === 'dark' ? 'light' : 'dark')}
          title="Toggle theme"
        >
          {theme === 'dark' ? '☀' : '🌙'}
        </button>

        {screen === 'game' && (
          <button
            className="topbar-btn"
            onClick={() => dispatch('SET_MODAL', state.activeModal === 'help' ? null : 'help')}
            title="Help"
          >
            ?
          </button>
        )}
      </div>
    </header>
  );
}
