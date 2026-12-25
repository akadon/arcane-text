export default function StoryWriterPanel({
  heroName = 'Mira',
  status = 'Ready',
  autoDraft = true,
  onToggleAutoDraft,
  idea = '',
  ideaMode = 'draft',
  busy = false,
  playerBusy = false,
  hasDraftText = false,
  suggestedCheck = null,
  onAssist,
  onRollCheck,
  onUseIdea,
  onAppendIdea,
  onDismissIdea,
  onStop,
  controlPanel = null,
  onInsertHook = null,
}) {
  const buttons = [
    { id: 'draft', label: 'Draft scene', disabled: busy || playerBusy },
    { id: 'twist', label: 'Twist', disabled: busy || playerBusy },
    { id: 'npc', label: 'NPC line', disabled: busy || playerBusy },
    { id: 'complication', label: 'Complication', disabled: busy || playerBusy },
    { id: 'polish', label: 'Polish draft', disabled: busy || playerBusy || !hasDraftText },
  ];

  const skillLabel = suggestedCheck
    ? suggestedCheck.replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase())
    : '';

  return (
    <section className="story-writer-panel" aria-label="Story Writer AI assistant">
      <div className="story-writer-head">
        <div className="story-writer-title">
          <strong>✦ Story Writer AI</strong>
          <span className="story-writer-status" role="status">{status}</span>
        </div>
        <div className="story-writer-controls">
          <button
            type="button"
            className={`btn-tiny ${autoDraft ? 'active' : ''}`}
            aria-pressed={autoDraft}
            onClick={onToggleAutoDraft}
          >
            Auto-draft: {autoDraft ? 'On' : 'Off'}
          </button>
          {busy && (
            <button type="button" className="btn-tiny" onClick={onStop}>
              Stop
            </button>
          )}
        </div>
      </div>

      <div className="story-writer-actions">
        {buttons.map(btn => (
          <button
            key={btn.id}
            type="button"
            className="btn-tiny story-writer-btn"
            disabled={btn.disabled}
            onClick={() => onAssist(btn.id)}
          >
            {btn.label}
          </button>
        ))}
        {suggestedCheck && (
          <button
            type="button"
            className="btn-tiny story-writer-roll"
            disabled={playerBusy}
            onClick={() => onRollCheck(suggestedCheck)}
          >
            🎲 Roll {skillLabel} for {heroName}
          </button>
        )}
      </div>

      {idea && (
        <div className="story-writer-card" role="region" aria-label="Story Writer suggestion">
          <p>{idea}</p>
          <div className="story-writer-card-actions">
            <button type="button" className="btn-tiny" onClick={onUseIdea}>
              Use in composer
            </button>
            <button type="button" className="btn-tiny" onClick={onAppendIdea}>
              Append
            </button>
            <button
              type="button"
              className="btn-tiny"
              disabled={busy || playerBusy}
              onClick={() => onAssist(ideaMode || 'draft')}
            >
              Regenerate
            </button>
            <button type="button" className="btn-tiny" onClick={onDismissIdea}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {controlPanel && (
        <details className="gm-control-panel preference-fold">
          <summary>📋 GM Control Panel · {controlPanel.location.name}</summary>
          <div className="gm-cp-body">
            {controlPanel.arc && (
              <div className="gm-cp-section">
                <strong>Arc: {controlPanel.arc.title}</strong> ({controlPanel.arc.theme} · Phase {controlPanel.arc.phase}/{controlPanel.arc.maxPhase} · Clues {controlPanel.arc.discoveredCount}/{controlPanel.arc.totalClues})
              </div>
            )}
            {controlPanel.location.landmarks?.length > 0 && (
              <div className="gm-cp-section">
                <strong>Landmarks:</strong> {controlPanel.location.landmarks.join(' · ')}
              </div>
            )}
            {controlPanel.npcs?.length > 0 && (
              <ul className="gm-cp-list">
                {controlPanel.npcs.map(npc => (
                  <li key={npc.name}><strong>{npc.name}</strong> ({npc.role}) — {npc.motive}</li>
                ))}
              </ul>
            )}
            {controlPanel.hooks?.length > 0 && (
              <div className="gm-cp-hooks">
                {controlPanel.hooks.map((hook, idx) => (
                  <div key={idx} className="gm-cp-hook">
                    <span><strong>{hook.label}:</strong> {hook.text}</span>
                    {onInsertHook && (
                      <button type="button" className="btn-tiny" onClick={() => onInsertHook(hook.text)}>
                        + Add
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="gm-cp-dcs">
              <strong>Quick DCs:</strong>{' '}
              {controlPanel.quickDcs.map(d => (
                <span key={`${d.label}-${d.dc}`} className="gm-cp-chip">{d.label} {d.dc}</span>
              ))}
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
