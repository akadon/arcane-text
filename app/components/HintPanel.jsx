import { requestRuleTip } from '../../ai/routing/ai-config';
import { useState, useMemo } from 'react';
import { generateHints } from '../../engine/world/systems';
import { generateHint } from '../../ai/index';
import { runHintStrategistAgent } from '../../ai/agents/index';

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

  const requestAiHint = async (topic) => {
    setLoadingAi(true);
    try {
      if (topic) {
        const hint = await requestRuleTip(topic);
        setAiHint(hint || 'No hint available right now.');
      } else {
        const strat = await runHintStrategistAgent(state);
        if (strat?.ok && strat.data && (strat.data.gentle || strat.data.clearer || strat.data.bold)) {
          setAiHint([
            strat.data.gentle && `Gentle: ${strat.data.gentle}`,
            strat.data.clearer && `Clearer: ${strat.data.clearer}`,
            strat.data.bold && `Bold: ${strat.data.bold}`,
            strat.data.peacefulAlternative && `Peaceful: ${strat.data.peacefulAlternative}`,
          ].filter(Boolean).join('\n'));
        } else {
          const hint = await generateHint(state);
          setAiHint(hint || 'No hint available right now.');
        }
      }
    } catch (error) { setAiHint(error.name === 'TimeoutError' ? 'The request timed out.' : error.message); }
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

          {!state.guidedMode && <>
          <div className="hint-divider" />

          <button
            className="btn-ghost hint-ai-btn"
            onClick={() => requestAiHint()}
            disabled={loadingAi}
          >
            {loadingAi ? 'Thinking…' : 'Ask for a story hint'}
          </button>
          <button type="button" className="btn-ghost hint-ai-btn" disabled={loadingAi}
            onClick={() => requestAiHint(['combat', 'dialogue'].includes(state.sceneType) ? state.sceneType : 'exploration')}>
            General rules tip
          </button>
          <button type="button" className="btn-ghost hint-ai-btn" disabled={loadingAi}
            onClick={() => requestAiHint('inventory')}>Potion tip</button>
          </>}
          {aiHint && !state.guidedMode && (
            <div className="hint-ai" role="status">
              <p>{aiHint}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
