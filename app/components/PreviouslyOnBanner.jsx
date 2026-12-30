/**
 * "Previously on..." skippable cold-open recap card on campaign resume.
 * Voiced via Kokoro/browser TTS when requested.
 */

import { useState } from 'react';
import { buildStructuredRecap } from '../../engine/core/turn-engine.js';
import { speakWithLocalOrBrowserTts } from '../../media/audio/tts-local.js';

export function PreviouslyOnBanner({ state }) {
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  if (dismissed || !state || (state.turn || 0) < 2) return null;

  const recap = buildStructuredRecap(state);
  const bullets = [
    `Day ${state.day || 1} in ${state.currentLocation || 'Aurelia Crossing'} (${state.weather || 'clear'}).`,
    recap?.summary || `Active thread: ${state.quests?.active?.[0]?.title || 'Exploring the frontier'}.`,
    (state.pinnedClues || []).length > 0 ? `Pinned lead: ${state.pinnedClues[state.pinnedClues.length - 1].text}` : null,
  ].filter(Boolean);

  return (
    <div
      className="previously-on-banner"
      role="region"
      aria-label="Previously on recap"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        padding: '0.28rem 0.65rem',
        margin: '0.2rem 0',
        borderRadius: '8px',
        border: '1px solid rgba(212,175,55,0.22)',
        background: 'rgba(20,22,30,0.65)',
        fontSize: '0.76rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        <strong>Previously on…</strong>
        <button type="button" className="btn-tiny" onClick={() => setExpanded(v => !v)}>
          {expanded ? 'Hide' : 'Recap'}
        </button>
        <button
          type="button"
          className="btn-tiny"
          onClick={() => speakWithLocalOrBrowserTts(bullets.join(' '))}
        >
          🔊 Voice
        </button>
        <button
          type="button"
          className="btn-tiny"
          style={{ marginLeft: 'auto' }}
          onClick={() => setDismissed(true)}
        >
          ✕
        </button>
      </div>
      {expanded && (
        <ul style={{ margin: 0, paddingLeft: '1.1rem', opacity: 0.88 }}>
          {bullets.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      )}
    </div>
  );
}
