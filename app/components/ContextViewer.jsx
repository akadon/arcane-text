import { useState, useMemo } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { buildSystemPrompt, compressStateForContext, estimateTokenCount } from '../../ai/narrator/ai-prompt';
import {
  AGENT_IDS, AGENT_SPECS, getAgentTraces, getAgentMetrics, clearAgentTraces,
  getWorldPulse, getLastQualityCue, getAtmosphereAnchor, getLastFactCheck,
  getHostilityWatch, getVisualContinuity,
} from '../../ai/agents/index';
import { getModelScorecards, clearModelScorecards } from '../../ai/harness/index';

export default function ContextViewer({ onClose }) {
  const { state, dispatch } = useGame();
  const [editingMemory, setEditingMemory] = useState(null);
  const [memoryText, setMemoryText] = useState('');
  const [activeTab, setActiveTab] = useState('context');
  const [traceFilter, setTraceFilter] = useState('all');
  const [traceVersion, setTraceVersion] = useState(0);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const traces = useMemo(() => {
    void activeTab;
    void state.turn;
    void traceVersion;
    return getAgentTraces().slice().reverse();
  }, [activeTab, state.turn, traceVersion]);
  const filteredTraces = useMemo(() => traces.filter(t => {
    if (traceFilter === 'all') return true;
    if (traceFilter === 'fallbacks') return t.status !== 'ok';
    return t.phase === traceFilter;
  }), [traces, traceFilter]);
  const groupedTurns = useMemo(() => {
    const map = new Map();
    for (const t of filteredTraces) {
      const key = t.turn || 0;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }
    return [...map.entries()];
  }, [filteredTraces]);
  const agentMetrics = useMemo(() => {
    void activeTab;
    void state.turn;
    void traceVersion;
    return getAgentMetrics();
  }, [activeTab, state.turn, traceVersion]);
  const modelScorecards = useMemo(() => {
    void activeTab;
    void state.turn;
    void traceVersion;
    return Object.values(getModelScorecards());
  }, [activeTab, state.turn, traceVersion]);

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
          <button className={`context-tab ${activeTab === 'agents' ? 'active' : ''}`} onClick={() => setActiveTab('agents')}>Agent Council ({traces.length})</button>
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

          {activeTab === 'agents' && (
            <div className="context-preview">
              <div className="context-telemetry-grid" style={{ marginBottom: 6 }}>
                <div className="context-telemetry-pill">
                  <span>Fact Check</span>
                  <strong>
                    {!getLastFactCheck() ? 'Pending'
                      : getLastFactCheck().severity === 'none' ? '✓ Verified'
                        : `⚠ ${getLastFactCheck().severity}`}
                  </strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>Prose Critic</span>
                  <strong>{getLastQualityCue() ? `Score ${getLastQualityCue().score}/10` : 'Clean'}</strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>World Pulse</span>
                  <strong>{getWorldPulse()?.rumor ? 'Rumor active' : 'Quiet'}</strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>Atmosphere</span>
                  <strong>{getAtmosphereAnchor()?.ambientTrack || 'Auto'}</strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>Hostility Guard</span>
                  <strong>{getHostilityWatch()?.severity ? `⚠ ${getHostilityWatch().severity}` : '✓ Calm'}</strong>
                </div>
                <div className="context-telemetry-pill">
                  <span>Visual Lock</span>
                  <strong>{getVisualContinuity()?.outfitTags ? 'Locked' : 'Baseline'}</strong>
                </div>
              </div>
              {modelScorecards.length > 0 && (
                <div className="context-telemetry-grid" style={{ marginBottom: 6 }}>
                  {modelScorecards.map(card => (
                    <div key={card.model} className="context-telemetry-pill">
                      <span>{card.model.split('/').pop()}</span>
                      <strong>
                        {Math.round(card.okRate * 100)}% ok · {card.p50Ms}ms{card.healed ? ` · ${card.healed} healed` : ''}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="context-telemetry-grid">
                {AGENT_IDS.map(id => {
                  const m = agentMetrics[id] || { calls: 0, ok: 0, fallbacks: 0, avgMs: 0, tokens: 0 };
                  return (
                    <div key={id} className="context-telemetry-pill">
                      <span>{AGENT_SPECS[id].shortLabel}</span>
                      <strong>{m.calls === 0 ? 'Idle' : `${m.ok}/${m.calls} ok · ${m.avgMs}ms`}</strong>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {[['all', 'All'], ['pre', 'Pre'], ['post', 'Post'], ['interactive', 'Interactive'], ['fallbacks', 'Fallbacks']].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`btn-tiny ${traceFilter === id ? 'active' : ''}`}
                      onClick={() => setTraceFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => {
                    const dump = {
                      metrics: agentMetrics,
                      modelScorecards,
                      factCheck: getLastFactCheck(),
                      qualityCue: getLastQualityCue(),
                      worldPulse: getWorldPulse(),
                      atmosphere: getAtmosphereAnchor(),
                      traces,
                    };
                    navigator.clipboard?.writeText(JSON.stringify(dump, null, 2)).catch(() => {});
                    setCopiedDiag(true);
                    setTimeout(() => setCopiedDiag(false), 1800);
                  }}
                >
                  {copiedDiag ? 'Copied!' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => { clearAgentTraces(); clearModelScorecards(); setTraceVersion(v => v + 1); }}
                >
                  Clear traces
                </button>
              </div>
              {groupedTurns.length === 0 ? (
                <div className="context-empty">No matching specialist traces yet.</div>
              ) : (
                groupedTurns.map(([turnNum, items]) => (
                  <div key={turnNum} style={{ marginBottom: 8 }}>
                    <small style={{ display: 'block', opacity: 0.72, marginBottom: 3 }}>
                      Turn {turnNum} · {items.length} micro-chat{items.length === 1 ? '' : 's'}
                    </small>
                    {items.map(t => (
                      <details key={t.id} style={{ marginBottom: 4 }}>
                        <summary className="context-section-title">
                          {AGENT_SPECS[t.agentId]?.shortLabel || t.agentId}{t.entity ? ` (${t.entity})` : ''} · {t.status} · {t.durationMs}ms{t.provider ? ` (${t.provider})` : ''}
                        </summary>
                        <pre className="context-pre">
                          {t.brief || t.error || '(no summary)'}
                          {t.model ? `\nmodel: ${t.model} · tokens: ${t.tokens || 0}` : ''}
                        </pre>
                      </details>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
