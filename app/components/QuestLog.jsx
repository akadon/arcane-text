import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { scanChatForQuests } from '../../ai/agents/sheet-audit.js';

export default function QuestLog() {
  const { state, dispatch } = useGame();
  const [tab, setTab] = useState('Active');
  const [syncing, setSyncing] = useState(false);
  const quests = state.quests || { active: [], completed: [], failed: [] };
  const progressTracks = state.progressTracks || [];

  const list = tab === 'Active' ? quests.active
    : tab === 'Completed' ? quests.completed
    : quests.failed;

  const handleSyncQuests = async () => {
    if (syncing || state.loading) return;
    setSyncing(true);
    try {
      const res = await scanChatForQuests(state);
      dispatch('SET_FLAG', { key: 'quests_scanned_turn', value: res.latestTurn });
      let changed = 0;
      for (const q of (res.added || [])) {
        dispatch('ADD_QUEST', {
          title: q.title,
          description: q.description,
          objectives: q.objectives,
          status: 'active',
        });
        changed += 1;
      }
      for (const title of (res.completed || [])) {
        dispatch('ADD_QUEST', { title, status: 'completed' });
        changed += 1;
      }
      for (const title of (res.failed || [])) {
        dispatch('ADD_QUEST', { title, status: 'failed' });
        changed += 1;
      }
      const msg = changed > 0
        ? `📜 Quest Sync: ${res.summary || `Updated ${changed} quest(s).`}`
        : (res.summary || '📜 Quests match recent story — no missed changes.');
      if (changed > 0) dispatch('ADD_SYSTEM', { text: msg });
      dispatch('SET_TOAST', msg);
      setTimeout(() => dispatch('SET_TOAST', null), 3400);
    } catch {
      dispatch('SET_TOAST', '📜 Could not scan chat for quests right now.');
      setTimeout(() => dispatch('SET_TOAST', null), 2600);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="quest-panel">
      <div className="sheet-sync-bar">
        <span className="sheet-sync-hint">Only accepted quests appear here.</span>
        <button
          type="button"
          className="sheet-sync-btn"
          disabled={syncing || state.loading}
          onClick={handleSyncQuests}
          title="Scan recent chronicle turns with AI for accepted, updated, or completed quests"
        >
          {syncing ? 'Scanning…' : '✨ Sync Quests'}
        </button>
      </div>

      {/* Progress Tracks (#16) */}
      {progressTracks.length > 0 && (
        <div className="progress-tracks-section">
          <span className="quest-section-label">Progress</span>
          {progressTracks.map(track => (
            <div key={track.id} className="progress-track-item">
              <div className="progress-track-header">
                <span className="progress-track-name">{track.name}</span>
                <span className="progress-track-type">{track.type}</span>
              </div>
              <div className="progress-track-bar-bg">
                <div
                  className="progress-track-bar-fill"
                  style={{ width: `${Math.min(100, (track.progress / track.max) * 100)}%` }}
                />
              </div>
              <span className="progress-track-text">{track.progress}/{track.max}</span>
            </div>
          ))}
        </div>
      )}

      <div className="quest-tabs">
        {['Active', 'Completed', 'Failed'].map(t => (
          <button
            key={t}
            className={`quest-tab ${tab === t ? 'active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t} ({quests[t.toLowerCase()]?.length || 0})
          </button>
        ))}
      </div>
      <div className="quest-list">
        {list.length === 0 && (
          <div className="quest-empty">
            No {tab.toLowerCase()} quests.{tab === 'Active' ? ' Click ✨ Sync Quests if you agreed to one in chat.' : ''}
          </div>
        )}
        {list.map((q, i) => (
          <div key={q.title || i} className="quest-card">
            <div className="quest-card-title">
              {q.importance === 'main' && <span className="quest-main-star">★</span>}
              <span>{q.title}</span>
              {tab === 'Active' && (
                <span className="quest-card-actions">
                  <button
                    type="button"
                    className="btn-tiny"
                    title="Mark quest completed"
                    onClick={() => dispatch('ADD_QUEST', { title: q.title, status: 'completed' })}
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    className="btn-tiny"
                    title="Remove quest from log"
                    onClick={() => dispatch('REMOVE_QUEST', q.title)}
                  >
                    ✕
                  </button>
                </span>
              )}
            </div>
            {q.description && <div className="quest-card-desc">{q.description}</div>}
            {q.objectives && q.objectives.length > 0 && (
              <ul className="quest-objectives">
                {q.objectives.map((o, j) => (
                  <li key={j} className={o.done ? 'obj-done' : 'obj-pending'}>
                    {o.done ? '✓' : '○'} {o.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
