import { buildOfflineAiPlayerReply } from '../../../ai/gm/gm-mode';
import { buildLocalFallbackReply } from '../../../engine/core/turn-engine';

function TurnNotice({
  turnNotice, setTurnNotice, turnGenerationRef, streamRef, finalizeDraft, runDraftTurn,
  applyAiPlayerAction, runAiPlayer, onRewriteProse,
}) {
  return (
    <>
      {turnNotice && (
        <div className={`turn-notice-banner ${turnNotice.kind || 'info'}`} role="status" aria-live="polite">
          <span>{turnNotice.text}</span>
          <div className="turn-notice-actions">
            {turnNotice.gmRetry && (
              <>
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => runAiPlayer(turnNotice.gmRetry.nextState, turnNotice.gmRetry.gmText)}
                >
                  Retry AI Player
                </button>
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => {
                    const offline = buildOfflineAiPlayerReply(turnNotice.gmRetry.nextState, turnNotice.gmRetry.gmText);
                    applyAiPlayerAction(turnNotice.gmRetry.nextState, offline, turnNotice.gmRetry.gmText);
                  }}
                >
                  Quick Offline Player Reply
                </button>
              </>
            )}
            {turnNotice.kind === 'continuity' && onRewriteProse && (
              <button
                type="button"
                className="btn-tiny"
                onClick={() => { setTurnNotice(null); onRewriteProse(); }}
              >
                Fix slip (keep dice)
              </button>
            )}
            {turnNotice.draft && turnNotice.kind === 'clarify' && (
              <button
                type="button"
                className="btn-tiny"
                onClick={() => runDraftTurn(turnNotice.draft)}
              >
                Proceed anyway
              </button>
            )}
            {turnNotice.draft && turnNotice.kind !== 'clarify' && (
              <>
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => runDraftTurn(turnNotice.draft)}
                >
                  Retry (Same Dice)
                </button>
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => {
                    if (streamRef?.current) {
                      streamRef.current.abort();
                      streamRef.current = null;
                    }
                    const fallbackReply = buildLocalFallbackReply(turnNotice.draft);
                    finalizeDraft(turnNotice.draft, fallbackReply, ++turnGenerationRef.current);
                  }}
                >
                  Quick Local Outcome
                </button>
              </>
            )}
            <button type="button" className="btn-tiny" onClick={() => setTurnNotice(null)}>
              {turnNotice.kind === 'slow' ? 'Keep Waiting' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export { TurnNotice };
