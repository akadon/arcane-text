import { useState, useEffect, useCallback } from 'react';
import { useGame } from '../context/GameContext';

const STORAGE_KEY = 'at_player_journal';

function loadJournal(username) {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return data[username] || '';
  } catch { return ''; }
}

function saveJournal(username, text) {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    data[username] = text;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* quota exceeded */ }
}

export default function PlayerJournal({ onClose }) {
  const { state } = useGame();
  const [text, setText] = useState(() => loadJournal(state.username));
  const [wordCount, setWordCount] = useState(0);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    setWordCount(words);
  }, [text]);

  const handleChange = useCallback((e) => {
    setText(e.target.value);
    setSaved(false);
    saveJournal(state.username, e.target.value);
  }, [state.username]);

  const handleSave = useCallback(() => {
    saveJournal(state.username, text);
    setSaved(true);
  }, [state.username, text]);

  // Keyboard shortcut to save
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleSave]);

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="player-journal-panel">
        <div className="player-journal-header">
          <span>{'\u{1F4D3}'} Player Journal</span>
          <div className="player-journal-meta">
            <span className="journal-word-count">{wordCount} words</span>
            <span className={`journal-save-status ${saved ? 'saved' : ''}`}>{saved ? 'Saved' : 'Unsaved'}</span>
            <button className="panel-drawer-close" onClick={onClose}>&times;</button>
          </div>
        </div>
        <div className="player-journal-hint">
          Your private notes. Never sent to the AI. Press Ctrl+S to save.
        </div>
        <textarea
          className="player-journal-textarea"
          value={text}
          onChange={handleChange}
          placeholder="Write your notes, theories, quest reminders, NPC names to remember, suspicious details..."
          spellCheck
        />
        <div className="player-journal-footer">
          <button className="btn-tiny" onClick={handleSave}>Save (Ctrl+S)</button>
          <button className="btn-tiny danger" onClick={() => {
            if (window.confirm('Clear all journal notes? This cannot be undone.')) {
              setText('');
              saveJournal(state.username, '');
              setSaved(true);
            }
          }}>Clear All</button>
        </div>
      </div>
    </>
  );
}
