/**
 * Sorcery! Timeline Bead Scrubber with Fate-Locked Ironman Toggle (Volume 2, Frontier 6.1).
 * Renders compact turn beads for non-destructive rewinding unless Ironman Fate-Lock is active.
 */

export function TimelineBeads({
  timeline = [],
  ironmanLocked = false,
  onToggleIronman,
  onRewindToTurn,
}) {
  if (!Array.isArray(timeline) || timeline.length === 0) return null;
  const visible = timeline.slice(-8);

  return (
    <div
      className="timeline-beads-bar"
      role="region"
      aria-label="Chronicle timeline beads"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.28rem 0.6rem',
        fontSize: '0.74rem',
        opacity: 0.88,
        flexWrap: 'wrap',
      }}
    >
      <span style={{ opacity: 0.72, fontWeight: 600 }}>Forks</span>
      {visible.map((entry, idx) => {
        const turnNum = entry?.turn ?? idx + 1;
        return (
          <button
            key={`bead-${turnNum}-${idx}`}
            type="button"
            disabled={ironmanLocked}
            onClick={() => !ironmanLocked && onRewindToTurn?.(turnNum)}
            title={ironmanLocked ? `Turn ${turnNum} (Fate-Locked)` : `Fork timeline from Turn ${turnNum}`}
            style={{
              padding: '0.12rem 0.42rem',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: ironmanLocked ? 'rgba(255,255,255,0.05)' : 'rgba(212,175,55,0.14)',
              color: 'inherit',
              cursor: ironmanLocked ? 'not-allowed' : 'pointer',
              fontSize: '0.72rem',
            }}
          >
            Fork T{turnNum}
          </button>
        );
      })}
      {onToggleIronman && (
        <button
          type="button"
          onClick={onToggleIronman}
          aria-pressed={ironmanLocked}
          title="Lock timeline beads (Ironman mode)"
          style={{
            marginLeft: 'auto',
            padding: '0.12rem 0.46rem',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.22)',
            background: ironmanLocked ? 'rgba(200,60,60,0.22)' : 'transparent',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: '0.7rem',
          }}
        >
          {ironmanLocked ? 'Fate-Locked' : 'Forks Open'}
        </button>
      )}
    </div>
  );
}
