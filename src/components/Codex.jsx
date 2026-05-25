import { useState } from 'react';
import { useGame } from '../context/GameContext';

const TABS = [
  { id: 'npcs', label: 'NPCs' },
  { id: 'locations', label: 'Locations' },
  { id: 'factions', label: 'Factions' },
  { id: 'terms', label: 'Terms' },
];

export default function Codex() {
  const { state } = useGame();
  const [tab, setTab] = useState('npcs');
  const codex = state.codex || {};
  const entries = codex[tab] || [];

  return (
    <div className="codex-panel">
      <div className="codex-tabs">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`codex-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label} ({codex[t.id]?.length || 0})
          </button>
        ))}
      </div>
      <div className="codex-list">
        {entries.length === 0 && (
          <div className="codex-empty">No {TABS.find(t => t.id === tab)?.label.toLowerCase()} discovered yet.</div>
        )}
        {entries.map((e, i) => (
          <div key={i} className="codex-entry">
            <div className="codex-entry-name">{e.name}</div>
            <div className="codex-entry-desc">{e.description}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
