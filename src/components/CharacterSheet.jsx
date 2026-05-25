import { useGame } from '../context/GameContext';

export default function CharacterSheet() {
  const { state } = useGame();
  const c = state.character;
  const xpForNext = state.level * 100;
  const xpPct = Math.min(100, (state.xp / xpForNext) * 100);
  const hpPct = Math.max(0, (c.hp / c.maxHp) * 100);
  const stats = c.stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  return (
    <div className="char-sheet">
      <div className="char-header">
        <div className="char-name">{c.name}</div>
        <div className="char-subtitle">
          {[c.sex, c.race, c.class].filter(Boolean).join(' · ')} · Level {state.level}
        </div>
        {c.background && (
          <div className="char-background">{c.background}</div>
        )}
      </div>

      <div className="char-stat-block">
        <div className="char-stat-label"><span>HP</span><span>{c.hp}/{c.maxHp}</span></div>
        <div className="char-stat-bar">
          <div className="char-stat-fill hp" style={{ width: `${hpPct}%` }} />
        </div>
        <div className="char-stat-label"><span>XP</span><span>{state.xp}/{xpForNext}</span></div>
        <div className="char-stat-bar">
          <div className="char-stat-fill xp" style={{ width: `${xpPct}%` }} />
        </div>
      </div>

      <div className="attr-grid">
        <div className="attr-item"><span className="attr-name">STR</span><span className="attr-val">{stats.str}</span></div>
        <div className="attr-item"><span className="attr-name">DEX</span><span className="attr-val">{stats.dex}</span></div>
        <div className="attr-item"><span className="attr-name">CON</span><span className="attr-val">{stats.con}</span></div>
        <div className="attr-item"><span className="attr-name">INT</span><span className="attr-val">{stats.int}</span></div>
        <div className="attr-item"><span className="attr-name">WIS</span><span className="attr-val">{stats.wis}</span></div>
        <div className="attr-item"><span className="attr-name">CHA</span><span className="attr-val">{stats.cha}</span></div>
        <div className="attr-item"><span className="attr-name">Turn</span><span className="attr-val">{state.turn}</span></div>
      </div>

      <div className="char-location-row">
        <span className="char-loc-icon">📍</span>
        <span className="char-loc-name">{state.currentLocation}</span>
      </div>

      <div className="char-status-row">
        {c.status?.map((s, i) => (
          <span key={i} className="status-tag">{s}</span>
        ))}
        {(!c.status || c.status.length === 0) && <span className="status-none">No conditions</span>}
      </div>

      {state.equipment && Object.keys(state.equipment).length > 0 && (
        <div className="equip-mini">
          <div className="equip-mini-title">Equipment</div>
          {Object.entries(state.equipment).map(([slot, item]) => (
            <div key={slot} className="equip-mini-row">
              <span className="equip-mini-slot">{slot}</span>
              <span className="equip-mini-item">{item.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
