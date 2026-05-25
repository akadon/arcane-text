import { useState, useRef, useEffect, useCallback } from 'react';
import { VERBS } from '../data/gameData';
import { Dice } from '../services/ai';

const QUICK_ACTIONS = [
  { verb: 'attack', icon: '⚔' },
  { verb: 'talk to', icon: '💬' },
  { verb: 'search', icon: '🔍' },
  { verb: 'rest', icon: '💤' },
  { verb: 'use item', icon: '🎒' },
];

export default function CommandInput({ onCommand, onUndo, canUndo, disabled }) {
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selIdx, setSelIdx] = useState(-1);
  const [showDice, setShowDice] = useState(false);
  const [lastRoll, setLastRoll] = useState(null);
  const inputRef = useRef(null);
  const historyRef = useRef([]);
  const histIdxRef = useRef(-1);

  useEffect(() => {
    inputRef.current?.focus();
  }, [disabled]);

  const updateSuggestions = (val) => {
    if (val.length >= 2) {
      const s = VERBS.filter(v => v.startsWith(val.toLowerCase())).slice(0, 8);
      setSuggestions(s);
      setSelIdx(-1);
    } else {
      setSuggestions([]);
      setSelIdx(-1);
    }
  };

  const submit = useCallback((cmd) => {
    const trimmed = cmd?.trim();
    if (!trimmed) return;
    historyRef.current.push(trimmed);
    if (historyRef.current.length > 100) historyRef.current.shift();
    histIdxRef.current = historyRef.current.length;
    setInput('');
    setSuggestions([]);
    onCommand(trimmed);
  }, [onCommand]);

  const handleKey = (e) => {
    if (e.key === 'Enter') {
      const cmd = selIdx >= 0 ? suggestions[selIdx] : input;
      return submit(cmd);
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0 && selIdx > 0) {
        setSelIdx(selIdx - 1);
      } else if (histIdxRef.current > 0) {
        histIdxRef.current--;
        setInput(historyRef.current[histIdxRef.current]);
        setSuggestions([]);
      }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0 && selIdx < suggestions.length - 1) {
        setSelIdx(selIdx + 1);
      } else if (histIdxRef.current < historyRef.current.length - 1) {
        histIdxRef.current++;
        setInput(historyRef.current[histIdxRef.current]);
      } else {
        histIdxRef.current = historyRef.current.length;
        setInput('');
      }
    }
    if (e.key === 'Tab' && suggestions.length > 0) {
      e.preventDefault();
      const idx = selIdx >= 0 ? selIdx : 0;
      setInput(suggestions[idx]);
      setSuggestions([]);
    }
    if (e.ctrlKey && e.key === 'z') {
      e.preventDefault();
      if (onUndo && canUndo) onUndo();
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setInput(val);
    updateSuggestions(val);
  };

  const rollDice = (sides) => {
    const roll = Dice.roll(sides);
    setLastRoll(roll);
    sessionStorage.setItem('at_pending_roll', JSON.stringify(roll));
  };

  const handleQuickAction = (verb) => {
    if (verb === 'attack') {
      const roll = Dice.d20();
      setLastRoll(roll);
      sessionStorage.setItem('at_pending_roll', JSON.stringify(roll));
      submit(`${verb} with my weapon [d${roll.sides}: ${roll.result}]`);
    } else if (verb === 'use item') {
      inputRef.current?.focus();
      setInput('use ');
    } else {
      submit(verb);
    }
  };

  return (
    <div className="command-area">
      <div className="quick-actions">
        {QUICK_ACTIONS.map(qa => (
          <button
            key={qa.verb}
            className="quick-action-btn"
            onClick={() => handleQuickAction(qa.verb)}
            disabled={disabled}
            title={qa.verb}
          >
            {qa.icon} {qa.verb}
          </button>
        ))}
        <button
          className="quick-action-btn dice-btn"
          onClick={() => setShowDice(!showDice)}
          disabled={disabled}
          title="Roll dice"
        >
          🎲 Roll
        </button>
        {onUndo && (
          <button
            className="quick-action-btn undo-btn"
            onClick={onUndo}
            disabled={disabled || !canUndo}
            title="Undo last turn (Ctrl+Z)"
          >
            ↩ Undo
          </button>
        )}
      </div>

      {showDice && (
        <div className="dice-panel">
          {[4, 6, 8, 10, 12, 20, 100].map(s => (
            <button key={s} className="dice-die" onClick={() => rollDice(s)}>
              d{s}
            </button>
          ))}
          {lastRoll && (
            <span className="dice-result">
              d{lastRoll.sides} → <strong>{lastRoll.result}</strong>
            </span>
          )}
        </div>
      )}

      <div className="suggestions-row">
        {suggestions.map((s, i) => (
          <button
            key={s}
            className={`suggestion ${i === selIdx ? 'sel' : ''}`}
            onClick={() => submit(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="input-row">
        <input
          ref={inputRef}
          className="command-input"
          type="text"
          value={input}
          onChange={handleChange}
          onKeyDown={handleKey}
          disabled={disabled}
          placeholder={disabled ? '...' : 'What do you do?'}
          autoFocus
        />
        <button
          className="btn-submit"
          onClick={() => submit(input)}
          disabled={disabled || !input.trim()}
        >
          ↵
        </button>
      </div>
    </div>
  );
}
