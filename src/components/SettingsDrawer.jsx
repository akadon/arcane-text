import { useGame } from '../context/GameContext';
import { Store } from '../services/storage';

const AMBIENT_SOUNDS = [
  { id: 'none', label: 'Off', icon: '🔇' },
  { id: 'rain', label: 'Rain', icon: '🌧' },
  { id: 'campfire', label: 'Campfire', icon: '🔥' },
  { id: 'dungeon', label: 'Dungeon', icon: '🕳' },
  { id: 'forest', label: 'Forest', icon: '🌲' },
  { id: 'tavern', label: 'Tavern', icon: '🍺' },
];

const SHORTCUTS = [
  { keys: 'C', desc: 'Character sheet' },
  { keys: 'I', desc: 'Inventory' },
  { keys: 'Q', desc: 'Quest log' },
  { keys: 'L', desc: 'Codex / Lore' },
  { keys: 'M', desc: 'World map' },
  { keys: 'J', desc: 'Journal' },
  { keys: 'Ctrl+S', desc: 'Save / Load' },
  { keys: 'Ctrl+Z', desc: 'Undo last turn' },
  { keys: 'Ctrl+A', desc: 'Achievements' },
  { keys: 'Ctrl+H', desc: 'Hints' },
  { keys: 'Ctrl+O', desc: 'Oracle' },
  { keys: 'Esc', desc: 'Close panels' },
];

export default function SettingsDrawer({ onClose, onSave, onExport }) {
  const { state, dispatch } = useGame();
  const { theme, fontSize, narrativeVerbosity, ambientSound } = state;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="settings-drawer">
        <div className="settings-header">
          <span className="settings-title">Settings</span>
          <button className="settings-close" onClick={onClose} aria-label="Close settings">&times;</button>
        </div>

        <div className="settings-body">
          {/* Theme */}
          <div className="settings-section">
            <span className="settings-label">Theme</span>
            <div className="settings-row">
              <button
                className={`settings-opt ${theme === 'dark' ? 'active' : ''}`}
                onClick={() => dispatch('SET_THEME', 'dark')}
              >
                🌙 Dark
              </button>
              <button
                className={`settings-opt ${theme === 'light' ? 'active' : ''}`}
                onClick={() => dispatch('SET_THEME', 'light')}
              >
                ☀ Light
              </button>
            </div>
          </div>

          {/* Font size */}
          <div className="settings-section">
            <span className="settings-label">Font Size</span>
            <div className="settings-row">
              {['small', 'medium', 'large'].map(s => (
                <button
                  key={s}
                  className={`settings-opt ${fontSize === s ? 'active' : ''}`}
                  onClick={() => dispatch('SET_FONT_SIZE', s)}
                >
                  {s === 'small' ? 'A-' : s === 'large' ? 'A+' : 'Aa'}
                </button>
              ))}
            </div>
          </div>

          {/* Narrative verbosity */}
          <div className="settings-section">
            <span className="settings-label">Story Detail</span>
            <div className="settings-row">
              {[
                { key: 'classic', label: 'Brief' },
                { key: 'enhanced', label: 'Standard' },
                { key: 'literary', label: 'Rich' },
              ].map(({ key, label }) => (
                <button
                  key={key}
                  className={`settings-opt ${narrativeVerbosity === key ? 'active' : ''}`}
                  onClick={() => dispatch('SET_NARRATIVE_VERBOSITY', key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div className="settings-section">
            <span className="settings-label">Difficulty</span>
            <div className="settings-row">
              {['Easy', 'Medium', 'Hard'].map(d => (
                <button
                  key={d}
                  className={`settings-opt ${state.difficulty === d ? 'active' : ''}`}
                  onClick={() => dispatch('SET_DIFFICULTY', d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Ambient sound */}
          <div className="settings-section">
            <span className="settings-label">Ambient Sound</span>
            <div className="ambient-row">
              {AMBIENT_SOUNDS.map(s => (
                <button
                  key={s.id}
                  className={`ambient-opt ${ambientSound === s.id ? 'active' : ''}`}
                  onClick={() => dispatch('SET_AMBIENT_SOUND', s.id)}
                  title={s.label}
                >
                  {s.icon}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-divider" />

          {/* Actions */}
          <div className="settings-section">
            <span className="settings-label">Game</span>
            <div className="settings-row">
              <button className="settings-opt" onClick={() => { onSave(); onClose(); }}>
                💾 Save
              </button>
              <button className="settings-opt" onClick={() => { onExport(); onClose(); }}>
                📄 Export
              </button>
            </div>
            <div className="settings-row" style={{ marginTop: 4 }}>
              <button className="settings-opt" onClick={() => { dispatch('SET_MODAL', 'achievements'); onClose(); }}>
                🏆 Achievements
              </button>
            </div>
            <button
              className="settings-opt danger"
              style={{ marginTop: 4 }}
              onClick={() => {
                if (window.confirm('Start a new game? Unsaved progress will be lost.')) {
                  window.location.reload();
                }
              }}
            >
              ✦ New Game
            </button>
          </div>

          <div className="settings-divider" />

          {/* Shortcuts */}
          <div className="settings-section">
            <span className="settings-label">Shortcuts</span>
            {SHORTCUTS.map(s => (
              <div key={s.keys} className="settings-shortcut">
                <kbd>{s.keys}</kbd>
                <span>{s.desc}</span>
              </div>
            ))}
          </div>

          <div className="settings-divider" />

          {/* Game Stats */}
          <div className="settings-section">
            <span className="settings-label">Session Stats</span>
            <div className="settings-shortcut">
              <span>Turns</span>
              <span>{state.turn}</span>
            </div>
            <div className="settings-shortcut">
              <span>Quests completed</span>
              <span>{state.quests?.completed?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>Locations discovered</span>
              <span>{state.codex?.locations?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>NPCs met</span>
              <span>{state.codex?.npcs?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>Achievements</span>
              <span>{state.achievements?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>Gold</span>
              <span>{state.resources?.gold || 0}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
