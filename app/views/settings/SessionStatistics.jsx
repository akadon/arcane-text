import { SHORTCUTS } from './options.js';

function SessionStatistics({ state }) {
  return (
    <>
    <details className="preference-fold ">
      <summary>Shortcuts & statistics</summary>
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
    </details>
    </>
  );
}

export { SessionStatistics };
