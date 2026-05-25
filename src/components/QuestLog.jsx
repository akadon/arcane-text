import { useState } from 'react';
import { useGame } from '../context/GameContext';

export default function QuestLog() {
  const { state } = useGame();
  const [tab, setTab] = useState('Active');
  const quests = state.quests || { active: [], completed: [], failed: [] };

  const list = tab === 'Active' ? quests.active
    : tab === 'Completed' ? quests.completed
    : quests.failed;

  return (
    <div className="quest-panel">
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
          <div className="quest-empty">No {tab.toLowerCase()} quests.</div>
        )}
        {list.map((q, i) => (
          <div key={i} className="quest-card">
            <div className="quest-card-title">
              {q.importance === 'main' && <span className="quest-main-star">★</span>}
              {q.title}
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
