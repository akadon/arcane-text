import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { getRelationshipLabel } from '../../engine/world/relationships';
import { runCodexHistorianAgent } from '../../ai/agents/index';

const TABS = [
  { id: 'npcs', label: 'NPCs' },
  { id: 'locations', label: 'Locations' },
  { id: 'factions', label: 'Factions' },
  { id: 'terms', label: 'Terms' },
];

export default function Codex() {
  const { state } = useGame();
  const [tab, setTab] = useState('npcs');
  const [dossiers, setDossiers] = useState({});
  const [loadingKey, setLoadingKey] = useState('');
  const codex = state.codex || {};
  const entries = codex[tab] || [];
  const npcMemory = state.npcMemory || {};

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
        {entries.map((e, i) => {
          // For NPCs, show relationship data
          const mem = tab === 'npcs' ? npcMemory[e.name] : null;
          const relLabel = mem ? getRelationshipLabel(mem.relationship) : null;

          return (
            <div key={i} className="codex-entry">
              <div className="codex-entry-name">
                {e.name}
                {relLabel && (
                  <span
                    className="npc-relationship-badge"
                    style={{ color: relLabel.color }}
                    title={`Relationship: ${relLabel.label} (score: ${mem.relationship})`}
                  >
                    {relLabel.label}
                  </span>
                )}
              </div>
              <div className="codex-entry-desc">{e.description}</div>
              {mem?.offscreenNote && (
                <div className="codex-entry-desc" style={{ opacity: 0.78, fontStyle: 'italic' }}>
                  Recent activity: {mem.offscreenNote}
                </div>
              )}
              {mem && mem.knowledgeAbout?.length > 0 && (
                <div className="codex-npc-knowledge">
                  {mem.knowledgeAbout.slice(-3).map((k, ki) => (
                    <span key={ki} className="knowledge-tag">{k}</span>
                  ))}
                </div>
              )}
              {!state.guidedMode && (
                <div style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn-tiny"
                    disabled={loadingKey === `${tab}:${e.name}`}
                    onClick={async () => {
                      const key = `${tab}:${e.name}`;
                      setLoadingKey(key);
                      const res = await runCodexHistorianAgent(state, { category: tab, entry: e });
                      if (res?.data?.dossier) {
                        setDossiers(prev => ({ ...prev, [key]: res.data }));
                      }
                      setLoadingKey('');
                    }}
                  >
                    {loadingKey === `${tab}:${e.name}` ? 'Researching…' : 'Dossier'}
                  </button>
                  {dossiers[`${tab}:${e.name}`]?.dossier && (
                    <div className="codex-entry-desc" style={{ marginTop: 4, opacity: 0.9 }}>
                      {dossiers[`${tab}:${e.name}`].dossier}
                      {dossiers[`${tab}:${e.name}`].openQuestion ? ` (${dossiers[`${tab}:${e.name}`].openQuestion})` : ''}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
