import { useState, useEffect } from 'react';
import { useReader } from '../presenters/reader/useReader.js';
import { isDayBreak } from '../presenters/reader/sections.js';
import { NarrativeEntryRow } from '../views/reader/NarrativeEntryRow.jsx';
import { StreamingPreview } from '../views/reader/StreamingPreview.jsx';
import TooltipCodex from './TooltipCodex.jsx';
import { VorplePopover } from './VorplePopover.jsx';
import { listLegalAffordances } from '../../engine/core/affordance-graph.js';
import { runMemoryScribe, applyScribeOutput } from '../../ai/agents/memory-scribe.js';

function CrossfadeSceneImage({ src, alt }) {
  const [layers, setLayers] = useState({ base: src, top: src, fadeIn: true });
  if (src && src !== layers.top) {
    setLayers({ base: layers.top || src, top: src, fadeIn: false });
  }
  useEffect(() => {
    if (layers.fadeIn) return undefined;
    const raf = requestAnimationFrame(() => setLayers(prev => ({ ...prev, fadeIn: true })));
    return () => cancelAnimationFrame(raf);
  }, [layers.fadeIn, layers.top]);
  return (
    <>
      {layers.base && <img src={layers.base} alt="" aria-hidden="true" style={{ opacity: 1 }} />}
      {layers.top && <img src={layers.top} alt={alt} style={{ opacity: layers.fadeIn ? 1 : 0 }} />}
    </>
  );
}

