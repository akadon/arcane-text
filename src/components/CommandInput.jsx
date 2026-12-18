import { useState, useRef, useEffect, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { isVoiceInputSupported, createSpeechRecognizer } from '../services/media';
import { SKILLS, getSkillModifier } from '../services/character-systems';
import { getTransformationSkillBonus } from '../services/transformations';
import { canCastSpell, getSpell } from '../services/spellbook';
import SlashCommandPalette from './SlashCommandPalette';

export default function CommandInput({ onCommand, onUndo, canUndo, onEditRegenerate, editAction, restoreCommand, lastActionText, disabled, onStop, isLoading }) {
  const { state, dispatch } = useGame();
  const [input, setInput] = useState('');
  const [slashMode, setSlashMode] = useState(false);
  const [slashIdx, setSlashIdx] = useState(0);
  const [picker, setPicker] = useState(null); // 'spells' | 'skills' | null
  const [editingAction, setEditingAction] = useState(false);
  const inputRef = useRef(null);
  const historyRef = useRef([]);
  const histIdxRef = useRef(-1);
  const recognitionRef = useRef(null);
  const returnFocusRef = useRef(false);

  const [voiceSupported] = useState(() => isVoiceInputSupported());
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState('');

  useEffect(() => {
    if (!disabled && returnFocusRef.current) {
      returnFocusRef.current = false;
      inputRef.current?.focus();
    }
  }, [disabled]);

  useEffect(() => {
    if (!editAction?.text) return;
    Promise.resolve().then(() => {
      setInput(editAction.text);
      setEditingAction(true);
      setSlashMode(false);
      inputRef.current?.focus();
    });
  }, [editAction]);

  useEffect(() => {
    if (!restoreCommand?.text) return;
    Promise.resolve().then(() => {
      setInput(restoreCommand.text);
      setEditingAction(false);
      setSlashMode(false);
      inputRef.current?.focus();
    });
  }, [restoreCommand]);

  const submit = useCallback((cmd) => {
    const trimmed = cmd?.trim();
    if (!trimmed) return;
    historyRef.current.push(trimmed);
    if (historyRef.current.length > 100) historyRef.current.shift();
    histIdxRef.current = historyRef.current.length;
    setInput('');
    setSlashMode(false);
    setSlashIdx(0);
    setEditingAction(false);
    returnFocusRef.current = true;

    if (editingAction && onEditRegenerate) {
      onEditRegenerate(trimmed);
    } else {
      onCommand(trimmed);
    }
  }, [onCommand, onEditRegenerate, editingAction]);

  const startEditAction = useCallback(() => {
    if (lastActionText) {
      setInput(lastActionText);
      setEditingAction(true);
      setSlashMode(false);
      inputRef.current?.focus();
    }
  }, [lastActionText]);

  const startListening = useCallback(() => {
    const recognition = createSpeechRecognizer();
    if (!recognition) return;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(r => r[0].transcript)
        .join('');
      setVoiceText(transcript);
      if (event.results[0].isFinal) {
        setInput(prev => prev + transcript);
        setVoiceText('');
        setIsListening(false);
        inputRef.current?.focus();
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      setVoiceText('');
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    setIsListening(true);
    recognition.start();
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
    setVoiceText('');
  }, []);

  const handleSlashSelect = useCallback((cmd) => {
    if (cmd === '/use item' || cmd === '/talk to' || cmd === '/ask about' || cmd === '/go to') {
      setInput(cmd.replace('/', '') + ' ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/oracle') {
      setInput('oracle ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/frame') {
      setInput('frame ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/craft') {
      setInput('craft ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    if (cmd === '/hint') {
      setInput('hint');
      setSlashMode(false);
      submit('hint');
      return;
    }

    if (cmd === '/achievements') {
      dispatch('SET_MODAL', 'achievements');
      setInput('');
      setSlashMode(false);
      return;
    }

    if (cmd === '/map') {
      dispatch('SET_MODAL', 'map');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/journal') {
      window.dispatchEvent(new CustomEvent('arcane-panel', { detail: { tab: 'chronicle' } }));
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/save') {
      dispatch('SET_MODAL', 'save');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/help') {
      dispatch('SET_MODAL', 'help');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/duel') {
      setInput('duel ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/goal') {
      setInput('goal ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/goals') {
      submit('goals');
      return;
    }
    if (cmd === '/inspect') {
      window.dispatchEvent(new CustomEvent('arcane-panel', { detail: { tab: 'hero' } }));
      setInput('');
      setSlashMode(false);
      return;
    }

    // New slash commands
    if (cmd === '/downtime') {
      setInput('downtime ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/search for traps') {
      submit('search for traps');
      return;
    }
    if (cmd === '/disarm') {
      setInput('disarm ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/ready') {
      setInput('ready ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/cast') {
      setInput('cast ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/persuade') {
      setInput('persuade ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/bargain') {
      setInput('bargain ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/prepare') {
      setInput('prepare ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }
    if (cmd === '/spells') {
      setPicker('spells');
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/lore') {
      submit('lore');
      return;
    }

    const argCommands = ['/encounter [env]', '/harvest [monster]', '/mood [type]', '/currency [name]', '/explore [dir]', '/buy [item]', '/sell [item]', '/content [places|items|curses|stories]', '/place [environment]'];
    if (argCommands.includes(cmd)) {
      setInput(cmd.split(' ')[0].replace('/', '') + ' ');
      setSlashMode(false);
      inputRef.current?.focus();
      return;
    }

    submit(cmd.replace('/', ''));
  }, [submit, dispatch]);

  const handleKey = (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      dispatch('SET_MODAL', 'save');
      return;
    }
    if (e.key === 'Escape' && !slashMode) {
      if (!input) setEditingAction(false);
      e.currentTarget.blur();
      return;
    }
    if (slashMode) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIdx(i => i + 1);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIdx(i => Math.max(0, i - 1));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMode(false);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const palette = document.querySelector('.slash-palette');
        if (palette) {
          const items = palette.querySelectorAll('.slash-item');
          const idx = Math.max(0, Math.min(slashIdx, items.length - 1));
          const selected = items[idx];
          if (selected) {
            const cmd = selected.querySelector('.slash-cmd')?.textContent;
            if (cmd) handleSlashSelect(cmd);
          }
        }
        return;
      }
    }

    if (e.key === 'Enter') {
      return submit(input);
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (histIdxRef.current > 0) {
        histIdxRef.current--;
        setInput(historyRef.current[histIdxRef.current]);
      }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdxRef.current < historyRef.current.length - 1) {
        histIdxRef.current++;
        setInput(historyRef.current[histIdxRef.current]);
      } else {
        histIdxRef.current = historyRef.current.length;
        setInput('');
      }
    }
    if (e.ctrlKey && e.key === 'z') {
      e.preventDefault();
      if (onUndo && canUndo) onUndo();
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setInput(val);

    if (val.startsWith('/') && !val.includes(' ')) {
      setSlashMode(true);
      setSlashIdx(0);
    } else if (slashMode && !val.startsWith('/')) {
      setSlashMode(false);
    }
  };

  const preparedSpells = (state.knownSpells || []).filter(sp => sp?.prepared !== false);
  const skillList = Object.entries(SKILLS).map(([key, sk]) => {
    const mod = getSkillModifier(key, state.character?.stats, state.proficiencyBonus, state.skillProficiencies, state.skillExpertise)
      + getTransformationSkillBonus(state.character, key);
    return { key, name: sk.name, mod };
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
            aria-label="Submit command"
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
