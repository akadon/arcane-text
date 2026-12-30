import { useState } from 'react';
import { SOCIAL_MOVES, getPracticeAffordances } from '../../../engine/rules/social-duel';
import { playSocialMove } from '../../presenters/game/socialDuel';
import { runDuelOpponentAgent } from '../../../ai/agents/index';

function SocialDuel({ state, dispatch, duelDramaBoost, setDuelDramaBoost, handleCommand }) {
  const [rivalState, setRivalState] = useState(null);
  const duelKey = `${state.socialDuel?.opponent || ''}:${Boolean(state.socialDuel?.active)}`;
  const rivalReply = rivalState?.key === duelKey ? rivalState.data : null;
  return (
    <>
      {state.socialDuel?.active && (
        <div className="social-duel-banner" role="region" aria-label="Social duel">
          <div className="social-duel-head">
            <strong>🎭 Social Duel vs {state.socialDuel.opponent} · Exchange {state.socialDuel.exchange}/{state.socialDuel.maxExchanges}</strong>
            <span>You {state.socialDuel.playerResolve}/{state.socialDuel.playerMaxResolve} · Rival {state.socialDuel.npcResolve}/{state.socialDuel.npcMaxResolve} · Drama Tokens {state.dramaTokens ?? 1}</span>
          </div>
          <div className="social-duel-moves">
            {Object.values(SOCIAL_MOVES).map(mv => (
              <button
                key={mv.id}
                type="button"
                className="btn-tiny"
                disabled={state.loading}
                title={mv.desc}
                onClick={() => {
                  if (playSocialMove(state, mv, duelDramaBoost, dispatch)) {
                    setDuelDramaBoost(false);
                    if (!state.guidedMode) {
                      runDuelOpponentAgent(state, { moveLabel: mv.label, outcomeSummary: mv.desc })
                        .then(res => { if (res?.data?.spokenCounter) setRivalState({ key: duelKey, data: res.data }); })
                        .catch(() => {});
                    }
                  }
                }}
              >
                {mv.label}
              </button>
            ))}
            <button
              type="button"
              className={`btn-tiny ${duelDramaBoost ? 'active' : ''}`}
              disabled={state.loading || (state.dramaTokens ?? 1) < 2}
              title="Spend 2 Drama Tokens for +5 Inspired bonus on your next Social Duel move"
              onClick={() => setDuelDramaBoost(v => !v)}
            >
              ⚡ {duelDramaBoost ? 'Inspired Armed (+5)' : 'Drama +5 (2)'}
            </button>
            <button
              type="button"
              className="btn-tiny"
              onClick={() => { setDuelDramaBoost(false); dispatch('SET_SOCIAL_DUEL', null); }}
            >
              Yield / Close
            </button>
          </div>
          <div className="social-duel-affordances">
            {getPracticeAffordances(state.socialDuel.practice, { has_evidence: Boolean(state.flags?.cylinder_clue_found) }).map(aff => (
              <button
                key={aff.label}
                type="button"
                className="btn-tiny"
                disabled={state.loading}
                onClick={() => handleCommand(aff.command || aff.label)}
                title={`Practice affordance (${state.socialDuel.practice})`}
              >
                ✦ {aff.label}
              </button>
            ))}
          </div>
          {rivalReply?.spokenCounter && (
            <div style={{ marginTop: 6, fontSize: 12, opacity: 0.92 }}>
              <strong>{state.socialDuel.opponent}:</strong> &ldquo;{rivalReply.spokenCounter}&rdquo;
              {rivalReply.tell && <small style={{ marginLeft: 6, opacity: 0.78 }}>(Tell: {rivalReply.tell})</small>}
            </div>
          )}
        </div>
      )}
    </>
  );
}

export { SocialDuel };
