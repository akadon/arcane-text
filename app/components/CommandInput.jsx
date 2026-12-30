import { useState, useMemo } from 'react';
import { useComposer } from '../presenters/composer/useComposer.js';
import { getSpell, canCastSpell } from '../../engine/rules/spellbook';
import { classifyThreeLaneIntent } from '../../engine/turn/intent-router.js';
import SlashCommandPalette from './SlashCommandPalette.jsx';
import { AttitudePill } from './AttitudePill.jsx';

const LANE_CYCLE = ['auto', 'act', 'chat', 'ooc'];
const LANE_LABELS = { auto: 'Auto', act: 'Act', chat: 'Chat', ooc: 'OOC' };

export default function CommandInput({ onCommand, onUndo, canUndo, onEditRegenerate, editAction, restoreCommand, lastActionText, disabled, onStop, isLoading }) {
  const [laneOverride, setLaneOverride] = useState('auto');
  const {
    state, dispatch, input, slashMode, slashIdx, picker,
    setPicker, editingAction, inputRef, returnFocusRef, voiceSupported,
    isListening, voiceText, submit, startListening,
    stopListening, handleSlashSelect, handleKey, handleChange, preparedSpells,
    skillList,
  } = useComposer({
    onCommand, onUndo, canUndo, onEditRegenerate, editAction,
    restoreCommand, lastActionText, disabled,
  });

  const detectedLane = useMemo(() => {
    if (!input.trim()) return laneOverride === 'auto' ? 'auto' : laneOverride;
    const res = classifyThreeLaneIntent(input, state, { laneOverride });
    return res.lane === 'OOC' ? 'ooc' : res.lane === 'IC_DIALOGUE' ? 'chat' : 'act';
  }, [input, laneOverride, state]);

  const submitWithLane = (text) => {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    if (laneOverride === 'ooc' && !/^(?:\/|\(\s*ooc\s*:|\(\()/i.test(trimmed)) {
      submit(`(OOC: ${trimmed})`);
      return;
    }
    submit(trimmed);
  };

  return (
    <div className="command-area">
      <div className="composer-pickers">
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
        <button
          type="button"
          className={`composer-picker-btn ${picker === 'skills' ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => setPicker(p => (p === 'skills' ? null : 'skills'))}
          title="Quick-roll a D&D skill check"
        >
          🎲 Skills
        </button>
        <AttitudePill
          value={state.attitude || 'distanced'}
          onChange={(next) => dispatch('SET_ATTITUDE', next)}
          disabled={disabled}
        />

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

        {picker === 'skills' && (
          <div className="composer-picker-popover" role="dialog" aria-label="Quick skill picker">
            <div className="picker-head-note">Practice Dice Roll (tests odds locally — does not spend your turn)</div>
            <div className="composer-picker-grid">
              {skillList.map(sk => (
                <button
                  key={sk.key}
                  type="button"
                  className="composer-picker-chip"
                  onClick={() => {
                    setPicker(null);
                    submit(`check ${sk.key}`);
                  }}
                >
                  <span>{sk.name}</span>
                  <small>{sk.mod >= 0 ? `+${sk.mod}` : sk.mod}</small>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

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
          placeholder={disabled ? '...' : isListening ? 'Listening...' : editingAction ? 'Edit your action...' : slashMode ? 'Search commands...' : 'What do you do?'}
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
            disabled={disabled || !input.trim()}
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
