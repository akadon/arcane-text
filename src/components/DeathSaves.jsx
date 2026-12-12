import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { rollD20, rollSkillCheck } from '../services/dice-engine';
import { effectiveCharacter, skillBonus } from '../services/equipment';

function Pips({ filled, total, kind }) {
  return (
    <span className={`death-pips ${kind}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`death-pip ${i < filled ? 'filled' : ''}`} />
      ))}
    </span>
  );
}

export default function DeathSaves() {
  const { state, dispatch } = useGame();
  const [result, setResult] = useState(null);
  const ds = state.deathSaves || { successes: 0, failures: 0, stable: false };
  const active = (state.character?.hp || 0) <= 0 && !ds.stable;
  if (!active || state.activeModal === 'save') return null;

  const dead = ds.failures >= 3;
  const potion = (state.inventory || []).find(item =>
    item.effects?.some(effect => effect.kind === 'healing') || item.stats?.healing > 0
  );

  const rollDeathSave = () => {
    const roll = rollD20();
    let text;
    if (roll.natural === 20) {
      dispatch('UPDATE_CHARACTER', { hp: 1 });
      dispatch('RESET_DEATH_SAVES');
      dispatch('REMOVE_CONDITION', 'unconscious');
      text = 'Natural 20! You regain 1 hit point and return to consciousness.';
    } else if (roll.natural === 1) {
      dispatch('ADD_DEATH_SAVE', { success: false });
      dispatch('ADD_DEATH_SAVE', { success: false });
      text = 'Natural 1 — two death save failures.';
    } else {
      const success = roll.total >= 10;
      dispatch('ADD_DEATH_SAVE', { success });
      const successes = ds.successes + (success ? 1 : 0);
      const failures = ds.failures + (success ? 0 : 1);
      text = `${roll.total} — ${success ? 'success' : 'failure'}.`;
      if (success && successes >= 3) {
        dispatch('STABILIZE_CHARACTER');
        text += ' Three successes: you stabilize at 1 hit point.';
      } else if (!success && failures >= 3) {
        text += ' Three failures: you have died.';
      }
    }
    dispatch('ADD_SYSTEM', { text: `Death save: ${text}` });
    setResult({ roll, text });
  };

  const stabilize = () => {
    const roll = rollSkillCheck({
      character: effectiveCharacter(state),
      skill: 'medicine',
      dc: 10,
      bonus: skillBonus(state, 'medicine'),
      proficiencyBonus: state.proficiencyBonus,
      skillProficiencies: state.skillProficiencies,
      skillExpertise: state.skillExpertise,
    });
    if (roll.success) {
      dispatch('STABILIZE_CHARACTER');
      dispatch('ADD_SYSTEM', { text: `Medicine ${roll.total} vs DC 10: you stabilize the wounded body at 1 HP.` });
      setResult({ roll, text: 'Stabilized.' });
    } else {
      dispatch('ADD_SYSTEM', { text: `Medicine ${roll.total} vs DC 10: you cannot stop the bleeding.` });
      setResult({ roll, text: 'Stabilization failed.' });
    }
  };

  const usePotion = () => {
    if (!potion) return;
    window.dispatchEvent(new CustomEvent('arcane-use-item', { detail: { itemId: potion.id } }));
  };

  return (
    <>
      <div className="modal-overlay death-overlay" />
      <div className={`death-modal ${dead ? 'dead' : ''}`} role="dialog" aria-modal="true" aria-label="Death saving throws">
        <div className="death-icon">{dead ? '💀' : '🩸'}</div>
        <h2>{dead ? 'You Have Died' : 'Death Saving Throws'}</h2>
        {dead ? (
          <p className="death-text">The story of {state.character?.name || 'your adventurer'} ends here — unless a save says otherwise.</p>
        ) : (
          <p className="death-text">You are at 0 hit points. Roll a d20 each turn: 10 or higher succeeds, three successes stabilize you, three failures end your story.</p>
        )}

        <div className="death-trackers">
          <div>
            <span className="death-tracker-label">Successes</span>
            <Pips filled={ds.successes} total={3} kind="success" />
          </div>
          <div>
            <span className="death-tracker-label">Failures</span>
            <Pips filled={ds.failures} total={3} kind="failure" />
          </div>
        </div>

        {result && (
          <div className={`death-result ${result.roll?.success === false || /died|failure/i.test(result.text) ? 'failure' : 'success'}`}>
            <span className="death-result-roll">d20: {result.roll?.natural ?? result.roll?.total ?? '—'}</span>
            <span>{result.text}</span>
          </div>
        )}

        {!dead && (
          <>
            <button className="btn-primary death-roll-btn" onClick={rollDeathSave}>Roll Death Save</button>
            <div className="death-secondary">
              <button className="btn-ghost" onClick={stabilize} disabled={!state.character?.stats}>Stabilize (DC 10 Medicine)</button>
              <button className="btn-ghost" onClick={usePotion} disabled={!potion}>
                {potion ? `Use ${potion.name}` : 'No healing item'}
              </button>
            </div>
          </>
        )}

        {dead && (
          <div className="death-secondary">
            <button className="btn-primary" onClick={() => dispatch('SET_MODAL', 'save')}>Load Save</button>
            <button className="btn-ghost" onClick={() => window.location.reload()}>Return to Title</button>
          </div>
        )}
      </div>
    </>
  );
}
