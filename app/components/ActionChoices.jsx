import { useMemo, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { fallbackActionChoices, getChoiceOddsLabel } from '../../engine/world/action-choices';
import { buildActionSpec } from '../../engine/world/action-spec';
import { derivePositionAndEffect } from '../../engine/rules/tactical-open';

function latestNarration(history) {
  const entry = [...(history || [])].reverse().find(item => item?.type === 'narration');
  return entry?.text || '';
}

export default function ActionChoices({
  onChoose,
  disabled,
  rollDetails,
  bargainArmed: controlledBargain,
  onToggleBargain,
  stagedAction = null,
  setStagedAction = null,
  viewingHistoricalPage = false,
  onJumpToLatest,
}) {
  const { state, dispatch } = useGame();
  const [localBargain, setLocalBargain] = useState(false);
  const bargainArmed = controlledBargain !== undefined ? Boolean(controlledBargain) : localBargain;
  const toggleBargain = () => {
    if (onToggleBargain) onToggleBargain();
    if (controlledBargain === undefined) setLocalBargain(v => !v);
  };

  const choices = useMemo(() => {
    const raw = state.actionChoices?.length === 3 ? state.actionChoices
      : fallbackActionChoices(state, latestNarration(state.history), state.actionChoices || []);
    return raw.map((choice, idx) => (choice?.id && choice?.oddsLabel ? choice : buildActionSpec(choice, state, idx)));
  }, [state]);

  const spark = state.fate?.spark ?? 1;
  const dread = state.fate?.dread ?? 0;

  const roll = Number(rollDetails?.roll);
  const modifier = Number(rollDetails?.modifier);
  const hasRoll = rollDetails && Number.isFinite(roll) && Number.isFinite(modifier);
  const total = hasRoll ? roll + modifier : null;
  const dc = Number(rollDetails?.dc);
  const result = rollDetails?.result || (rollDetails?.success === true ? 'success' : rollDetails?.success === false ? 'failure' : '');

  const handleChoose = (choice, idx) => {
    if (viewingHistoricalPage) return;
    const opts = {
      fromChoice: true,
      actionId: choice.id,
      actionSpec: choice,
      ...(bargainArmed ? { bargain: true } : {}),
    };
    const isAlreadyStaged = stagedAction?.kind === 'choice' && stagedAction.index === idx;
    if (setStagedAction && !isAlreadyStaged) {
      const odds = choice.oddsLabel || getChoiceOddsLabel(choice, state) || 'Free';
      setStagedAction({
        kind: 'choice',
        index: idx,
        label: choice.label,
        command: choice.command,
        skill: choice.skill || choice.check || '',
        dc: choice.dc || null,
        odds,
        options: opts,
      });
      window.dispatchEvent(new CustomEvent('arcane-focus-composer'));
      return;
    }
    if (setStagedAction) setStagedAction(null);
    if (bargainArmed) {
      if (controlledBargain === undefined) setLocalBargain(false);
      else if (onToggleBargain) onToggleBargain(false);
    }
    onChoose(choice.command, opts);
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
        <span>Your move</span>
        <details className="fate-tools">
          <summary>Dice options</summary>
        <div className="action-fate-bar">
          <button
            type="button"
            className={`fate-spark-pill ${spark > 0 ? 'ready' : ''}`}
            disabled={spark <= 0 || disabled}
            onClick={spendSparkPush}
            title="Fate Spark (0–3): Spend to empower your next action (+2 & upgraded effect)"
          >
            Spark {spark}/3
          </button>
          {state.flags?.spark_empowers_next && (
            <span className="fate-spark-pill ready" title="Your next skill check gets +2 leverage">⚡ Empowered (+2)</span>
          )}
          <span className="fate-dread-pill" title="Director Dread (0–5): Grows on critical setbacks and fuels ambushes">
            Dread {dread}/5
          </span>
          <button
            type="button"
            className={`fate-bargain-toggle ${bargainArmed ? 'armed' : ''}`}
            disabled={disabled}
            onClick={() => toggleBargain()}
            title="Devil's Bargain: Accept a clock/strain cost on your next pick for Roll Advantage"
          >
            {bargainArmed ? 'Bargain Armed' : 'Bargain'}
          </button>
        </div>
        </details>
        <small>Click or press 1–3 to stage, add thoughts, or send</small>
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
      {viewingHistoricalPage ? (
        <div className="historical-page-banner" role="status">
          <span>Reading an earlier page — choices below belong to the latest turn.</span>
          {onJumpToLatest && (
            <button type="button" className="btn-tiny" onClick={onJumpToLatest}>
              Jump to Latest
            </button>
          )}
        </div>
      ) : (
      <div className="action-choice-grid">
        {choices.map((choice, idx) => {
          const odds = choice.oddsLabel || getChoiceOddsLabel(choice, state);
          const posEff = choice.position ? { position: choice.position, effect: choice.effect } : derivePositionAndEffect(choice.command, state);
          const isStaged = stagedAction?.kind === 'choice' && stagedAction.index === idx;
          return (
            <button
              key={choice.id || choice.command}
              data-action-id={choice.id || ''}
              data-action-skill={choice.skill || choice.check || ''}
              className={`action-choice${isStaged ? ' staged' : ''}`}
              aria-pressed={isStaged ? 'true' : undefined}
              disabled={disabled}
              onClick={() => handleChoose(choice, idx)}
              title={`${choice.command} (${posEff.position} · ${posEff.effect})${isStaged ? ' — Click again or press Enter to send' : ' — Click to stage or add thoughts'}`}
            >
              <kbd className="action-choice-key">{idx + 1}</kbd>
              <span className="action-choice-text">
                <span>{choice.label}</span>
                <small>
                  {odds || 'Free'}{choice.dc ? ` · DC ${choice.dc}` : ''}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      )}
    </div>
  );
}
