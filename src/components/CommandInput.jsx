import { useState, useRef, useEffect, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { rollDiceAnimated, rollMultipleAnimated, isVoiceInputSupported, createSpeechRecognizer } from '../services/media';
import SlashCommandPalette from './SlashCommandPalette';

export default function CommandInput({ onCommand, onUndo, canUndo, onEditRegenerate, editAction, lastActionText, disabled, onStop, isLoading }) {
  const { dispatch } = useGame();
  const [input, setInput] = useState('');
  const [slashMode, setSlashMode] = useState(false);
  const [slashIdx, setSlashIdx] = useState(0);
  const [editingAction, setEditingAction] = useState(false);
  const [diceRolling, setDiceRolling] = useState(false);
  const inputRef = useRef(null);
  const historyRef = useRef([]);
  const histIdxRef = useRef(-1);
  const recognitionRef = useRef(null);

  const [voiceSupported] = useState(() => isVoiceInputSupported());
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState('');

  useEffect(() => {
    inputRef.current?.focus();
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
    if (cmd.startsWith('/dice')) {
      const parts = cmd.split(' ');
      if (parts.length >= 2) {
        const diceSpec = parts[1];
        const match = diceSpec.match(/^(\d*)d(\d+)$/i);
        if (match) {
          const count = parseInt(match[1], 10) || 1;
          const sides = parseInt(match[2], 10);
          setDiceRolling(true);
          const rollPromise = count > 1
            ? rollMultipleAnimated(count, sides)
            : rollDiceAnimated(sides).then(r => [r]);
          rollPromise.then(rolls => {
            const total = rolls.reduce((sum, r) => sum + r.result, 0);
            const rollStr = count > 1
              ? `${total} [${rolls.map(r => `d${r.sides}:${r.result}`).join(', ')}]`
              : `d${sides}: ${rolls[0].result}`;
            sessionStorage.setItem('at_pending_roll', JSON.stringify(rolls[0]));
            setInput('');
            setSlashMode(false);
            setDiceRolling(false);
            submit(`${diceSpec} ${rollStr}`);
          }).catch(() => {
            setDiceRolling(false);
          });
          return;
        }
      }
    }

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
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }));
      setInput('');
      setSlashMode(false);
      return;
    }

    if (cmd === '/map') {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/journal') {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' }));
      setInput('');
      setSlashMode(false);
      return;
    }
    if (cmd === '/save') {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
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
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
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
      submit('spells');
      return;
    }
    if (cmd === '/lore') {
      submit('lore');
      return;
    }
    if (cmd === '/illustrate') {
      submit('illustrate');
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
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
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

  return (
    <div className="command-area">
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
            disabled={disabled || diceRolling}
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
          disabled={disabled || diceRolling}
          placeholder={disabled ? '...' : diceRolling ? 'Rolling...' : isListening ? 'Listening...' : editingAction ? 'Edit your action...' : slashMode ? 'Search commands...' : 'What do you do?'}
          autoFocus
          aria-label="Command input"
        />
        {diceRolling && <span className="dice-rolling-indicator">Rolling...</span>}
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
