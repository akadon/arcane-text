import { useMemo, useState } from 'react';
import { useGame } from '../context/GameContext';
import { fallbackActionChoices, getChoiceOddsLabel } from '../services/action-choices';
import { derivePositionAndEffect } from '../services/tactical-open';

function latestNarration(history) {
  const entry = [...(history || [])].reverse().find(item => item?.type === 'narration');
  return entry?.text || '';
}

function validChoices(choices) {
  if (!Array.isArray(choices) || choices.length !== 3) return null;
  const seenCommands = new Set();
  const seenChecks = new Set();
  for (const choice of choices) {
    if (!choice?.label || !choice?.command) return null;
    if (seenCommands.has(choice.command)) return null;
    if (choice.check && seenChecks.has(choice.check)) return null;
    seenCommands.add(choice.command);
    if (choice.check) seenChecks.add(choice.check);
  }
  return choices;
}

export default function ActionChoices({ onChoose, disabled, rollDetails, onIntent, modelWaking, bargainArmed: controlledBargain, onToggleBargain }) {
  const { state, dispatch } = useGame();
  const [localBargain, setLocalBargain] = useState(false);
  const bargainArmed = controlledBargain !== undefined ? Boolean(controlledBargain) : localBargain;
  const toggleBargain = () => {
    if (onToggleBargain) onToggleBargain();
    if (controlledBargain === undefined) setLocalBargain(v => !v);
  };

  const choices = useMemo(() => {
    return validChoices(state.actionChoices)
      || fallbackActionChoices(state, latestNarration(state.history), state.actionChoices || []);
  }, [state]);

  const spark = state.fate?.spark ?? 1;
  const dread = state.fate?.dread ?? 0;

  const roll = Number(rollDetails?.roll);
  const modifier = Number(rollDetails?.modifier);
  const hasRoll = rollDetails && Number.isFinite(roll) && Number.isFinite(modifier);
  const total = hasRoll ? roll + modifier : null;
  const dc = Number(rollDetails?.dc);
  const result = rollDetails?.result || (rollDetails?.success === true ? 'success' : rollDetails?.success === false ? 'failure' : '');

  const handleChoose = (choice) => {
    if (bargainArmed) {
      if (controlledBargain === undefined) setLocalBargain(false);
      else if (onToggleBargain) onToggleBargain(false);
      onChoose(choice.command, { bargain: true });
    } else {
      onChoose(choice.command);
    }
  };

  const spendSparkPush = () => {
    if (spark <= 0 || disabled) return;
    dispatch('ADJUST_SPARK', -1);
    dispatch('ADD_SYSTEM', { text: '⚡ Spent 1 Fate Spark — turning hesitation into decisive leverage (+2 on your next check or Great Effect)!' });
    dispatch('SET_FLAG', { key: 'spark_empowers_next', value: true });
  };

  return (
    <div className="action-choices" aria-label="Suggested actions">
      <div className="action-choices-head">
        <span>Choose a path forward</span>
        <div className="action-fate-bar">
          <button
            type="button"
            className={`fate-spark-pill ${spark > 0 ? 'ready' : ''}`}
            disabled={spark <= 0 || disabled}
            onClick={spendSparkPush}
            title="Fate Spark (0–3): Spend to empower your next action (+2 & upgraded effect)"
          >
            ⚡ Spark {spark}/3
          </button>
          {state.flags?.spark_empowers_next && (
            <span className="fate-spark-pill ready" title="Your next skill check gets +2 leverage">⚡ Empowered (+2)</span>
          )}
          <span className="fate-dread-pill" title="Director Dread (0–5): Grows on critical setbacks and fuels ambushes">
            💀 Dread {dread}/5
          </span>
          <button
            type="button"
            className={`fate-bargain-toggle ${bargainArmed ? 'armed' : ''}`}
            disabled={disabled}
            onClick={() => toggleBargain()}
            title="Devil's Bargain: Accept a clock/strain cost on your next pick for Roll Advantage"
          >
            🎭 {bargainArmed ? 'Bargain Armed' : 'Bargain'}
          </button>
        </div>
        <small>{modelWaking ? 'Game Master waking…' : 'press 1–3 or type anything below'}</small>
      </div>
      {rollDetails && (
        <div className="action-choice-roll" role="status">
          <span className="roll-check-label">{String(rollDetails.check || 'Check')}</span>
          {hasRoll && (
            <span className="roll-math">
              d20({roll}) {modifier >= 0 ? `+ ${modifier}` : `- ${Math.abs(modifier)}`} = {total}{Number.isFinite(dc) ? ` vs DC ${dc}` : ''}
            </span>
          )}
          {result && <span className={`roll-outcome ${result}`}>{String(result).toUpperCase()}</span>}
        </div>
      )}
      <div className="action-choice-grid">
        {choices.map((choice, idx) => {
          const odds = getChoiceOddsLabel(choice, state);
          const posEff = derivePositionAndEffect(choice.command, state);
          return (
            <button
              key={choice.command}
              className="action-choice"
              disabled={disabled}
              onPointerEnter={onIntent}
              onFocus={onIntent}
              onClick={() => handleChoose(choice)}
              title={`${choice.command} (${posEff.position} · ${posEff.effect})`}
            >
              <span className="action-choice-icon">{choice.icon}</span>
              <span className="action-choice-text">
                <span>{choice.label}</span>
                <small>
                  {odds || 'Free'} · <em className={`pos-${posEff.position}`}>{posEff.position}</em>
                </small>
              </span>
              <kbd className="action-choice-key">{idx + 1}</kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
}
