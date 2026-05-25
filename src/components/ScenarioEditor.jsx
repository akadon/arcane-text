import { useState, useMemo } from 'react';
import { STORIES, RACES, CLASSES, BACKGROUNDS, getStories, getRaces, getClasses, getBackgrounds, saveCustomData } from '../data/gameData';

const TABS = ['Stories', 'Races', 'Classes', 'Backgrounds'];

function loadEntries(type) {
  try { return JSON.parse(localStorage.getItem(`at_custom_${type}`)) || []; }
  catch { return []; }
}

export default function ScenarioEditor({ onClose }) {
  const [tab, setTab] = useState('Stories');
  const [entries, setEntries] = useState(() => ({
    stories: loadEntries('stories'),
    races: loadEntries('races'),
    classes: loadEntries('classes'),
    backgrounds: loadEntries('backgrounds'),
  }));
  const [editing, setEditing] = useState(null); // { type, index, data }

  const typeKey = tab.toLowerCase();

  const baseEntries = useMemo(() => {
    switch (tab) {
      case 'Stories': return STORIES;
      case 'Races': return RACES;
      case 'Classes': return CLASSES;
      case 'Backgrounds': return BACKGROUNDS;
      default: return [];
    }
  }, [tab]);

  const customEntries = entries[typeKey] || [];

  const addEntry = () => {
    const empty = tab === 'Stories' ? { id: '', title: '', description: '', genre: '', difficulty: 'Medium', startPrompt: '' }
      : tab === 'Races' ? { id: '', name: '', desc: '', stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, bonus: '' }
      : tab === 'Classes' ? { id: '', name: '', desc: '', icon: '?', stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, items: [] }
      : { id: '', name: '', desc: '', stats: {}, items: [] };
    setEditing({ type: typeKey, index: customEntries.length, data: empty, isNew: true });
  };

  const editEntry = (index) => {
    setEditing({ type: typeKey, index, data: { ...customEntries[index] }, isNew: false });
  };

  const deleteEntry = (index) => {
    const updated = customEntries.filter((_, i) => i !== index);
    setEntries(prev => ({ ...prev, [typeKey]: updated }));
    saveCustomData(typeKey, updated);
  };

  const saveEditing = () => {
    if (!editing) return;
    const updated = [...customEntries];
    if (editing.isNew) {
      updated.push(editing.data);
    } else {
      updated[editing.index] = editing.data;
    }
    setEntries(prev => ({ ...prev, [typeKey]: updated }));
    saveCustomData(typeKey, updated);
    setEditing(null);
  };

  const exportAll = () => {
    const data = {
      stories: entries.stories,
      races: entries.races,
      classes: entries.classes,
      backgrounds: entries.backgrounds,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'arcane-text-custom-data.json'; a.click();
    URL.revokeObjectURL(url);
  };

  const importData = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        const merged = { ...entries };
        for (const key of ['stories', 'races', 'classes', 'backgrounds']) {
          if (data[key] && Array.isArray(data[key])) {
            merged[key] = [...(entries[key] || []), ...data[key]];
          }
        }
        setEntries(merged);
        for (const key of ['stories', 'races', 'classes', 'backgrounds']) {
          saveCustomData(key, merged[key] || []);
        }
      } catch { /* ignore invalid JSON */ }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content editor-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Scenario Editor</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="editor-tabs">
          {TABS.map(t => (
            <button key={t} className={`editor-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
              {t} ({baseEntries.length}+{customEntries.length})
            </button>
          ))}
        </div>

        <div className="editor-body">
          <div className="editor-list">
            <div className="editor-section-label">Built-in</div>
            {baseEntries.map((entry, i) => (
              <div key={i} className="editor-entry builtin">
                <span className="editor-entry-name">{entry.name || entry.title || entry.id}</span>
                <span className="editor-entry-badge">core</span>
              </div>
            ))}

            <div className="editor-section-label">
              Custom
              <button className="btn-tiny" onClick={addEntry}>+ Add</button>
            </div>
            {customEntries.length === 0 && (
              <div className="editor-empty">No custom entries yet.</div>
            )}
            {customEntries.map((entry, i) => (
              <div key={i} className="editor-entry custom">
                <span className="editor-entry-name">{entry.name || entry.title || entry.id || '(unnamed)'}</span>
                <div className="editor-entry-actions">
                  <button className="btn-tiny" onClick={() => editEntry(i)}>Edit</button>
                  <button className="btn-tiny danger" onClick={() => deleteEntry(i)}>Del</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="editor-footer">
          <label className="btn-ghost editor-import-label">
            Import JSON
            <input type="file" accept=".json" onChange={importData} style={{ display: 'none' }} />
          </label>
          <button className="btn-ghost" onClick={exportAll}>Export All</button>
        </div>
      </div>

      {editing && (
        <div className="modal-overlay" style={{ zIndex: 110 }}>
          <div className="modal-content editor-form-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editing.isNew ? 'Add' : 'Edit'} {tab.slice(0, -1)}</h3>
              <button className="modal-close" onClick={() => setEditing(null)}>&times;</button>
            </div>
            <div className="editor-form">
              {tab === 'Stories' && (
                <>
                  <label className="editor-field">
                    ID: <input className="setup-input" value={editing.data.id} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, id: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Title: <input className="setup-input" value={editing.data.title || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, title: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Genre: <input className="setup-input" value={editing.data.genre || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, genre: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Difficulty: <select className="setup-input" value={editing.data.difficulty || 'Medium'} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, difficulty: e.target.value } }))}>
                      <option>Easy</option><option>Medium</option><option>Hard</option>
                    </select>
                  </label>
                  <label className="editor-field">
                    Description: <textarea className="setup-input" rows="3" value={editing.data.description || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, description: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    System Prompt: <textarea className="setup-input" rows="6" value={editing.data.startPrompt || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, startPrompt: e.target.value } }))} />
                  </label>
                </>
              )}
              {tab === 'Races' && (
                <>
                  <label className="editor-field">
                    ID: <input className="setup-input" value={editing.data.id} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, id: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Name: <input className="setup-input" value={editing.data.name || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, name: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Description: <input className="setup-input" value={editing.data.desc || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, desc: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Bonus: <input className="setup-input" value={editing.data.bonus || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, bonus: e.target.value } }))} />
                  </label>
                  <div className="editor-field">
                    Stats: {['str','dex','con','int','wis','cha'].map(s => (
                      <label key={s} style={{ marginRight: 8 }}>
                        {s.toUpperCase()}
                        <input className="setup-input" type="number" style={{ width: 50, marginLeft: 4 }}
                          value={editing.data.stats?.[s] || 0}
                          onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, stats: { ...prev.data.stats, [s]: parseInt(e.target.value, 10) || 0 } } }))}
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}
              {tab === 'Classes' && (
                <>
                  <label className="editor-field">
                    ID: <input className="setup-input" value={editing.data.id} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, id: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Name: <input className="setup-input" value={editing.data.name || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, name: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Description: <input className="setup-input" value={editing.data.desc || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, desc: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Icon: <input className="setup-input" value={editing.data.icon || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, icon: e.target.value } }))} />
                  </label>
                  <div className="editor-field">
                    Stats: {['str','dex','con','int','wis','cha'].map(s => (
                      <label key={s} style={{ marginRight: 8 }}>
                        {s.toUpperCase()}
                        <input className="setup-input" type="number" style={{ width: 50, marginLeft: 4 }}
                          value={editing.data.stats?.[s] || 0}
                          onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, stats: { ...prev.data.stats, [s]: parseInt(e.target.value, 10) || 0 } } }))}
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}
              {tab === 'Backgrounds' && (
                <>
                  <label className="editor-field">
                    ID: <input className="setup-input" value={editing.data.id} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, id: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Name: <input className="setup-input" value={editing.data.name || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, name: e.target.value } }))} />
                  </label>
                  <label className="editor-field">
                    Description: <input className="setup-input" value={editing.data.desc || ''} onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, desc: e.target.value } }))} />
                  </label>
                  <div className="editor-field">
                    Stats: {['str','dex','con','int','wis','cha'].map(s => (
                      <label key={s} style={{ marginRight: 8 }}>
                        {s.toUpperCase()}
                        <input className="setup-input" type="number" style={{ width: 50, marginLeft: 4 }}
                          value={editing.data.stats?.[s] || 0}
                          onChange={e => setEditing(prev => ({ ...prev, data: { ...prev.data, stats: { ...prev.data.stats, [s]: parseInt(e.target.value, 10) || 0 } } }))}
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}
              <button className="btn-primary" onClick={saveEditing} style={{ marginTop: 12, width: '100%' }}>
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
