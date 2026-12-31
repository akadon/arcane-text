import { useMemo, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { fallbackActionChoices, getChoiceOddsLabel, buildActionChoices } from '../../engine/world/action-choices';
import { generateSceneChoicesOnly } from '../../ai/agents/memory-scribe.js';
import { buildActionSpec } from '../../engine/world/action-spec';
import { derivePositionAndEffect } from '../../engine/rules/tactical-open';
import { POSITION_GUIDES, EFFECT_GUIDES } from '../presenters/composer/skillGuides.js';
import HoverInfoCard from './HoverInfoCard.jsx';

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
  stagedChoice = null,
  setStagedChoice = null,
  stagedSkill = null,
  clearStaged = null,
  viewingHistoricalPage = false,
  onJumpToLatest,
}) {
  const { state, dispatch } = useGame();
  const [localBargain, setLocalBargain] = useState(false);
  const [hoverInfo, setHoverInfo] = useState(null);
  const [refreshingChoices, setRefreshingChoices] = useState(false);
  const bargainArmed = controlledBargain !== undefined ? Boolean(controlledBargain) : localBargain;
  const toggleBargain = () => {
    if (onToggleBargain) onToggleBargain();
    if (controlledBargain === undefined) setLocalBargain(v => !v);
  };

  const choices = useMemo(() => {
    const raw = state.actionChoices?.length >= 3
      ? state.actionChoices.slice(0, 3)
      : state.guidedMode
        ? fallbackActionChoices(state, latestNarration(state.history), state.actionChoices || [])
        : [];
    return raw.map((choice, idx) => (choice?.id && choice?.oddsLabel ? choice : buildActionSpec(choice, state, idx)));
  }, [state]);

  const handleRefreshChoices = async () => {
    if (refreshingChoices || state.loading || state.guidedMode) return;
    const prose = latestNarration(state.history);
    if (!prose) return;
    setRefreshingChoices(true);
    try {
      const fresh = await generateSceneChoicesOnly(state, prose);
      if (fresh.length >= 3) {
        dispatch('SET_ACTION_CHOICES', buildActionChoices(fresh, state, prose));
      }
    } finally {
      setRefreshingChoices(false);
    }
  };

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
    const isAlreadyStaged = stagedChoice?.index === idx;
    if (setStagedChoice && !isAlreadyStaged) {
      const odds = choice.oddsLabel || getChoiceOddsLabel(choice, state) || 'Free';
      setStagedChoice({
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
    const finalOpts = stagedSkill
      ? { ...opts, actionSpec: { ...(opts.actionSpec || {}), skill: stagedSkill.key, check: stagedSkill.key, checkKind: 'skill', skillOverride: true, label: choice.label } }
      : opts;
    if (clearStaged) clearStaged();
    else if (setStagedChoice) setStagedChoice(null);
    if (bargainArmed) {
      if (controlledBargain === undefined) setLocalBargain(false);
      else if (onToggleBargain) onToggleBargain(false);
    }
    onChoose(choice.command, finalOpts);
  };

  const spendSparkPush = () => {
    if (spark <= 0 || disabled) return;
    dispatch('ADJUST_SPARK', -1);
    dispatch('ADD_SYSTEM', { text: '⚡ Spent 1 Fate Spark — turning hesitation into decisive leverage (+2 on your next check or Great Effect)!' });
    dispatch('SET_FLAG', { key: 'spark_empowers_next', value: true });
  };

  const showChoiceHover = (e, choice, idx, odds, posEff, isStaged) => {
    const posKey = String(posEff.position || 'risky').toLowerCase();
    const effKey = String(posEff.effect || 'standard').toLowerCase();
    const posText = POSITION_GUIDES[posKey] || `${posEff.position} position.`;
    const effText = EFFECT_GUIDES[effKey] || `${posEff.effect} effect.`;
    setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      title: `[${idx + 1}] ${choice.label}`,
      badge: `${odds || 'Free'}${choice.dc ? ` · DC ${choice.dc}` : ''}`,
      subtitle: `${posText} ${effText}`,
      body: choice.command,
      footer: isStaged
        ? 'Staged — click again or press Enter to send, or pick a skill / add thoughts below.'
        : 'Click or press 1–3 to stage · combine with any skill or add your own thoughts.',
    });
  };

  return (
    <div className="action-choices" aria-label="Suggested actions">
      <HoverInfoCard info={hoverInfo} />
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
        {!state.guidedMode && (
          <button
            type="button"
            className="btn-tiny"
            disabled={refreshingChoices || disabled}
            onClick={handleRefreshChoices}
            title="Generate 3 fresh AI moves from the latest scene text"
          >
            {refreshingChoices ? '…' : '↻ AI Moves'}
          </button>
        )}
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
      ) : choices.length === 0 ? (
        <div className="choices-crafting-bar" role="status">
          <span>{refreshingChoices ? '✨ Crafting 3 moves from the scene…' : '✨ Generating 3 scene-specific moves…'}</span>
          {!state.guidedMode && (
            <button type="button" className="btn-tiny" disabled={refreshingChoices || disabled} onClick={handleRefreshChoices}>
              {refreshingChoices ? 'Working…' : '↻ Generate Now'}
            </button>
          )}
        </div>
      ) : (
      <div className="action-choice-grid">
        {choices.map((choice, idx) => {
          const odds = choice.oddsLabel || getChoiceOddsLabel(choice, state);
          const posEff = choice.position ? { position: choice.position, effect: choice.effect } : derivePositionAndEffect(choice.command, state);
          const isStaged = stagedChoice?.index === idx;
          return (
            <button
              key={choice.id || choice.command}
              data-action-id={choice.id || ''}
              data-action-skill={choice.skill || choice.check || ''}
              className={`action-choice${isStaged ? ' staged' : ''}`}
              aria-pressed={isStaged ? 'true' : undefined}
              disabled={disabled}
              onMouseEnter={(e) => showChoiceHover(e, choice, idx, odds, posEff, isStaged)}
              onMouseLeave={() => setHoverInfo(null)}
              onFocus={(e) => showChoiceHover(e, choice, idx, odds, posEff, isStaged)}
              onBlur={() => setHoverInfo(null)}
              onClick={() => { setHoverInfo(null); handleChoose(choice, idx); }}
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
