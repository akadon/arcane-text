import { useGame } from '../context/GameContext';
import { getEnemyNextIntent } from '../services/tactical-open';

export default function CombatBanner({ onAction, disabled }) {
  const { state } = useGame();
  const combat = state.combat;
  if (!combat?.active) return null;

  const activeEnemies = (combat.enemies || []).filter(e => !e.defeated && e.hp > 0);
  const trait = combat.threatTrait;
  const stage = combat.threatStage || 0;
  const maxStage = trait?.stages?.length || 0;
  const round = combat.round || 1;
  const escalation = Math.min(6, combat.escalation ?? Math.max(0, round - 1));
  const strain = state.strain || { body: 0, mind: 0, hex: 0, standing: 0 };

  return (
    <div className="combat-banner" role="region" aria-label="Active encounter">
      <div className="combat-banner-top">
        <div className="combat-banner-title">
          <span className="combat-banner-dot" />
          <strong>Active Encounter · Round {round}</strong>
          <span className="combat-escalation-die" title="13th Age Escalation Die: adds directly to attacks and grows each round">
            🎲 Escalation +{escalation}
          </span>
          <small>Open &amp; creative — fight, trick, bargain, or play with the threat</small>
        </div>
        {trait && maxStage > 0 && (
          <div className="combat-threat-meter" title={trait.intent}>
            <span>{trait.name}</span>
            <div className="combat-threat-pips">
              {Array.from({ length: maxStage }, (_, idx) => (
                <i key={idx} className={idx < stage ? 'filled' : ''} />
              ))}
            </div>
            <small>{stage}/{maxStage}</small>
          </div>
        )}
      </div>

      {activeEnemies.length > 0 && (
        <div className="combat-banner-foes">
          {activeEnemies.map((enemy) => {
            const pct = Math.max(0, Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100));
            const nextIntent = enemy.nextIntentObj || getEnemyNextIntent(enemy, round, trait);
            return (
              <div key={enemy.id || enemy.name} className="combat-foe-chip">
                <div className="combat-foe-head">
                  <b>{enemy.name}</b>
                  <span>HP {enemy.hp}/{enemy.maxHp} · AC {enemy.ac || 12}</span>
                </div>
                <div className="combat-foe-bar"><i style={{ width: `${pct}%` }} /></div>
                <div className="combat-foe-intent-row">
                  <span className="combat-intent-badge">
                    {nextIntent.icon} Next: {nextIntent.label}{nextIntent.dc ? ` (DC ${nextIntent.dc})` : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="combat-strain-strip">
        <span>Strain</span>
        <small>Body {strain.body}/6</small>
        <small>Mind {strain.mind}/6</small>
        <small>Hex {strain.hex}/6</small>
        <small>Standing {strain.standing}/6</small>
      </div>

      <div className="combat-banner-quick">
        <button type="button" className="combat-quick-btn" disabled={disabled} onClick={() => onAction('strike the foe directly')}>
          ⚔ Strike
        </button>
        <button type="button" className="combat-quick-btn" disabled={disabled} onClick={() => onAction('improvise with the environment or turn their trick around')}>
          🎭 Improvise
        </button>
        <button type="button" className="combat-quick-btn" disabled={disabled} onClick={() => onAction('parley, tease, or strike a bold bargain with the foe')}>
          💬 Parley
        </button>
        <button type="button" className="combat-quick-btn" disabled={disabled} onClick={() => onAction('disengage and break away cleanly from this encounter')}>
          🏃 Disengage
        </button>
        {trait && (
          <button type="button" className="combat-quick-btn accent" disabled={disabled} onClick={() => onAction(`lean into ${trait.name} and see how you can turn the change to your advantage`)}>
            🐾 Play with {trait.name}
          </button>
        )}
      </div>
    </div>
  );
}
