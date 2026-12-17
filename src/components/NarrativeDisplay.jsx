import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { speakNarration, stopSpeaking, isTtsSupported } from '../services/media';

// Inline clickable reference parser
function parseTextForReferences(text, inventory, codexNpcs, codexLocations) {
  if (!text || text.length < 3) return [{ type: 'text', text }];
  const segments = [];
  let remaining = text;

  // Build searchable references
  const refs = [];
  for (const item of (inventory || [])) {
    if (item.name && item.name.length > 3) refs.push({ text: item.name, type: 'item', data: item });
  }
  for (const npc of (codexNpcs || [])) {
    if (npc.name && npc.name.length > 2) refs.push({ text: npc.name, type: 'npc', data: npc });
  }
  for (const loc of (codexLocations || [])) {
    if (loc.name && loc.name.length > 3) refs.push({ text: loc.name, type: 'location', data: loc });
  }

  // Sort by length descending to match longest first
  refs.sort((a, b) => b.text.length - a.text.length);

  while (remaining.length > 0) {
    let earliestMatch = null;
    let earliestIdx = Infinity;

    for (const ref of refs) {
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

export default function NarrativeDisplay({ onRegenerateAction, onEditAction, streamingText }) {
  const { state, dispatch } = useGame();
  const displayRef = useRef(null);
  const bottomRef = useRef(null);
  const dayRefs = useRef({});
  const [msgIdx, setMsgIdx] = useState(0);
  const [viewDay, setViewDay] = useState(-1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [scrolledUp, setScrolledUp] = useState(false);

  const days = useMemo(() => {
    const groups = [];
    let current = [];
    let num = 1;

    for (const entry of state.history) {
      if (isDayBreak(entry) && current.length > 0) {
        groups.push({ day: num, entries: current });
        current = [];
        num++;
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
  const lastActionIndex = activeDay.entries.reduce((acc, entry, index) => (entry.type === 'action' ? index : acc), -1);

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
    if (isFollowing && !scrolledUp) {
      const behavior = streamingText ? 'auto' : 'smooth';
      bottomRef.current?.scrollIntoView({ behavior });
    }
  }, [state.history, isFollowing, streamingText, scrolledUp]);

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

  const handleSpeak = useCallback((text) => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    speakNarration(text);
    setIsSpeaking(true);
    const check = setInterval(() => {
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        setIsSpeaking(false);
        clearInterval(check);
      }
    }, 200);
  }, [isSpeaking]);

  return (
    <div
      ref={displayRef}
      onScroll={handleScroll}
      className="narrative-display"
      role="log"
      aria-label="Story narrative"
      aria-live="polite"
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

      {/* Active day entries */}
      <div ref={el => { dayRefs.current[activeDayIdx] = el; }}>
        {activeDay.entries.map((entry, i) => {
          const isLastAction = entry.type === 'action' &&
            isFollowing &&
            i === lastActionIndex &&
            activeDayIdx === lastDay;

          const paragraphs = entry.type === 'narration'
            ? String(entry.text || '').split(/\n+/).map(p => p.trim()).filter(Boolean)
            : null;

          const renderParagraph = (paraText, pIdx) => {
            const segments = parseTextForReferences(paraText, state.inventory || [], state.codex?.npcs || [], state.codex?.locations || []);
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

          return (
            <div key={`${activeDayIdx}-${i}`} className={`narrative-entry ${entry.type}`}>
              {entry.type === 'action' && <span className="entry-prefix">&gt; </span>}
              {entry.type === 'system' && <span className="entry-prefix">✦ </span>}
              <div className="entry-text">
                {paragraphs ? paragraphs.map((p, pIdx) => renderParagraph(p, pIdx)) : cleanActionText}
              </div>
              {entry.type === 'narration' && isTtsSupported() && (
                <button
                  className="narrative-tts-btn"
                  onClick={() => handleSpeak(entry.text)}
                  title={isSpeaking ? 'Stop speaking' : 'Read aloud'}
                  aria-label={isSpeaking ? 'Stop speaking' : 'Read aloud'}
                >
                  {isSpeaking ? '■' : '🔊'}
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
        })}
      </div>

      {state.loading && !streamingText && (
        <div className="narrative-loading">
          <span className="loading-dots">{loadingMsg}</span>
        </div>
      )}

      {/* Streaming text with blinking cursor */}
      {streamingText && (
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
      {isFollowing && (state.sceneIllustrations?.length || 0) > 0 && (() => {
        const latest = state.sceneIllustrations[state.sceneIllustrations.length - 1];
        if (!latest?.url) return null;
        return (
          <button
            className="narrative-scene-banner"
            onClick={() => dispatch('SET_MODAL', 'gallery')}
            title="Open scene art gallery"
          >
            <img src={latest.url} alt={latest.description || 'Scene illustration'} />
            <span className="narrative-scene-caption">
              <strong>{latest.location || 'Current Scene'}</strong>
              <small>Turn {latest.turn || '?'} · View art gallery ({state.sceneIllustrations.length})</small>
            </span>
          </button>
        );
      })()}

      {/* End-of-day marker for current day */}
      {isFollowing && activeDay.entries.length > 0 && (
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
