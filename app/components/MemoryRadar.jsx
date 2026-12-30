import { useMemo, useState } from 'react';
import { queryAssociativeMemories } from '../../engine/memory/ppr-ranker.js';

export default function MemoryRadar({ state, queryText = '', onToggleMute }) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => {
    const query = queryText || state?.currentLocation || '';
    return queryAssociativeMemories(state || {}, query, 4);
  }, [state, queryText]);

  if (!items.length) return null;

  return (
    <div className="memory-radar-bar" aria-label="Active memory radar">
      <button
        type="button"
        className="memory-radar-toggle"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
      >
        Active Memory ({items.length}) {open ? '▾' : '▸'}
      </button>
      {open && (
        <div className="memory-radar-chips">
          {items.map(item => (
            <button
              key={item.id}
              type="button"
              className="memory-radar-chip"
              onClick={() => onToggleMute?.(item.id)}
              title={`Queued ${item.kind} memory (PPR ${item.score}). Click to mute for next turn.`}
            >
              {item.label.slice(0, 28)} ×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
