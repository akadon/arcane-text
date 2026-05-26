import { useGame } from '../context/GameContext';

const timeIcons = { morning: '\u{1F305}', afternoon: '\u{2600}', evening: '\u{1F306}', night: '\u{1F319}' };
const weatherIcons = { clear: '\u{2600}', rain: '\u{1F327}', storm: '\u{26C8}', fog: '\u{1F32B}', snow: '\u{2744}', overcast: '\u{2601}' };

export default function StatusFooter({ onClick }) {
  const { state } = useGame();
  const c = state.character;
  const hpPct = Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100));
  const hpClass = hpPct > 50 ? 'good' : hpPct > 30 ? 'warn' : 'danger';
  const timeIcon = timeIcons[state.timeOfDay] || '\u{1F305}';
  const weatherIcon = weatherIcons[state.weather] || '\u{2600}';
  const loc = state.currentLocation || 'Unknown';
  const truncatedLoc = loc.length > 24 ? loc.slice(0, 22) + '…' : loc;
  const res = state.resources || {};
  const conditions = state.conditions || [];
  const ds = state.deathSaves || {};

  return (
    <div className="status-footer" onClick={onClick} title="Click for character sheet (C)">
      <span className="footer-segment">
        {'❤'} <span className={`footer-hp ${hpClass}`}>{c.hp}/{c.maxHp}</span>
      </span>
      <span className="footer-sep">·</span>
      <span className="footer-segment">
        {'⭐'} Lv{state.level}
      </span>
      <span className="footer-sep">·</span>
      <span className="footer-segment">
        {'\u{1F4C5}'} Day {state.day}
      </span>
      <span className="footer-sep">·</span>
      <span className="footer-segment">
        {timeIcon} {state.timeOfDay}
      </span>
      <span className="footer-sep">·</span>
      <span className="footer-segment">
        {weatherIcon} {state.weather || 'clear'}
      </span>
      <span className="footer-sep">·</span>
      <span className="footer-segment" title={`Rations: ${res.rations} | Torches: ${res.torches} | Gold: ${res.gold} | Ammo: ${res.ammo}`}>
        {'\u{1F4B0}'} {res.gold || 0}
      </span>
      {conditions.length > 0 && (
        <>
          <span className="footer-sep">·</span>
          <span className="footer-segment footer-conditions" title={conditions.map(c => c.name).join(', ')}>
            {'\u{1F321}'} {conditions.length}
          </span>
        </>
      )}
      {(ds.failures > 0 || ds.successes > 0) && (
        <>
          <span className="footer-sep">·</span>
          <span className="footer-segment footer-death-saves" title={`Death saves: ${ds.successes}/3 successes, ${ds.failures}/3 failures`}>
            {'\u{1F480}'} {ds.successes}/{ds.failures}
          </span>
        </>
      )}
      <span className="footer-sep">·</span>
      <span className="footer-segment">
        {'\u{1F4CD}'} <span className="footer-location">{truncatedLoc}</span>
      </span>
    </div>
  );
}