export default function NarrativeDisplay({
  onRegenerateAction,
  onEditAction,
  stream,
  onViewingHistoricalChange,
  jumpToLatestSignal = 0,
}) {
  const [activeTooltip, setActiveTooltip] = useState(null);
  const [vorpleNoun, setVorpleNoun] = useState(null);

  useEffect(() => {
    const onHover = (e) => {
      setActiveTooltip(e?.detail || null);
    };
    const onVorple = (e) => {
      if (e?.detail?.noun) setVorpleNoun(String(e.detail.noun));
    };
    window.addEventListener('arcane-tooltip-hover', onHover);
    window.addEventListener('arcane-vorple-noun', onVorple);
    return () => {
      window.removeEventListener('arcane-tooltip-hover', onHover);
      window.removeEventListener('arcane-vorple-noun', onVorple);
    };
  }, []);

  const {
    state, dispatch, latestScene, latestSceneSrc,
    displayRef, bottomRef, bindDay, setViewDay, speakingKey,
    scrolledUp, showAllEntries, setShowAllEntries, readerMode, setPageIdx,
    setSeenNarrationCount, days, lastDay, activeDayIdx, activeDay,
    isFollowing, activeEntries, lastActionIndex, isGmMode, heroName,
    turnBuckets, activePage, viewingHistoricalPage, totalNarrations, unseenNewReply, pinnedSet,
    toggleReaderMode, handleScroll, jumpToBottom, loadingMsg, goToDay,
    followCurrent, handleSpeak, handleTogglePin,
  } = useReader({ onViewingHistoricalChange, jumpToLatestSignal });

  const lastNarrationIndex = (state.history || []).reduce((acc, e, idx) => (e?.type === 'narration' ? idx : acc), -1);
  const handleEditNarration = async ({ index, text, resync, isLatest }) => {
    dispatch('EDIT_NARRATION', { index, text });
    dispatch('SET_TOAST', resync ? 'Story edited — re-syncing memory & moves…' : 'Story edited.');
    setTimeout(() => dispatch('SET_TOAST', null), 2600);
    if (resync && !state.guidedMode) {
      try {
        const scribeRes = await runMemoryScribe(state, {
          command: '[Player edited story text]',
          prose: text,
          needChoices: Boolean(isLatest),
          needImageTags: false,
          isEdit: true,
        });
        if (scribeRes) {
          applyScribeOutput(state, scribeRes, dispatch, { applyChoices: Boolean(isLatest) });
        }
      } catch { /* ignore */ }
    }
  };

  return (
    <div
      id="story-chronicle"
      ref={displayRef}
      onScroll={(e) => {
        if (activeTooltip) setActiveTooltip(null);
        handleScroll(e);
      }}
      className="narrative-display"
      role="log"
      aria-label="Story chronicle"
      aria-live={state.loading ? 'off' : 'polite'}
    >
      {state.history.length === 0 && (
        <div className="narrative-empty">
          {isGmMode ? (
            <>
              <p>You are the Game Master.</p>
              <p className="narrative-prompt">Edit the Story Writer&apos;s opening draft below or write your own scene to begin.</p>
            </>
          ) : (
            <>
              <p>Your adventure begins now.</p>
              <p className="narrative-prompt">Type a command to begin — explore, fight, talk, or use your wits. Type / for commands, Ctrl+H for hints.</p>
            </>
          )}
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
          <div ref={bindDay}>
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
            {/* Full-width scene illustration stage right above the story text */}
            {latestScene && latestSceneSrc && (
              <button
                type="button"
                className="narrative-scene-banner"
                onClick={() => dispatch('SET_MODAL', 'gallery')}
                title="Open scene art gallery"
              >
                <CrossfadeSceneImage src={latestSceneSrc} alt={latestScene.description || 'Scene illustration'} />
                <span className="narrative-scene-caption">
                  <strong>{latestScene.location || 'Current Scene'}</strong>
                  <small>Turn {latestScene.turn || '?'} · View art gallery ({state.sceneIllustrations.length})</small>
                </span>
              </button>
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
              return (
                <NarrativeEntryRow
                  key={entryKey}
                  entry={entry}
                  entryKey={entryKey}
                  isLastAction={isLastAction}
                  speaking={speakingKey === entryKey}
                  canFork={false}
                  showForkBtn={false}
                  isLoading={Boolean(state.loading)}
                  heroName={heroName}
                  inventory={state.inventory || []}
                  npcs={state.codex?.npcs || []}
                  locations={state.codex?.locations || []}
                  onSpeak={handleSpeak}
                  isPinned={entry.type === 'narration' && pinnedSet.has(String(entry.text || '').trim().slice(0, 220))}
                  onTogglePin={handleTogglePin}
                  onRegenerateAction={onRegenerateAction}
                  onEditAction={onEditAction}
                  origIndex={i}
                  isLatestNarration={entry.type === 'narration' && i === lastNarrationIndex}
                  onEditNarration={handleEditNarration}
                />
              );
            })}
          </div>
        );
      })()}

      {/* §3 Reading: In paged mode, keep streaming internal and show a crisp writing indicator until validated. */}
      {state.loading && (
        <div className="narrative-loading">
          <span className="loading-dots">{loadingMsg || 'Game Master is writing…'}</span>
        </div>
      )}

      {/* Streaming live preview isolated in its own leaf component (Scroll view preference only) */}
      <StreamingPreview
        stream={stream}
        readerMode={readerMode}
        inventory={state.inventory}
        npcs={state.codex?.npcs}
        locations={state.codex?.locations}
        bottomRef={bottomRef}
        isFollowing={isFollowing}
        scrolledUp={scrolledUp}
      />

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

      {vorpleNoun && (
        <VorplePopover
          noun={vorpleNoun}
          verbs={(() => {
            const legal = listLegalAffordances(state.sceneAffordances)
              .filter(a => String(a.label || '').toLowerCase().includes(String(vorpleNoun).toLowerCase()))
              .map(a => a.verb[0].toUpperCase() + a.verb.slice(1));
            return legal.length > 0 ? ['Inspect', ...legal.slice(0, 2)] : ['Inspect', 'Examine', 'Interact'];
          })()}
          onSelectVerb={(verb, noun, meta) => {
            if (meta?.readOnly) {
              window.dispatchEvent(new CustomEvent('arcane-inspect', { detail: { question: `Tell me about ${noun}` } }));
            } else {
              window.dispatchEvent(new CustomEvent('arcane-command', { detail: `${verb.toLowerCase()} ${noun}` }));
            }
          }}
          onClose={() => setVorpleNoun(null)}
        />
      )}
      <TooltipCodex tooltip={activeTooltip} />
      <div ref={bottomRef} />
    </div>
  );
}
