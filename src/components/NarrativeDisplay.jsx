import { useEffect, useRef } from 'react';
import { useGame } from '../context/GameContext';

export default function NarrativeDisplay() {
  const { state } = useGame();
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.history]);

  return (
    <div className="narrative-display">
      {state.history.length === 0 && (
        <div className="narrative-empty">
          <p>Your adventure begins now.</p>
          <p className="narrative-prompt">Type a command to begin — explore, fight, talk, or use your wits.</p>
        </div>
      )}
      {state.history.map((entry, i) => (
        <div key={i} className={`narrative-entry ${entry.type}`}>
          {entry.type === 'action' && <span className="entry-prefix">&gt; </span>}
          {entry.type === 'system' && <span className="entry-prefix">⚙ </span>}
          <div className="entry-text">{entry.text}</div>
        </div>
      ))}
      {state.loading && (
        <div className="narrative-loading">
          <span className="loading-dots">The dungeon master ponders</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
