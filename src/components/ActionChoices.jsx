import { useMemo } from 'react';
import { useGame } from '../context/GameContext';
import { fallbackActionChoices, getChoiceOddsLabel } from '../services/action-choices';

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

export default function ActionChoices({ onChoose, disabled, rollDetails, onIntent, modelWaking }) {
  const { state } = useGame();

  const choices = useMemo(() => {
    return validChoices(state.actionChoices)
      || fallbackActionChoices(state, latestNarration(state.history), state.actionChoices || []);
  }, [state]);

  const roll = Number(rollDetails?.roll);
  const modifier = Number(rollDetails?.modifier);
  const hasRoll = rollDetails && Number.isFinite(roll) && Number.isFinite(modifier);
  const total = hasRoll ? roll + modifier : null;
  const dc = Number(rollDetails?.dc);
  const result = rollDetails?.result || (rollDetails?.success === true ? 'success' : rollDetails?.success === false ? 'failure' : '');

  return (
    <div className="action-choices" aria-label="Suggested actions">
      <div className="action-choices-head">
        <span>Choose a path forward</span>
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
          return (
            <button
              key={choice.command}
              className="action-choice"
              disabled={disabled}
              onPointerEnter={onIntent}
              onFocus={onIntent}
              onClick={() => onChoose(choice.command)}
              title={odds ? `${choice.command} (${odds})` : choice.command}
            >
              <span className="action-choice-icon">{choice.icon}</span>
              <span className="action-choice-text">
                <span>{choice.label}</span>
                {odds && <small>{odds}</small>}
              </span>
              <kbd className="action-choice-key">{idx + 1}</kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
}
