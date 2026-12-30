/**
 * Roadwarden Compact 5-Attitude Stance Pill (Volume 2, Frontier 6.1).
 * Single-button cycler next to the composer (Warm / Wry / Cool / Hard / Open)
 * with zero mobile overflow.
 */

import { ATTITUDE_ORDER, getAttitudeProfile } from '../../engine/world/society/stances.js';

export function AttitudePill({ value = 'distanced', onChange, disabled = false }) {
  const profile = getAttitudeProfile(value);

  const cycleAttitude = () => {
    const idx = ATTITUDE_ORDER.indexOf(profile.id);
    const next = ATTITUDE_ORDER[(idx + 1) % ATTITUDE_ORDER.length];
    onChange?.(next);
  };

  return (
    <button
      type="button"
      className="attitude-stance-pill"
      onClick={cycleAttitude}
      disabled={disabled}
      title={`Stance: ${profile.label} — ${profile.promptCue} (click to cycle)`}
      aria-label={`Conversational stance: ${profile.label}`}
      style={{
        padding: '0.28rem 0.52rem',
        borderRadius: '999px',
        border: '1px solid rgba(255,255,255,0.2)',
        background: 'rgba(255,255,255,0.06)',
        color: 'inherit',
        fontSize: '0.74rem',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {profile.shortLabel}
    </button>
  );
}
