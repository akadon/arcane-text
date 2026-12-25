import { useGame } from '../state/GameContext.jsx';
import { getRelationshipLabel } from '../../engine/world/relationships';

export default function HudCorner() {
  const { state } = useGame();

  const conditions = state.conditions || [];
  const npcMemory = state.npcMemory || {};
  const hostileNpcs = Object.entries(npcMemory)
    .filter(([, data]) => (data.relationship || 0) <= -5)
    .map(([name, data]) => ({ name, ...getRelationshipLabel(data.relationship) }));

  const char = state.character;
  const hpPct = char?.maxHp ? (char.hp / char.maxHp) * 100 : 100;
  const isWounded = hpPct <= 30;
  const isInjured = hpPct <= 50 && hpPct > 30;

  if (!isWounded && !isInjured && conditions.length === 0 && hostileNpcs.length === 0) {
    return null;
  }

  return (
    <div className="hud-corner">
      {isWounded && (
        <div className="hud-alert danger" title="Critically wounded">
          {'\u{1F480}'} Wounded
        </div>
      )}
      {isInjured && (
        <div className="hud-alert warn" title="Injured — consider resting">
          {'\u{2764}\u{FE0F}'} Injured
        </div>
      )}
      {conditions.filter(c => c.name !== 'healthy').slice(0, 3).map((c, i) => (
        <div key={i} className="hud-alert condition" title={`${c.name} — ${c.duration || 0} turns remaining`}>
          {'\u{1F321}'} {c.name}
        </div>
      ))}
      {hostileNpcs.slice(0, 2).map((npc, i) => (
        <div
          key={i}
          className="hud-alert hostile"
          style={{ borderLeftColor: npc.color }}
          title={`${npc.name}: ${npc.label}`}
        >
          {'\u{26A0}'} {npc.name}
        </div>
      ))}
    </div>
  );
}
