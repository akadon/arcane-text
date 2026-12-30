import { useGame } from '../state/GameContext.jsx';
import { getEnemyNextIntent } from '../../engine/rules/tactical-open';
import { buildActionSpec } from '../../engine/world/action-spec';
import { summarizeZoneChemistry } from '../../engine/rules/zone-chemistry';
import CombatStrip from './CombatStrip.jsx';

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
  const chemSummary = summarizeZoneChemistry(state.zoneChemistry);
  const nearSurface = state.zoneChemistry?.near?.surface || null;
  const chemExploit = nearSurface === 'oil' || nearSurface === 'poison' || nearSurface === 'fey_pollen'
    ? { label: `🔥 Ignite ${nearSurface}`, command: `ignite the ${nearSurface} surface under the enemy with fire`, check: 'arcana' }
    : nearSurface === 'water' || nearSurface === 'blood'
      ? { label: `⚡ Shock ${nearSurface}`, command: `channel electric shock through the ${nearSurface} surface`, check: 'arcana' }
      : null;

  const sendCombatSpec = (rawSpec, idx) => {
    const spec = buildActionSpec(rawSpec, state, idx);
    onAction(spec.command, { actionSpec: spec });
  };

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

      <CombatStrip
        combat={combat}
        location={state.currentLocation}
        zoneChemistry={state.zoneChemistry}
        intensityPhase={state.intensityDirector?.phase}
        reactor={state.locationEnvironment === 'scifi' ? state.reactor : null}
        disabled={disabled}
        onCleanFlee={() => onAction('/clean flee')}
        onStartChase={() => onAction('/chase')}
        onOvercharge={() => onAction('/overcharge')}
        onStabilize={() => onAction('/stabilize')}
      />
      {activeEnemies.length > 0 && (
        <div className="combat-banner-foes">
          {activeEnemies.map((enemy) => {
            const pct = Math.max(0, Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100));
            const nextIntent = enemy.nextIntentObj || getEnemyNextIntent(enemy, round, trait);
            return (
              <div key={enemy.id || enemy.name} className="combat-foe-chip">
                <div className="combat-foe-head">
                  <b>
                    {enemy.name}
                    {enemy.morale && enemy.morale !== 'steady' && (
                      <em className="combat-morale-tag"> · {enemy.morale}</em>
                    )}
                  </b>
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

      {chemSummary && (
        <div className="combat-chem-strip" role="note">
          <span>⚗ Surfaces: {chemSummary}</span>
          {chemExploit && (
            <button
              type="button"
              className="btn-tiny"
              disabled={disabled}
              onClick={() => sendCombatSpec(chemExploit, 10)}
            >
              {chemExploit.label}
            </button>
          )}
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
        <button
          type="button"
          className="combat-quick-btn"
          disabled={disabled}
          onClick={() => sendCombatSpec({ label: 'Strike', command: 'strike the foe directly', check: 'attack' }, 0)}
        >
          ⚔ Strike
        </button>
        <button
          type="button"
          className="combat-quick-btn"
          disabled={disabled}
          onClick={() => sendCombatSpec({ label: 'Improvise', command: 'improvise with the environment or turn their trick around', check: 'sleight_of_hand' }, 1)}
        >
          🎭 Improvise
        </button>
        <button
          type="button"
          className="combat-quick-btn"
          disabled={disabled}
          onClick={() => sendCombatSpec({ label: 'Parley', command: 'parley, tease, or strike a bold bargain with the foe', check: 'persuasion' }, 2)}
        >
          💬 Parley
        </button>
        <button
          type="button"
          className="combat-quick-btn"
          disabled={disabled}
          onClick={() => sendCombatSpec({ label: 'Disengage', command: 'disengage and break away cleanly from this encounter', check: 'acrobatics' }, 3)}
        >
          🏃 Disengage
        </button>
        {trait && (
          <button
            type="button"
            className="combat-quick-btn accent"
            disabled={disabled}
            onClick={() => sendCombatSpec({ label: `Play with ${trait.name}`, command: `lean into ${trait.name} and see how you can turn the change to your advantage`, check: 'survival' }, 4)}
          >
            🐾 Play with {trait.name}
          </button>
        )}
      </div>
    </div>
  );
}
