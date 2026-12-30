export default function HoverInfoCard({ info }) {
  if (!info || !info.rect) return null;

  const width = 290;
  const margin = 10;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const centerX = info.rect.left + info.rect.width / 2;
  const left = Math.max(margin, Math.min(vw - width - margin, Math.round(centerX - width / 2)));

  const placeBelow = info.preferBelow || info.rect.top < 170;
  const style = placeBelow
    ? { left, top: Math.min(vh - 140, Math.round(info.rect.bottom + 8)), width }
    : { left, bottom: Math.max(margin, Math.round(vh - info.rect.top + 8)), width };

  return (
    <div className="hover-info-card" style={style} role="tooltip">
      <div className="hover-info-head">
        <strong>{info.title}</strong>
        {info.badge && <span className="hover-info-badge">{info.badge}</span>}
      </div>
      {info.subtitle && <div className="hover-info-sub">{info.subtitle}</div>}
      {info.body && <p className="hover-info-body">{info.body}</p>}
      {info.example && <p className="hover-info-example"><em>Example:</em> {info.example}</p>}
      {Array.isArray(info.items) && info.items.length > 0 && (
        <ul className="hover-info-list">
          {info.items.map((item) => (
            <li key={item.label} className={item.active ? 'active' : undefined}>
              <b>{item.label}</b> — {item.text}
            </li>
          ))}
        </ul>
      )}
      {info.footer && <div className="hover-info-foot">{info.footer}</div>}
    </div>
  );
}
