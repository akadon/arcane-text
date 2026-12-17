import { useState, useMemo } from 'react';
import { useGame } from '../context/GameContext';
import { buildSystemPrompt, compressStateForContext, estimateTokenCount } from '../services/ai-prompt';

export default function ContextViewer({ onClose }) {
  const { state, dispatch } = useGame();
  const [editingMemory, setEditingMemory] = useState(null);
  const [memoryText, setMemoryText] = useState('');
  const [activeTab, setActiveTab] = useState('context');

  const contextData = useMemo(() => {
    const compressed = compressStateForContext(state);
    const systemPrompt = buildSystemPrompt(state.story, state.character, state);
    const recentHistory = state.history.slice(-15).map(h => `${h.type === 'action' ? '> ' : ''}${h.text}`).join('\n');
    const estimatedTokens = estimateTokenCount(systemPrompt) + estimateTokenCount(compressed) + estimateTokenCount(recentHistory);
    return { compressed, systemPrompt, recentHistory, estimatedTokens };
  }, [state]);

  const npcMemory = state.npcMemory || {};
  const memoryEntries = Object.entries(npcMemory).sort((a, b) => b[1].lastMet - a[1].lastMet);

  const handleEditMemory = (name, data) => {
    setEditingMemory(name);
    setMemoryText((data.knowledgeAbout || []).join('\n'));
  };

  const handleSaveMemory = () => {
    if (editingMemory) {
      const knowledge = memoryText.split('\n').filter(k => k.trim());
      dispatch('NPC_MEMORY', { name: editingMemory, text: 'Player-edited memory', knowledge: knowledge.join('; ') });
    }
    setEditingMemory(null);
  };

  const handleDeleteMemory = (name) => {
    dispatch('NPC_MEMORY', { name, text: '', knowledge: '' });
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="context-viewer-panel">
        <div className="context-viewer-header">
          <span>AI Workspace</span>
          <div className="context-viewer-actions">
            <span className="context-token-estimate" title="Estimated token count sent to AI">
              ~{contextData.estimatedTokens} tokens
            </span>
            <button className="panel-drawer-close" onClick={onClose}>&times;</button>
          </div>
        </div>

        <div className="context-tabs">
          <button className={`context-tab ${activeTab === 'context' ? 'active' : ''}`} onClick={() => setActiveTab('context')}>AI Context</button>
          <button className={`context-tab ${activeTab === 'memory' ? 'active' : ''}`} onClick={() => setActiveTab('memory')}>NPC Memory ({memoryEntries.length})</button>
          <button className={`context-tab ${activeTab === 'rules' ? 'active' : ''}`} onClick={() => setActiveTab('rules')}>Established Rules</button>
        </div>

        <div className="context-content">
          {activeTab === 'context' && (
            <div className="context-preview">
              <div className="context-telemetry-grid">
                <div className="context-telemetry-pill">
                  <span>Prose Hygiene</span>
                  <strong>{(state.slopStats?.totalHits || 0) === 0 ? '✓ Clean' : `${state.slopStats.totalHits} clichés`} ({state.slopStats?.turnsScanned || 0}t)</strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>Visibility Gate</span>
                  <strong>{(state.curses || []).filter(c => !c.revealed).length} hidden curse(s) stripped</strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>Causal Graph</span>
                  <strong>{(state.causalEvents || []).length} events · {(state.factions || []).length} factions</strong>
                </div>
              </div>
              <details>
                <summary className="context-section-title">System Prompt ({contextData.estimatedTokens} est. tokens)</summary>
                <pre className="context-pre">{contextData.systemPrompt.slice(0, 2000)}{contextData.systemPrompt.length > 2000 ? '\n\n... (truncated)' : ''}</pre>
              </details>
              <details>
                <summary className="context-section-title">Compressed World State</summary>
                <pre className="context-pre">{JSON.stringify(contextData.compressed, null, 2).slice(0, 2000)}</pre>
              </details>
              <details>
                <summary className="context-section-title">Recent History (last 15 entries)</summary>
                <pre className="context-pre">{contextData.recentHistory.slice(0, 2000)}</pre>
              </details>
              <p className="context-help">
                This is what the AI sees when generating responses. NPC memories and established rules are injected into the system prompt automatically. Edit them in the Memory and Rules tabs.
              </p>
            </div>
          )}

          {activeTab === 'memory' && (
            <div className="context-memory-list">
              {memoryEntries.length === 0 && (
                <div className="context-empty">No NPC memories yet. Talk to NPCs to build memories.</div>
              )}
              {memoryEntries.map(([name, data]) => (
                <div key={name} className="context-memory-entry">
                  <div className="context-memory-header">
                    <span className="context-memory-name">{name}</span>
                    <span className="context-memory-relationship" title={`Relationship: ${data.relationship || 0}`}>
                      {data.relationship > 5 ? '\u{1F49A}' : data.relationship > 0 ? '\u{1F49B}' : data.relationship < -5 ? '\u{1F494}' : data.relationship < 0 ? '\u{1F90D}' : '\u{1F90D}'} {data.relationship || 0}
                    </span>
                    <span className="context-memory-last">T{data.lastMet}</span>
                  </div>
                  {editingMemory === name ? (
                    <div className="context-memory-edit">
                      <textarea
                        value={memoryText}
                        onChange={e => setMemoryText(e.target.value)}
                        rows={3}
                        placeholder="Knowledge about this NPC (one per line)..."
                      />
                      <div className="context-memory-edit-actions">
                        <button className="btn-tiny" onClick={handleSaveMemory}>Save</button>
                        <button className="btn-tiny" onClick={() => setEditingMemory(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="context-memory-knowledge">
                      {(data.knowledgeAbout || []).length === 0 && <span className="context-empty-sm">No knowledge stored.</span>}
                      {(data.knowledgeAbout || []).slice(0, 5).map((k, i) => (
                        <span key={i} className="knowledge-chip">{k}</span>
                      ))}
                    </div>
                  )}
                  <div className="context-memory-actions">
                    <button className="btn-tiny" onClick={() => handleEditMemory(name, data)}>Edit</button>
                    <button className="btn-tiny danger" onClick={() => handleDeleteMemory(name)}>Clear</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'rules' && (
            <div className="context-rules-list">
              {Object.keys(state.establishedRules || {}).length === 0 && (
                <div className="context-empty">No established rules yet. The AI may establish rules during play to maintain consistency.</div>
              )}
              {Object.entries(state.establishedRules || {}).map(([key, rule]) => (
                <div key={key} className="context-rule-entry">
                  <span className="context-rule-key">{key}</span>
                  <span className="context-rule-text">{rule.rule}</span>
                  <span className="context-rule-turn">T{rule.establishedTurn}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
