import { inferWeaponMastery } from '../../engine/rules/srd52.js';

export default function TooltipCodex({ tooltip }) {
  if (!tooltip) return null;

  const mastery = tooltip.type === 'item' ? inferWeaponMastery(tooltip.data) : null;
  const revealedCurse = tooltip.type === 'item' && tooltip.data?.curse?.revealed && !tooltip.data?.curse?.removed
    ? tooltip.data.curse
    : null;

  const width = 300;
  const margin = 10;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  let style;
  if (tooltip.rect) {
    const centerX = tooltip.rect.left + tooltip.rect.width / 2;
    const left = Math.max(margin, Math.min(vw - width - margin, Math.round(centerX - width / 2)));
    const placeBelow = tooltip.rect.top < 160;
    style = placeBelow
      ? { left, top: Math.min(vh - 140, Math.round(tooltip.rect.bottom + 8)), width }
      : { left, bottom: Math.max(margin, Math.round(vh - tooltip.rect.top + 8)), width };
  }

  return (
    <div className="tooltip-codex-card" style={style} role="tooltip">
      <div className="tooltip-codex-head">
        <strong>{tooltip.text}</strong>
        <span className="tooltip-codex-kind">{tooltip.type}</span>
      </div>
      <p className="tooltip-codex-body">
        {tooltip.data?.species ? `${tooltip.data.species} — ` : ''}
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
      <div className="hover-info-foot">Click to inspect or flesh out canon</div>
    </div>
  );
}
