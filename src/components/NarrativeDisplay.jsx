import { memo, useLayoutEffect, useSyncExternalStore, useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { isTtsSupported } from '../services/media';
import { speakWithLocalOrBrowserTts, stopAllTts } from '../services/tts-local';
import { useMediaSrc } from '../hooks/useMediaSrc';

// Inline clickable reference parser (first-mention only per narration entry to reduce clutter)
function parseTextForReferences(text, inventory, codexNpcs, codexLocations, seenRefs = null) {
  if (!text || text.length < 3) return [{ type: 'text', text }];
  const segments = [];
  let remaining = text;

  const refs = [];
  for (const item of (inventory || [])) {
    if (item?.identified !== false && item?.name && item.name.length > 3) {
      refs.push({ text: item.name, type: 'item', data: item });
    }
  }
  for (const npc of (codexNpcs || [])) {
    if (npc.name && npc.name.length > 2) refs.push({ text: npc.name, type: 'npc', data: npc });
  }
  for (const loc of (codexLocations || [])) {
    if (loc.name && loc.name.length > 3) refs.push({ text: loc.name, type: 'location', data: loc });
  }

  refs.sort((a, b) => b.text.length - a.text.length);

  while (remaining.length > 0) {
    let earliestMatch = null;
    let earliestIdx = Infinity;

    for (const ref of refs) {
      const key = `${ref.type}:${ref.text.toLowerCase()}`;
      if (seenRefs && seenRefs.has(key)) continue;
      const idx = remaining.toLowerCase().indexOf(ref.text.toLowerCase());
      if (idx >= 0 && idx < earliestIdx) {
        earliestIdx = idx;
        earliestMatch = ref;
      }
    }

    if (earliestMatch) {
      if (earliestIdx > 0) {
        segments.push({ type: 'text', text: remaining.slice(0, earliestIdx) });
      }
      const refText = remaining.slice(earliestIdx, earliestIdx + earliestMatch.text.length);
      if (seenRefs) seenRefs.add(`${earliestMatch.type}:${earliestMatch.text.toLowerCase()}`);
      segments.push({ type: earliestMatch.type, text: refText, data: earliestMatch.data });
      remaining = remaining.slice(earliestIdx + earliestMatch.text.length);
    } else {
      segments.push({ type: 'text', text: remaining });
      break;
    }
  }

  return segments;
}

const LOADING_MESSAGES = {
  exploration: ['The mists of fate swirl...', 'The world takes shape...', 'Shadows reveal their secrets...'],
  combat: ['Blades are drawn...', 'The clash of steel echoes...', 'Fate hangs in the balance...'],
  dialogue: ['Words are weighed...', 'Intrigue unfolds...', 'A voice answers from the dark...'],
  downtime: ['The fire crackles softly...', 'Moments pass in stillness...', 'The world breathes...'],
  default: ['The dungeon master ponders...', 'The story weaves onward...', 'Destiny awaits...'],
};

function splitDialogue(text) {
  const parts = String(text || '').split(/([“"][^”"\n]{2,}[”"])/g);
  return parts.filter(Boolean).map((part) => ({
    isDialogue: /^[“"].+[”"]$/.test(part),
    text: part,
  }));
}

function isDayBreak(entry) {
  return entry.type === 'day_break';
}

const NarrativeEntryRow = memo(function NarrativeEntryRow({
  entry,
  entryKey,
  isLastAction,
  speaking,
  canFork,
  showForkBtn,
  isLoading,
  inventory,
  npcs,
  locations,
  onSpeak,
  onFork,
  onRegenerateAction,
  onEditAction,
}) {
  const paragraphs = entry.type === 'narration'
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
          const openRef = () => window.dispatchEvent(new CustomEvent('arcane-panel', {
            detail: { tab: seg.type === 'item' ? 'inventory' : 'codex' },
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
              onClick={openRef}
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
    <div className={`narrative-entry ${entry.type}`}>
      {entry.type === 'action' && <span className="entry-prefix">&gt; </span>}
      {entry.type === 'system' && <span className="entry-prefix">✦ </span>}
      <div className="entry-text">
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
        {paragraphs ? paragraphs.map((p, pIdx) => renderParagraph(p, pIdx)) : cleanActionText}
        {passiveAsideText && (
          <div className="narrative-passive-aside">👁 {passiveAsideText}</div>
        )}
      </div>
      {entry.type === 'narration' && isTtsSupported() && (
        <button
          className="narrative-tts-btn"
          onClick={() => onSpeak(entryKey, entry.text)}
          title={speaking ? 'Stop speaking' : 'Read aloud'}
          aria-label={speaking ? 'Stop speaking' : 'Read aloud'}
        >
          {speaking ? '■' : '🔊'}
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

export default function NarrativeDisplay({
  onRegenerateAction,
  onEditAction,
  stream,
  onViewingHistoricalChange,
  jumpToLatestSignal = 0,
}) {
  const { state, dispatch } = useGame();
  const streamingText = useSyncExternalStore(stream.subscribe, stream.snapshot);
  const latestScene = state.sceneIllustrations?.[state.sceneIllustrations.length - 1] || null;
  const latestSceneSrc = useMediaSrc(latestScene);
  const displayRef = useRef(null);
  const bottomRef = useRef(null);
  const dayRefs = useRef({});
  const [msgIdx, setMsgIdx] = useState(0);
  const [viewDay, setViewDay] = useState(-1);
  const [speakingKey, setSpeakingKey] = useState(null);
  const speakingKeyRef = useRef(null);
  const [scrolledUp, setScrolledUp] = useState(false);
  const [showAllEntries, setShowAllEntries] = useState(false);
  // §3 Reading: Default to finished, paged turns while retaining continuous scroll as a saved preference.
  const [readerMode, setReaderMode] = useState(() => {
    try {
      const saved = localStorage.getItem('at_reader_mode');
      return saved === 'scroll' ? 'scroll' : 'paged';
    } catch {
      return 'paged';
    }
  });
  const [pageIdx, setPageIdx] = useState(-1);
  const [seenNarrationCount, setSeenNarrationCount] = useState(0);

  const days = useMemo(() => {
    const groups = [];
    let current = [];
    let num = 1;

    for (const entry of state.history) {
      if (isDayBreak(entry) && current.length > 0) {
        groups.push({ day: num, entries: current });
        current = [];
        num = Number(entry.day) > num ? Number(entry.day) : num + 1;
      }
      current.push(entry);
    }
    if (current.length > 0 || groups.length === 0) {
      groups.push({ day: num, entries: current });
    }
    return groups;
  }, [state.history]);

  const lastDay = days.length - 1;
  const activeDayIdx = viewDay >= 0 && viewDay < days.length ? viewDay : lastDay;
  const activeDay = days[activeDayIdx];
  const isFollowing = viewDay < 0 || viewDay === lastDay;
  const activeEntries = isFollowing ? state.history : activeDay.entries;
  const lastActionIndex = activeEntries.reduce((acc, entry, index) => (entry.type === 'action' ? index : acc), -1);

  const turnBuckets = useMemo(() => {
    const buckets = [];
    let bucket = [];
    for (let idx = 0; idx < activeEntries.length; idx++) {
      const item = activeEntries[idx];
      if (item.type === 'action' && bucket.length > 0) {
        buckets.push(bucket);
        bucket = [];
      }
      bucket.push({ entry: item, origIndex: idx });
    }
    if (bucket.length > 0) buckets.push(bucket);
    return buckets;
  }, [activeEntries]);

  const activePage = pageIdx >= 0 && pageIdx < turnBuckets.length ? pageIdx : Math.max(0, turnBuckets.length - 1);
  const viewingHistoricalPage = !isFollowing || (readerMode === 'paged' && pageIdx >= 0 && activePage < turnBuckets.length - 1);
  const totalNarrations = useMemo(() => (state.history || []).filter(e => e?.type === 'narration').length, [state.history]);
  const unseenNewReply = viewingHistoricalPage && totalNarrations > seenNarrationCount;

  useLayoutEffect(() => {
    onViewingHistoricalChange?.(viewingHistoricalPage);
  }, [viewingHistoricalPage, onViewingHistoricalChange]);

  useEffect(() => {
    if (jumpToLatestSignal <= 0) return;
    Promise.resolve().then(() => {
      setViewDay(-1);
      setPageIdx(-1);
      setSeenNarrationCount(totalNarrations);
    });
  }, [jumpToLatestSignal, totalNarrations]);

  const toggleReaderMode = () => {
    setReaderMode(prev => {
      const next = prev === 'paged' ? 'scroll' : 'paged';
      try { localStorage.setItem('at_reader_mode', next); } catch { /* ignore */ }
      return next;
    });
    setPageIdx(-1);
    setSeenNarrationCount(totalNarrations);
  };

  const handleScroll = useCallback(() => {
    const el = displayRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setScrolledUp(distance > 180);
  }, []);

  const jumpToBottom = useCallback(() => {
    setScrolledUp(false);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (readerMode === 'paged' && !streamingText) return;
    if (isFollowing && !scrolledUp) {
      const behavior = streamingText ? 'auto' : 'smooth';
      bottomRef.current?.scrollIntoView({ behavior });
    }
  }, [state.history, isFollowing, streamingText, scrolledUp, readerMode]);

  useEffect(() => {
    if (readerMode === 'paged' && !state.loading) {
      // Only move the reader. scrollIntoView also moves the mobile layout.
      if (displayRef.current) displayRef.current.scrollTop = 0;
    }
  }, [readerMode, activePage, activeDayIdx, state.loading, totalNarrations]);

  useEffect(() => {
    if (!isFollowing && dayRefs.current[activeDayIdx]) {
      dayRefs.current[activeDayIdx].scrollIntoView({ behavior: 'smooth' });
    }
  }, [viewDay, activeDayIdx, isFollowing]);

  useEffect(() => {
    if (!state.loading) return;
    const msgs = LOADING_MESSAGES[state.sceneType] || LOADING_MESSAGES.default;
    const timer = setInterval(() => setMsgIdx(i => (i + 1) % msgs.length), 1800);
    return () => clearInterval(timer);
  }, [state.loading, state.sceneType]);

  const loadingMsg = state.loading
    ? (LOADING_MESSAGES[state.sceneType] || LOADING_MESSAGES.default)[msgIdx]
    : '';

  const goToDay = useCallback((idx) => {
    if (idx >= 0 && idx < days.length) setViewDay(idx);
  }, [days.length]);

  const followCurrent = useCallback(() => setViewDay(-1), []);

  useEffect(() => () => stopAllTts(), []);

  const handleSpeak = useCallback((entryKey, text) => {
    const wasSame = speakingKeyRef.current === entryKey;
    speakingKeyRef.current = null;
    stopAllTts();
    if (wasSame) {
      setSpeakingKey(null);
      return;
    }
    speakingKeyRef.current = entryKey;
    setSpeakingKey(entryKey);
    speakWithLocalOrBrowserTts(text, {
      onEnd: () => {
        if (speakingKeyRef.current === entryKey) {
          speakingKeyRef.current = null;
        }
        setSpeakingKey(cur => (cur === entryKey ? null : cur));
      },
    });
  }, []);

  const handleFork = useCallback((turn) => {
    dispatch('FORK_TIMELINE', { turn, label: `What-If @ T${turn}` });
    setTimeout(() => dispatch('SET_TOAST', null), 2400);
  }, [dispatch]);

  return (
    <div
      id="story-chronicle"
      ref={displayRef}
      onScroll={handleScroll}
      className="narrative-display"
      role="log"
      aria-label="Story chronicle"
      aria-live={streamingText ? 'off' : 'polite'}
    >
      {state.history.length === 0 && (
        <div className="narrative-empty">
          <p>Your adventure begins now.</p>
          <p className="narrative-prompt">Type a command to begin — explore, fight, talk, or use your wits. Type / for commands, Ctrl+H for hints.</p>
        </div>
      )}

      {/* Day navigator */}
      {days.length > 1 && (
        <div className="day-navigator">
          <button
            className="day-nav-btn"
            onClick={() => goToDay(activeDayIdx - 1)}
            disabled={activeDayIdx <= 0}
            title="Previous day"
            aria-label="Previous day"
          >
            ◀
          </button>
          <div className="day-nav-info">
            <span className="day-nav-label">
              Day {activeDay.day} of {days[lastDay].day}
            </span>
            <span className="day-nav-entry-count">
              {activeDay.entries.length} entries
            </span>
          </div>
          <button
            className="day-nav-btn"
            onClick={() => goToDay(activeDayIdx + 1)}
            disabled={activeDayIdx >= lastDay}
            title="Next day"
            aria-label="Next day"
          >
            ▶
          </button>
          {!isFollowing && (
            <button className="day-nav-today" onClick={followCurrent}>
              Today
            </button>
          )}
        </div>
      )}

      {/* Day divider before entries when viewing past days */}
      {!isFollowing && activeDayIdx > 0 && (
        <div className="day-divider">
          <span className="day-divider-line" />
          <span className="day-divider-label">Day {activeDay.day}</span>
          <span className="day-divider-line" />
        </div>
      )}

      {/* Active entries (Finished Paged Reader default, or optional Scroll View) */}
      {(() => {
        const WINDOW_SIZE = 45;
        const hiddenCount = readerMode === 'scroll' && !showAllEntries && activeEntries.length > WINDOW_SIZE
          ? activeEntries.length - WINDOW_SIZE
          : 0;
        const visibleItems = readerMode === 'paged' && turnBuckets.length > 0
          ? turnBuckets[activePage]
          : (hiddenCount > 0 ? activeEntries.slice(hiddenCount) : activeEntries).map((entry, idx) => ({ entry, origIndex: idx + hiddenCount }));
        const pageNarration = visibleItems.find(it => it.entry?.type === 'narration')?.entry || null;
        const pageMeta = pageNarration?.sceneMeta || null;

        return (
          <div ref={el => { dayRefs.current[activeDayIdx] = el; }}>
            {turnBuckets.length > 0 && (
              <div className="narrative-pager-bar">
                <span>
                  {readerMode === 'paged'
                    ? `Page ${activePage + 1} / ${turnBuckets.length}${pageMeta?.day ? ` · Day ${pageMeta.day}` : ` · Day ${activeDay.day}`}`
                    : `Day ${activeDay.day} · ${turnBuckets.length} scene${turnBuckets.length === 1 ? '' : 's'}`}
                  {(state.archivedHistoryCount || 0) > 0 && ` (+${state.archivedHistoryCount} archived)`}
                </span>
                <div className="narrative-pager-actions">
                  {readerMode === 'paged' && turnBuckets.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="btn-tiny"
                        disabled={activePage <= 0}
                        onClick={() => {
                          setSeenNarrationCount(totalNarrations);
                          setPageIdx(Math.max(0, activePage - 1));
                        }}
                      >
                        ‹ Back
                      </button>
                      <button
                        type="button"
                        className="btn-tiny"
                        disabled={activePage >= turnBuckets.length - 1}
                        onClick={() => {
                          const next = Math.min(turnBuckets.length - 1, activePage + 1);
                          setPageIdx(next >= turnBuckets.length - 1 ? -1 : next);
                          if (next >= turnBuckets.length - 1) setSeenNarrationCount(totalNarrations);
                        }}
                      >
                        Next ›
                      </button>
                      {(activePage < turnBuckets.length - 1 || unseenNewReply) && (
                        <button
                          type="button"
                          className={`btn-tiny ${unseenNewReply ? 'pager-new-alert' : ''}`}
                          onClick={() => { setPageIdx(-1); setViewDay(-1); setSeenNarrationCount(totalNarrations); }}
                        >
                          {unseenNewReply ? 'Latest • New' : 'Latest'}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={toggleReaderMode}
                    title="Switch between finished Paged turns and continuous Scroll view"
                  >
                    {readerMode === 'paged' ? 'Scroll View' : 'Paged View'}
                  </button>
                </div>
              </div>
            )}
            {readerMode === 'paged' && viewingHistoricalPage && pageMeta && (
              <div className="page-scene-meta" role="note">
                <span>📍 {pageMeta.location}</span>
                <span>Day {pageMeta.day} · {pageMeta.timeOfDay} · {pageMeta.weather}</span>
              </div>
            )}
            {hiddenCount > 0 && (
              <button type="button" className="btn-tiny narrative-load-earlier" onClick={() => setShowAllEntries(true)}>
                Show {hiddenCount} earlier entries
              </button>
            )}
            {visibleItems.map(({ entry, origIndex: i }) => {
              const entryKey = `${isFollowing ? 'live' : activeDayIdx}-${i}`;
              if (isDayBreak(entry)) {
                return (
                  <div key={entryKey} className="day-divider">
                    <span className="day-divider-line" />
                    <span className="day-divider-label">Day {entry.day || activeDay.day}</span>
                    <span className="day-divider-line" />
                  </div>
                );
              }
              const isLastAction = entry.type === 'action' &&
                !viewingHistoricalPage &&
                i === lastActionIndex &&
                activeDayIdx === lastDay;
              const isNarr = entry.type === 'narration' && (entry.turn || 0) > 0;
              const canFork = isNarr && (state.patchTimeline || []).some(p => p.turn <= entry.turn);

              return (
                <NarrativeEntryRow
                  key={entryKey}
                  entry={entry}
                  entryKey={entryKey}
                  isLastAction={isLastAction}
                  speaking={speakingKey === entryKey}
                  canFork={canFork}
                  showForkBtn={isNarr}
                  isLoading={Boolean(state.loading)}
                  inventory={state.inventory || []}
                  npcs={state.codex?.npcs || []}
                  locations={state.codex?.locations || []}
                  onSpeak={handleSpeak}
                  onFork={handleFork}
                  onRegenerateAction={onRegenerateAction}
                  onEditAction={onEditAction}
                />
              );
            })}
          </div>
        );
      })()}

      {/* §3 Reading: In paged mode, keep streaming internal and show a crisp writing indicator until validated. */}
      {state.loading && (readerMode === 'paged' || !streamingText) && (
        <div className="narrative-loading">
          <span className="loading-dots">{loadingMsg || 'Game Master is writing…'}</span>
        </div>
      )}

      {/* Streaming live preview (Scroll view preference only) */}
      {readerMode === 'scroll' && streamingText && (
        <div className="narrative-entry narration streaming">
          <div className="entry-text">
            {(() => {
              const segs = parseTextForReferences(streamingText, state.inventory || [], state.codex?.npcs || [], state.codex?.locations || []);
              return segs.map((seg, si) => {
                if (seg.type === 'text') return <span key={si}>{seg.text}</span>;
                return (
                  <span
                    key={si}
                    className={`inline-ref inline-${seg.type}`}
                    title={seg.data?.description || seg.data?.name || seg.text}
                  >
                    {seg.text}
                  </span>
                );
              });
            })()}
            <span className="stream-cursor">|</span>
          </div>
        </div>
      )}

      {/* Latest scene illustration preview */}
      {isFollowing && latestScene && latestSceneSrc && (
        <button
          className="narrative-scene-banner"
          onClick={() => dispatch('SET_MODAL', 'gallery')}
          title="Open scene art gallery"
        >
          <img src={latestSceneSrc} alt={latestScene.description || 'Scene illustration'} />
          <span className="narrative-scene-caption">
            <strong>{latestScene.location || 'Current Scene'}</strong>
            <small>Turn {latestScene.turn || '?'} · View art gallery ({state.sceneIllustrations.length})</small>
          </span>
        </button>
      )}

      {/* End-of-day marker for current day */}
      {readerMode === 'scroll' && isFollowing && activeDay.entries.length > 0 && (
        <div className="day-marker">
          <span className="day-marker-line" />
          <span className="day-marker-label">Day {activeDay.day}</span>
          <span className="day-marker-line" />
        </div>
      )}


      {/* Day selector dots */}
      {!isFollowing && days.length > 1 && (
        <div className="day-dots">
          {days.map((d, i) => (
            <button
              key={i}
              className={`day-dot ${i === activeDayIdx ? 'active' : ''} ${i === lastDay ? 'current' : ''}`}
              onClick={() => goToDay(i)}
              title={`Day ${d.day} — ${d.entries.length} entries`}
              aria-label={`Day ${d.day}`}
            />
          ))}
        </div>
      )}

      {/* "Back to today" or "Latest" prompt */}
      {!isFollowing && (
        <button className="btn-back-today" onClick={followCurrent}>
          ↓ Back to current day
        </button>
      )}
      {isFollowing && scrolledUp && (
        <button className="btn-back-today" onClick={jumpToBottom}>
          ↓ Latest scene
        </button>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
