import { useState, useMemo } from 'react';
import { generateHints } from '../services/systems';
import { generateHint } from '../services/ai';

export default function HintPanel({ state, onClose }) {
  const [aiHint, setAiHint] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const hints = useMemo(() => generateHints({
    sceneType: state.sceneType,
    currentLocation: state.currentLocation,
    quests: state.quests,
    inventory: state.inventory,
    flags: state.flags,
    companions: state.companions,
  }), [state.sceneType, state.currentLocation, state.quests, state.inventory, state.flags, state.companions]);

  const requestAiHint = async () => {
    setLoadingAi(true);
    try {
      const hint = await generateHint(state);
      if (hint) setAiHint(hint);
    } catch { setAiHint('The mists are silent. Try again later.'); }
    setLoadingAi(false);
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="hint-panel">
        <div className="hint-header">
          <span className="hint-title">Hints</span>
          <button className="hint-close" onClick={onClose}>&times;</button>
        </div>
        <div className="hint-body">
          <p className="hint-intro">Stuck? Here are some suggestions.</p>

          {hints.map((h, i) => (
            <div key={i} className={`hint-tier hint-tier-${h.tier}`}>
              <span className="hint-tier-label">
                {h.tier === 1 ? 'Gentle nudge' : h.tier === 2 ? 'Clearer clue' : 'Near solution'}
              </span>
              <p className="hint-tier-text">{h.text}</p>
            </div>
          ))}

          <div className="hint-divider" />

          <button
            className="btn-ghost hint-ai-btn"
            onClick={requestAiHint}
            disabled={loadingAi}
          >
            {loadingAi ? 'Thinking...' : aiHint ? 'Ask again' : 'Ask the DM for a hint'}
          </button>
          {aiHint && (
            <div className="hint-ai">
              <p>{aiHint}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
