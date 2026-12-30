import { useState, useMemo } from 'react';
import { useComposer } from '../presenters/composer/useComposer.js';
import { getSpell, canCastSpell } from '../../engine/rules/spellbook';
import { classifyThreeLaneIntent } from '../../engine/turn/intent-router.js';
import SlashCommandPalette from './SlashCommandPalette.jsx';

const LANE_CYCLE = ['auto', 'act', 'chat', 'ooc'];
const LANE_LABELS = { auto: 'Auto', act: 'Act', chat: 'Chat', ooc: 'OOC' };
const CORE_SKILL_KEYS = new Set([
  'perception', 'investigation', 'insight', 'persuasion',
  'stealth', 'athletics', 'arcana', 'survival',
]);

export default function CommandInput({
  onCommand, onUndo, canUndo, onEditRegenerate, editAction,
  restoreCommand, lastActionText, disabled, onStop, isLoading,
  stagedAction = null, setStagedAction = null,
}) {
  const [laneOverride, setLaneOverride] = useState('auto');
  const [showAllSkills, setShowAllSkills] = useState(false);
  const {
    state, input, slashMode, slashIdx, picker,
    setPicker, editingAction, inputRef, returnFocusRef, voiceSupported,
    isListening, voiceText, submit, startListening,
    stopListening, handleSlashSelect, handleKey, handleChange, preparedSpells,
    skillList,
  } = useComposer({
    onCommand, onUndo, canUndo, onEditRegenerate, editAction,
    restoreCommand, lastActionText, disabled, stagedAction, setStagedAction,
  });

  const visibleSkills = useMemo(
    () => (showAllSkills ? skillList : skillList.filter(sk => CORE_SKILL_KEYS.has(sk.key))),
    [showAllSkills, skillList],
  );

  const detectedLane = useMemo(() => {
    if (!input.trim()) return laneOverride === 'auto' ? 'auto' : laneOverride;
    const res = classifyThreeLaneIntent(input, state, { laneOverride });
    return res.lane === 'OOC' ? 'ooc' : res.lane === 'IC_DIALOGUE' ? 'chat' : 'act';
  }, [input, laneOverride, state]);

  const submitWithLane = (text) => {
    if (stagedAction) {
      submit(text);
      return;
    }
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    if (laneOverride === 'ooc' && !/^(?:\/|\(\s*ooc\s*:|\(\()/i.test(trimmed)) {
      submit(`(OOC: ${trimmed})`);
      return;
    }
    submit(trimmed);
  };

  const handleSkillClick = (sk) => {
    if (disabled) return;
    if (stagedAction?.kind === 'skill' && stagedAction.key === sk.key) {
      submit(input);
      return;
    }
    if (setStagedAction) {
      setStagedAction({ kind: 'skill', key: sk.key, name: sk.name, mod: sk.mod });
      inputRef.current?.focus();
    } else {
      submit(`check ${sk.key}`);
    }
  };

  const placeholderText = disabled
    ? '...'
    : isListening
      ? 'Listening...'
      : editingAction
        ? 'Edit your action...'
        : slashMode
          ? 'Search commands...'
          : stagedAction?.kind === 'choice'
            ? 'Press Enter to send as-is, or add your own thought…'
            : stagedAction?.kind === 'skill'
              ? `Press Enter to roll ${stagedAction.name}, or describe what you do…`
              : 'What do you do?';

  return (
    <div className="command-area">
      <div className="composer-pickers">
        <div className="composer-skills-strip" role="group" aria-label="Always-visible skills">
          {preparedSpells.length > 0 && (
            <button
              type="button"
              className={`composer-picker-btn ${picker === 'spells' ? 'active' : ''}`}
              disabled={disabled}
              onClick={() => setPicker(p => (p === 'spells' ? null : 'spells'))}
              title="Quick-cast prepared spells directly in chat"
            >
              ✨ Spells ({preparedSpells.length})
            </button>
          )}
          {visibleSkills.map(sk => {
            const isStaged = stagedAction?.kind === 'skill' && stagedAction.key === sk.key;
            return (
              <button
                key={sk.key}
                type="button"
                data-skill-key={sk.key}
                className={`composer-skill-chip${isStaged ? ' staged' : ''}`}
                aria-pressed={isStaged ? 'true' : undefined}
                disabled={disabled}
                onClick={() => handleSkillClick(sk)}
                title={isStaged
                  ? `Click again or press Enter to roll ${sk.name}`
                  : `Stage ${sk.name} (${sk.mod >= 0 ? `+${sk.mod}` : sk.mod}) — send as-is or add your own action`}
              >
                <span>{sk.name}</span>
                <small>{sk.mod >= 0 ? `+${sk.mod}` : sk.mod}</small>
              </button>
            );
          })}
          <button
            type="button"
            className="composer-picker-btn composer-skills-more"
            disabled={disabled}
            onClick={() => setShowAllSkills(v => !v)}
            title={showAllSkills ? 'Show core skills' : 'Show all 18 D&D skills'}
          >
            {showAllSkills ? 'Less ▴' : 'All ▾'}
          </button>
        </div>

        {picker === 'spells' && (
          <div className="composer-picker-popover" role="dialog" aria-label="Quick spell picker">
            <div className="picker-head-note">Cast a prepared spell (spends slot &amp; advances scene)</div>
            <div className="composer-picker-grid">
              {preparedSpells.map(sp => {
                const info = getSpell(sp.name) || {};
                const castCheck = canCastSpell(state, sp.name);
                const slotObj = sp.level > 0 ? state.spellSlots?.[`level${sp.level}`] : null;
                const availText = sp.level === 0
                  ? `Cantrip${info.range ? ` · ${info.range}` : ''}`
                  : (slotObj ? `Lv${sp.level} (${Math.max(0, slotObj.max - slotObj.used)}/${slotObj.max})` : `Lv${sp.level}`);
                return (
                  <button
                    key={sp.name}
                    type="button"
                    className="composer-picker-chip"
                    disabled={!castCheck.ok}
                    title={castCheck.ok ? `${sp.name} (${info.range || 'self/target'}): ${info.description || ''}` : castCheck.reason}
                    onClick={() => {
                      setPicker(null);
                      submit(`cast ${sp.name}`);
                    }}
                  >
                    <span>{sp.name}</span>
                    <small>{castCheck.ok ? availText : 'No slot'}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {stagedAction && (
        <div className="staged-action-bar" role="status" aria-live="polite">
          <div className="staged-action-info">
            {stagedAction.kind === 'choice' ? (
              <>
                <kbd className="staged-action-key">{stagedAction.index + 1}</kbd>
                <strong className="staged-action-label">{stagedAction.label}</strong>
                {(stagedAction.odds || stagedAction.dc) && (
                  <span className="staged-action-meta">
                    {stagedAction.odds}{stagedAction.dc ? ` · DC ${stagedAction.dc}` : ''}
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="staged-action-key">🎲</span>
                <strong className="staged-action-label">
                  {stagedAction.name} ({stagedAction.mod >= 0 ? `+${stagedAction.mod}` : stagedAction.mod})
                </strong>
                <span className="staged-action-meta">
                  {input.trim() ? 'Rolls with your action' : 'Quick roll · or add text'}
                </span>
              </>
            )}
          </div>
          <div className="staged-action-controls">
            <button
              type="button"
              className="staged-send-btn"
              disabled={disabled}
              onClick={() => submitWithLane(input)}
            >
              {input.trim() ? 'Send with note ↵' : stagedAction.kind === 'skill' ? 'Roll ↵' : 'Send ↵'}
            </button>
            <button
              type="button"
              className="staged-cancel-btn"
              onClick={() => setStagedAction?.(null)}
              title="Clear staged action (Esc)"
              aria-label="Clear staged action"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {slashMode && (
        <SlashCommandPalette
          filter={input}
          onSelect={handleSlashSelect}
          selectedIdx={slashIdx}
        />
      )}

      <div className="input-row">
        <button
          type="button"
          className={`composer-lane-pill lane-${detectedLane}`}
          disabled={disabled}
          onClick={() => setLaneOverride(cur => LANE_CYCLE[(LANE_CYCLE.indexOf(cur) + 1) % LANE_CYCLE.length])}
          title={`Three-Lane Router: ${LANE_LABELS[laneOverride]} (detected: ${LANE_LABELS[detectedLane]}). Click to cycle Auto / Act / Chat / OOC.`}
        >
          {laneOverride === 'auto' ? (input.trim() ? `Auto·${LANE_LABELS[detectedLane]}` : 'Auto') : LANE_LABELS[laneOverride]}
        </button>
        {canUndo && (
          <button
            className="undo-mini-btn"
            onClick={onUndo}
            disabled={disabled}
            title="Undo last turn (Ctrl+Z)"
          >
            ↩
          </button>
        )}
        {voiceSupported && (
          <button
            className={`voice-input-btn ${isListening ? 'listening' : ''}`}
            onClick={isListening ? stopListening : startListening}
            disabled={disabled}
            title={isListening ? 'Stop listening' : 'Speak your command'}
            aria-label={isListening ? 'Stop listening' : 'Speak your command'}
          >
            {isListening ? '⏹' : '🎤'}
          </button>
        )}
        <input
          ref={inputRef}
          className="command-input"
          type="text"
          value={input}
          onChange={handleChange}
          onKeyDown={handleKey}
          onBlur={() => { if (!disabled) returnFocusRef.current = false; }}
          disabled={disabled}
          placeholder={placeholderText}
          aria-label="Command input"
        />
        {isLoading ? (
          <button
            className="btn-stop"
            onClick={onStop}
            title="Stop generating"
            aria-label="Stop generating"
          >
            ■
          </button>
        ) : (
          <button
            className="btn-submit"
            onClick={() => submitWithLane(input)}
            disabled={disabled || (!input.trim() && !stagedAction)}
            title={/^\/info(?:\s|$)/i.test(input.trim()) ? 'Time paused · Read-only' : 'Submit command'}
            aria-label={/^\/info(?:\s|$)/i.test(input.trim()) ? 'Ask info (time paused)' : 'Submit command'}
          >
            ↵
          </button>
        )}
      </div>
      {isListening && voiceText && (
        <div className="voice-interim">{voiceText}</div>
      )}
    </div>
  );
}
