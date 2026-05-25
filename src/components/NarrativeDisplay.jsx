import { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';

const LOADING_MESSAGES = {
  exploration: ['The mists of fate swirl...', 'The world takes shape...', 'Shadows reveal their secrets...'],
  combat: ['Blades are drawn...', 'The clash of steel echoes...', 'Fate hangs in the balance...'],
  dialogue: ['Words are weighed...', 'Intrigue unfolds...', 'A voice answers from the dark...'],
  downtime: ['The fire crackles softly...', 'Moments pass in stillness...', 'The world breathes...'],
  default: ['The dungeon master ponders...', 'The story weaves onward...', 'Destiny awaits...'],
};

export default function NarrativeDisplay() {
  const { state } = useGame();
  const bottomRef = useRef(null);
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.history]);

  useEffect(() => {
    if (!state.loading) return;
    const msgs = LOADING_MESSAGES[state.sceneType] || LOADING_MESSAGES.default;
    setMsgIdx(0);
    const timer = setInterval(() => {
      setMsgIdx(i => (i + 1) % msgs.length);
    }, 1800);
    return () => clearInterval(timer);
  }, [state.loading, state.sceneType]);

  const loadingMsg = state.loading
    ? (LOADING_MESSAGES[state.sceneType] || LOADING_MESSAGES.default)[msgIdx]
    : '';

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
          <span className="loading-dots">{loadingMsg}</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
