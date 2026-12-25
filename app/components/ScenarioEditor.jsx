import { useState, useMemo } from 'react';
import { RACES, CLASSES, BACKGROUNDS, saveCustomData } from '../../engine/catalog/gameData';
import { useGame } from '../state/GameContext.jsx';
import { loadModPacks, saveModPacks, validateModPack } from '../../engine/rules/mod-loader';
import { readCharacterCardPng, cardToSimAdventurer } from '../../media/saves/card-interop';

const TABS = ['Races', 'Classes', 'Backgrounds', 'Mods & Cards'];

function loadEntries(type) {
  try { return JSON.parse(localStorage.getItem(`at_custom_${type}`)) || []; }
  catch { return []; }
}

export default function ScenarioEditor({ onClose }) {
  const { state, dispatch } = useGame();
  const [tab, setTab] = useState('Races');
  const [entries, setEntries] = useState(() => ({
    races: loadEntries('races'),
    classes: loadEntries('classes'),
    backgrounds: loadEntries('backgrounds'),
  }));
  const [modPacks, setModPacks] = useState(() => loadModPacks());
  const [modNotice, setModNotice] = useState('');
  const [editing, setEditing] = useState(null); // { type, index, data }

  const typeKey = tab.toLowerCase();

  const baseEntries = useMemo(() => {
    switch (tab) {
      case 'Races': return RACES;
      case 'Classes': return CLASSES;
      case 'Backgrounds': return BACKGROUNDS;
      default: return [];
    }
  }, [tab]);

  const customEntries = entries[typeKey] || [];

  const addEntry = () => {
    const empty = tab === 'Races' ? { id: '', name: '', desc: '', stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, bonus: '' }
      : tab === 'Classes' ? { id: '', name: '', desc: '', icon: '✦', stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, items: [] }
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
        for (const key of ['races', 'classes', 'backgrounds']) {
          if (data[key] && Array.isArray(data[key])) {
            merged[key] = [...(entries[key] || []), ...data[key]];
          }
        }
        setEntries(merged);
        for (const key of ['races', 'classes', 'backgrounds']) {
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
          <h2>Character Customizer</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="editor-tabs">
          {TABS.map(t => (
            <button key={t} className={`editor-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
              {t === 'Mods & Cards' ? `Mods & Cards (${modPacks.length})` : `${t} (${baseEntries.length}+${customEntries.length})`}
            </button>
          ))}
        </div>

        <div className="editor-body">
          {tab === 'Mods & Cards' ? (
            <div className="editor-list">
              <div className="editor-section-label">
                Declarative JSON Def Patch Packs
                <label className="btn-tiny" style={{ cursor: 'pointer' }}>
                  + Import Pack
                  <input
                    type="file"
                    accept=".json"
                    style={{ display: 'none' }}
                    onChange={async (ev) => {
                      const file = ev.target.files?.[0];
                      if (!file) return;
                      try {
                        const raw = JSON.parse(await file.text());
                        const check = validateModPack(raw);
                        if (!check.ok) { setModNotice(check.errors[0] || 'Invalid patch pack'); return; }
                        const next = [...modPacks.filter(p => p.id !== check.pack.id), check.pack];
                        setModPacks(next);
                        saveModPacks(next);
                        setModNotice(`Loaded mod pack "${check.pack.name}" (${check.pack.patches.length} patches)`);
                      } catch {
                        setModNotice('Failed to parse mod JSON file.');
                      }
                    }}
                  />
                </label>
              </div>
              {modNotice && <div className="editor-empty" style={{ color: '#22c55e' }}>{modNotice}</div>}
              {modPacks.length === 0 && <div className="editor-empty">No JSON Def patch packs active yet.</div>}
              {modPacks.map(pack => (
                <div key={pack.id} className="editor-entry custom">
                  <span className="editor-entry-name">{pack.name} ({pack.patches?.length || 0} patches · v{pack.version})</span>
                  <div className="editor-entry-actions">
                    <button
                      className="btn-tiny"
                      onClick={() => {
                        const next = modPacks.map(p => (p.id === pack.id ? { ...p, enabled: p.enabled === false } : p));
                        setModPacks(next);
                        saveModPacks(next);
                      }}
                    >
                      {pack.enabled === false ? 'Enable' : 'Disable'}
                    </button>
                    <button
                      className="btn-tiny danger"
                      onClick={() => {
                        const next = modPacks.filter(p => p.id !== pack.id);
                        setModPacks(next);
                        saveModPacks(next);
                      }}
                    >
                      Del
                    </button>
                  </div>
                </div>
              ))}

              <div className="editor-section-label" style={{ marginTop: 14 }}>
                SillyTavern CCv3 / CCv2 PNG Character Import
                <label className="btn-tiny" style={{ cursor: 'pointer' }}>
                  + Import PNG Card
                  <input
                    type="file"
                    accept=".png"
                    style={{ display: 'none' }}
                    onChange={async (ev) => {
                      const file = ev.target.files?.[0];
                      if (!file) return;
                      try {
                        const buf = new Uint8Array(await file.arrayBuffer());
                        const card = readCharacterCardPng(buf);
                        if (!card) { setModNotice('No ccv3 or chara metadata chunk found in PNG.'); return; }
                        const sim = cardToSimAdventurer(card);
                        if (state.gameStarted) {
                          dispatch('SET_SIM_ADVENTURERS', [...(state.simAdventurers || []), sim]);
                        }
                        try {
                          const saved = JSON.parse(localStorage.getItem('at_card_sims') || '[]');
                          localStorage.setItem('at_card_sims', JSON.stringify([...saved.filter(x => x.name !== sim.name), sim].slice(-12)));
                        } catch { /* ignore */ }
                        setModNotice(`Imported "${sim.name}" into Aurelia Crossing Guild roster!`);
                      } catch {
                        setModNotice('Could not read PNG card metadata.');
                      }
                    }}
                  />
                </label>
              </div>
              <div className="editor-empty">Drop any SillyTavern Character Card PNG to add that wanderer directly to your SimAdventurer guild pool.</div>
            </div>
          ) : (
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
          )}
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
