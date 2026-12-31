import { memo, useState } from 'react';
import { parseTextForReferences } from '../../presenters/reader/references.js';
import { isTtsSupported } from '../../../media/prompts/media';
import { getLocalTtsSettings } from '../../../media/audio/tts-local';

function splitDialogue(text) {
  const parts = String(text || '').split(/([“"][^”"\n]{2,}[”"])/g);
  return parts.filter(Boolean).map((part) => ({
    isDialogue: /^[“"].+[”"]$/.test(part),
    text: part,
  }));
}

const NarrativeEntryRow = memo(function NarrativeEntryRow({
  entry,
  entryKey,
  isLastAction,
  speaking,
  canFork,
  showForkBtn,
  isLoading,
  heroName,
  inventory,
  npcs,
  locations,
  onSpeak,
  onFork,
  isPinned = false,
  onTogglePin,
  onRegenerateAction,
  onEditAction,
  origIndex = -1,
  isLatestNarration = false,
  onEditNarration = null,
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [editingText, setEditingText] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [resyncOnSave, setResyncOnSave] = useState(true);
  const isAiPlayer = entry.speaker === 'ai_player';
  const isGmNarration = entry.speaker === 'gm';
  const paragraphs = (entry.type === 'narration' || isAiPlayer)
    ? String(entry.text || '').split(/\n+/).map(p => p.trim()).filter(Boolean)
    : null;
  const seenRefs = entry.type === 'narration' ? new Set() : null;

  const renderParagraph = (paraText, pIdx) => {
    const segments = parseTextForReferences(paraText, inventory, npcs, locations, seenRefs);
    return (
      <p key={pIdx} className="narrative-p">
        {segments.map((seg, si) => {
          if (seg.type === 'text') {
            return splitDialogue(seg.text).map((chunk, ci) => (
              <span key={`${si}-${ci}`} className={chunk.isDialogue ? 'narrative-dialogue' : undefined}>
                {chunk.text}
              </span>
            ));
          }
          const openRef = () => window.dispatchEvent(new CustomEvent('arcane-inspect', {
            detail: seg,
          }));
          return (
            <span
              key={si}
              className={`inline-ref inline-${seg.type}`}
              title={seg.data?.description || seg.data?.name || seg.text}
              data-ref-type={seg.type}
              data-ref-name={seg.text}
              role="button"
              tabIndex={0}
              onClick={() => {
                window.dispatchEvent(new CustomEvent('arcane-tooltip-hover', { detail: null }));
                openRef();
              }}
              onMouseEnter={(e) => window.dispatchEvent(new CustomEvent('arcane-tooltip-hover', {
                detail: { ...seg, rect: e.currentTarget.getBoundingClientRect() },
              }))}
              onMouseLeave={() => window.dispatchEvent(new CustomEvent('arcane-tooltip-hover', { detail: null }))}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openRef(); } }}
            >
              {seg.text}
            </span>
          );
        })}
      </p>
    );
  };

  const cleanActionText = entry.type === 'action'
    ? String(entry.text || '').replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim()
    : entry.text;

  const passiveAsideText = entry.passiveAside
    ? (typeof entry.passiveAside === 'string'
      ? entry.passiveAside
      : [entry.passiveAside.skill, entry.passiveAside.text].filter(Boolean).join(': '))
    : '';

  return (
    <div className={`narrative-entry ${entry.type}${isAiPlayer ? ' ai-player-entry' : ''}${isGmNarration ? ' gm-entry' : ''}`}>
      {entry.type === 'action' && !isAiPlayer && <span className="entry-prefix">&gt; </span>}
      {entry.type === 'system' && <span className="entry-prefix">✦ </span>}
      <div className="entry-text">
        {isGmNarration && <div className="entry-role-badge gm">GM</div>}
        {isAiPlayer && (
          <div className="entry-role-badge ai-player">
            <span>{heroName || 'Hero'} · AI Player</span>
            {entry.intent && <span className="entry-intent-chip">{entry.intent}</span>}
          </div>
        )}
        {entry.sceneBlocks && (entry.sceneBlocks.place || entry.sceneBlocks.weather || entry.sceneBlocks.event) && (
          <details className="scene-summary">
            <summary>Scene details</summary>
            <div className="scene-blocks">
              {entry.sceneBlocks.place && <div className="scene-block-item"><b>Place</b><span>{entry.sceneBlocks.place}</span></div>}
              {entry.sceneBlocks.weather && <div className="scene-block-item"><b>Weather</b><span>{entry.sceneBlocks.weather}</span></div>}
              {entry.sceneBlocks.event && <div className="scene-block-item"><b>Event</b><span>{entry.sceneBlocks.event}</span></div>}
            </div>
          </details>
        )}
        {entry.received?.length > 0 && (
          <details className="story-gains" role="status">
            <summary><strong>Received</strong>{entry.received.map((gain, i) => <span key={i}>{gain}</span>)}</summary>
            {entry.receipts?.length > 0 && (
              <div className="story-receipt-details">
                {entry.receipts.map((r, i) => (
                  <small key={i}>{r.label} · {r.source}</small>
                ))}
              </div>
            )}
          </details>
        )}
        {editingText ? (
          <form
            className="narration-edit-box"
            onSubmit={(e) => {
              e.preventDefault();
              const next = editDraft.trim();
              if (next && onEditNarration) {
                onEditNarration({ index: origIndex, text: next, resync: resyncOnSave, isLatest: isLatestNarration });
              }
              setEditingText(false);
            }}
          >
            <textarea
              className="setup-input"
              rows={Math.min(14, Math.max(5, editDraft.split('\n').length + 2))}
              value={editDraft}
              onChange={e => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { e.preventDefault(); setEditingText(false); }
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  const next = editDraft.trim();
                  if (next && onEditNarration) {
                    onEditNarration({ index: origIndex, text: next, resync: resyncOnSave, isLatest: isLatestNarration });
                  }
                  setEditingText(false);
                }
              }}
              aria-label="Edit story text"
            />
            <div className="narration-edit-actions">
              <label className="narration-edit-check">
                <input type="checkbox" checked={resyncOnSave} onChange={e => setResyncOnSave(e.target.checked)} />
                <span>Re-sync memory &amp; 3 moves</span>
              </label>
              <div style={{ display: 'inline-flex', gap: 6 }}>
                <button type="button" className="btn-tiny" onClick={() => setEditingText(false)}>Cancel</button>
                <button type="submit" className="btn-tiny">Save Story Edit</button>
              </div>
            </div>
          </form>
        ) : (
          paragraphs ? paragraphs.map((p, pIdx) => renderParagraph(p, pIdx)) : cleanActionText
        )}
        {passiveAsideText && (
          <div className="narrative-passive-aside">👁 {passiveAsideText}</div>
        )}
        {entry.type === 'narration' && !editingText && (
          <div className="turn-info-wrap">
            <div className="turn-info-strip">
              <span className="turn-info-summary">
                📍 {entry.infoSheet?.location || entry.sceneMeta?.location || 'Realm'}
                {entry.infoSheet && (
                  <>
                    {' · '}❤ {entry.infoSheet.hp}/{entry.infoSheet.maxHp}
                    {' · '}🪙 {entry.infoSheet.gold}gp{entry.infoSheet.goldDelta ? ` (${entry.infoSheet.goldDelta > 0 ? '+' : ''}${entry.infoSheet.goldDelta})` : ''}
                    {' · '}★ Lv{entry.infoSheet.level} ({entry.infoSheet.xp}xp)
                    {' · '}{entry.infoSheet.repIcon || '◈'} {entry.infoSheet.repLabel || 'Neutral'}
                  </>
                )}
                {entry.edited && <em className="turn-edited-tag"> · edited</em>}
              </span>
              <span className="turn-info-btns">
                {entry.infoSheet && (
                  <button
                    type="button"
                    className={`btn-tiny${infoOpen ? ' active' : ''}`}
                    onClick={() => setInfoOpen(v => !v)}
                    aria-expanded={infoOpen}
                    title="Expand compact info sheet for this turn"
                  >
                    {infoOpen ? '− Info' : '+ Info'}
                  </button>
                )}
                {onEditNarration && !isLoading && (
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={() => {
                      setEditDraft(String(entry.text || ''));
                      setResyncOnSave(isLatestNarration);
                      setEditingText(true);
                    }}
                    title="Edit this story output to steer future turns"
                  >
                    ✎ Edit
                  </button>
                )}
              </span>
            </div>
            {infoOpen && entry.infoSheet && (
              <div className="turn-info-sheet">
                {entry.infoSheet.missionAnchor && (
                  <div><b>Mission:</b> {entry.infoSheet.missionAnchor}</div>
                )}
                {entry.infoSheet.form && (
                  <div><b>Form:</b> {entry.infoSheet.form}</div>
                )}
                {entry.infoSheet.deltas?.length > 0 && (
                  <div><b>Changes:</b> {entry.infoSheet.deltas.join(' · ')}</div>
                )}
                {entry.infoSheet.activeQuests?.length > 0 && (
                  <div><b>Quests:</b> {entry.infoSheet.activeQuests.join('; ')}</div>
                )}
                {entry.infoSheet.newMemories?.length > 0 && (
                  <div><b>Saved to Memory:</b> {entry.infoSheet.newMemories.join(' | ')}</div>
                )}
                {entry.infoSheet.recalled?.length > 0 && (
                  <div><b>Vector Recall:</b> {entry.infoSheet.recalled.map(r => `[T${r.turn}] ${r.text}`).join(' | ')}</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {entry.type === 'narration' && (isTtsSupported() || getLocalTtsSettings().enabled) && (
        <button
          className="narrative-tts-btn"
          onClick={() => onSpeak(entryKey, entry.text, entry.speechPlan)}
          title={speaking ? 'Stop speaking' : 'Read aloud'}
          aria-label={speaking ? 'Stop speaking' : 'Read aloud'}
        >
          {speaking ? '■' : '🔊'}
        </button>
      )}
      {entry.type === 'narration' && onTogglePin && (
        <button
          type="button"
          className={`narrative-pin-btn${isPinned ? ' active' : ''}`}
          onClick={() => onTogglePin(entry)}
          title={isPinned ? 'Unpin clue from Chronicle' : 'Pin clue to Chronicle'}
          aria-label={isPinned ? 'Unpin clue' : 'Pin clue'}
        >
          📌
        </button>
      )}
      {(canFork || showForkBtn) && (
        <button
          type="button"
          className="narrative-fork-btn"
          disabled={isLoading || !canFork}
          onClick={() => canFork && onFork(entry.turn)}
          title={canFork
            ? `Branch timeline from Turn ${entry.turn}`
            : `Fork unavailable — Turn ${entry.turn} is outside the retained reversible undo window`}
        >
          ⑂ Fork
        </button>
      )}
      {isLastAction && (onRegenerateAction || onEditAction) && (
        <span className="action-controls">
          {onRegenerateAction && (
            <button
              className="action-ctrl-btn regen"
              onClick={onRegenerateAction}
              title="Regenerate response"
              aria-label="Regenerate response"
            >
              ⟳
            </button>
          )}
          {onEditAction && (
            <button
              className="action-ctrl-btn"
              onClick={() => onEditAction(entry.text)}
              title="Edit action"
              aria-label="Edit action"
            >
              ✎
            </button>
          )}
        </span>
      )}
    </div>
  );
});

export { NarrativeEntryRow };
