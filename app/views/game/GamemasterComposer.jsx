import StoryWriterPanel from '../../components/StoryWriterPanel.jsx';
import { buildGmControlPanel } from '../../../ai/gm/gm-control-panel';

function GamemasterComposer({
  state, gmInput, setGmInput, gmDraftSource, setGmDraftSource,
  autoDraft, setAutoDraft, writerBusy, writerStatus, setWriterStatus,
  writerIdea, setWriterIdea, writerIdeaMode, lastPlayerCheck, gmInputDirtyRef,
  stopStoryWriter, runStoryWriter, handleGmSubmit, handleGmRollCheck, handleStop,
  gmCoachNote, onDismissCoachNote,
}) {
  return (
    <>
        <>
          {gmCoachNote?.brief && (
            <div className="turn-notice-banner" role="note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>
                <strong>GM Coach:</strong> {gmCoachNote.brief}
                {gmCoachNote.suggestedCheck ? ` (Suggested: ${gmCoachNote.suggestedCheck} DC ${gmCoachNote.suggestedDc || 12})` : ''}
              </span>
              {onDismissCoachNote && (
                <button type="button" className="btn-tiny" onClick={onDismissCoachNote} aria-label="Dismiss GM Coach">&times;</button>
              )}
            </div>
          )}
          <StoryWriterPanel
            heroName={state.character?.name || 'Mira'}
            status={writerStatus}
            autoDraft={autoDraft}
            onToggleAutoDraft={() => setAutoDraft(v => !v)}
            idea={writerIdea}
            ideaMode={writerIdeaMode}
            busy={writerBusy}
            playerBusy={state.loading}
            hasDraftText={Boolean(gmInput.trim())}
            suggestedCheck={lastPlayerCheck}
            onAssist={(mode) => runStoryWriter(mode, { targetComposer: false, lastPlayerAction: [...(state.history || [])].reverse().find(e => e.type === 'action')?.text || '' })}
            onRollCheck={handleGmRollCheck}
            onUseIdea={() => {
              if (!writerIdea) return;
              setGmInput(writerIdea);
              gmInputDirtyRef.current = true;
              setGmDraftSource('manual');
              setWriterIdea('');
              setWriterStatus('Draft applied');
            }}
            onAppendIdea={() => {
              if (!writerIdea) return;
              setGmInput(prev => (prev.trim() ? `${prev.trim()}\n\n${writerIdea}` : writerIdea));
              gmInputDirtyRef.current = true;
              setGmDraftSource('manual');
              setWriterIdea('');
              setWriterStatus('Appended');
            }}
            onDismissIdea={() => setWriterIdea('')}
            onStop={stopStoryWriter}
            controlPanel={buildGmControlPanel(state)}
            onInsertHook={(hookText) => {
              if (!hookText) return;
              setGmInput(prev => (prev.trim() ? `${prev.trim()}\n\n${hookText}` : hookText));
              gmInputDirtyRef.current = true;
              setGmDraftSource('manual');
              setWriterStatus('Hook added');
            }}
          />
          <form
            className="command-area gm-composer"
            onSubmit={(e) => {
              e.preventDefault();
              handleGmSubmit(gmInput);
            }}
          >
            <textarea
              className="gm-composer-input"
              rows={4}
              value={gmInput}
              disabled={state.loading}
              aria-label="GM scene narration"
              placeholder={`Narrate the world, NPCs, and consequences for ${state.character?.name || 'Mira'}…`}
              onChange={(e) => {
                gmInputDirtyRef.current = true;
                setGmDraftSource('manual');
                setGmInput(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleGmSubmit(gmInput);
                }
              }}
            />
            <div className="gm-composer-actions">
              {gmDraftSource === 'auto' && !state.loading && (
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => {
                    stopStoryWriter();
                    setGmInput('');
                    gmInputDirtyRef.current = true;
                    setGmDraftSource('manual');
                    setWriterStatus('Ready');
                  }}
                >
                  Clear
                </button>
              )}
              {state.loading && (
                <button type="button" className="btn-tiny" onClick={handleStop}>
                  Stop
                </button>
              )}
              <button
                type="submit"
                className="btn-primary gm-send-btn"
                disabled={state.loading || !gmInput.trim()}
              >
                Send GM Scene
              </button>
            </div>
          </form>
        </>
    </>
  );
}

export { GamemasterComposer };
