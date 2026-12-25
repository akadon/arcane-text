import { useComposer } from '../presenters/composer/useComposer.js';
import { getSpell, canCastSpell } from '../../engine/rules/spellbook';
import SlashCommandPalette from './SlashCommandPalette.jsx';

export default function CommandInput({ onCommand, onUndo, canUndo, onEditRegenerate, editAction, restoreCommand, lastActionText, disabled, onStop, isLoading }) {
  const {
    state, input, slashMode, slashIdx, picker,
    setPicker, editingAction, inputRef, returnFocusRef, voiceSupported,
    isListening, voiceText, submit, startEditAction, startListening,
    stopListening, handleSlashSelect, handleKey, handleChange, preparedSpells,
    skillList,
  } = useComposer({
    onCommand, onUndo, canUndo, onEditRegenerate, editAction,
    restoreCommand, lastActionText, disabled,
  });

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
        <button
          type="button"
          className="composer-picker-btn"
          onClick={() => window.dispatchEvent(new CustomEvent('arcane-inspect', { detail: {} }))}
          title="Ask about the scene without advancing time"
        >
          ℹ Info
        </button>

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
        {lastActionText && !disabled && (
          <button
            className="voice-input-btn"
            onClick={startEditAction}
            title="Edit last action"
            aria-label="Edit last action"
          >
            ✎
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
            onClick={() => submit(input)}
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
