import { useEffect } from 'react';
import { inferWeaponMastery } from '../../engine/rules/srd52.js';

export default function TooltipCodex({ tooltip, pinned, onTogglePin, onClose }) {
  useEffect(() => {
    if (!tooltip) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if ((e.key === 't' || e.key === 'T') && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        onTogglePin?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tooltip, onClose, onTogglePin]);

  if (!tooltip) return null;
  const mastery = tooltip.type === 'item' ? inferWeaponMastery(tooltip.data) : null;
  const revealedCurse = tooltip.type === 'item' && tooltip.data?.curse?.revealed && !tooltip.data?.curse?.removed
    ? tooltip.data.curse
    : null;

  return (
    <div className={`tooltip-codex-card ${pinned ? 'pinned' : ''}`} role="dialog" aria-label={tooltip.text}>
      <div className="tooltip-codex-head">
        <strong>{tooltip.text}</strong>
        <span className="tooltip-codex-kind">{tooltip.type}</span>
        <button type="button" className="btn-tiny" onClick={onTogglePin} title="Pin tooltip (T)">
          {pinned ? '📌 Pinned' : 'Pin (T)'}
        </button>
        <button type="button" className="btn-tiny" onClick={onClose} aria-label="Close tooltip">×</button>
      </div>
      <p className="tooltip-codex-body">
        {tooltip.data?.description || tooltip.data?.summary || 'Recorded in your campaign chronicle.'}
      </p>
      {mastery && (
        <div className="tooltip-codex-meta">
          <strong>Mastery · {mastery.name}:</strong> {mastery.summary}
        </div>
      )}
      {revealedCurse && (
        <div className="tooltip-codex-curse">
          <strong>Curse · {revealedCurse.name}:</strong> {revealedCurse.warning || 'Bound to the wearer.'}
        </div>
      )}
    </div>
  );
}
