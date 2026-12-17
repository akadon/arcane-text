import { useState } from 'react';
import { useGame } from '../context/GameContext';
import CharacterSheet from './CharacterSheet';
import Spellbook from './Spellbook';
import Inventory from './Inventory';
import QuestLog from './QuestLog';
import Codex from './Codex';

const DRAWER_TABS = [
  { id: 'hero', label: 'Hero', icon: '👤' },
  { id: 'pack', label: 'Pack', icon: '🎒' },
  { id: 'chronicle', label: 'Chronicle', icon: '📜' },
  { id: 'camp', label: 'Camp', icon: '🏕' },
];

const NOTES_STORAGE_KEY = 'at_player_journal';

function loadNotes(username) {
  try {
    const data = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) || '{}');
    return data[username] || '';
  } catch { return ''; }
}

function saveNotes(username, text) {
  try {
    const data = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) || '{}');
    data[username] = text;
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}

export default function UnifiedDrawer({ activeTab, onTabChange, onClose, onOpenRest, onOpenSave, onOpenOracle, onOpenContext }) {
  const { state } = useGame();
  const [heroView, setHeroView] = useState('sheet');
  const [chronicleView, setChronicleView] = useState('threads');
  const [notes, setNotes] = useState(() => loadNotes(state.username));

  const invCount = state.inventory?.length || 0;
  const activeLeads = (state.quests?.active?.length || 0) + (state.worldClocks?.length || 0);
  const hasSpells = (state.knownSpells?.length || 0) > 0
    || Object.values(state.spellSlots || {}).some(s => s?.max > 0);

  const handleNotesChange = (e) => {
    setNotes(e.target.value);
    saveNotes(state.username, e.target.value);
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="panel-drawer unified-drawer" role="dialog" aria-label="Wanderer drawer">
        <div className="panel-drawer-header">
          <span className="panel-drawer-title">
            {DRAWER_TABS.find(t => t.id === activeTab)?.label || 'Hero'}
          </span>
          <button className="panel-drawer-close" onClick={onClose} aria-label="Close drawer">&times;</button>
        </div>

        <div className="drawer-tabs">
          {DRAWER_TABS.map(t => {
            const badge = t.id === 'pack' && invCount > 0 ? invCount : t.id === 'chronicle' && activeLeads > 0 ? activeLeads : null;
            return (
              <button
                key={t.id}
                className={`drawer-tab ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => onTabChange(t.id)}
              >
                <span>{t.icon} {t.label}</span>
                {badge && <span className="drawer-tab-badge">{badge}</span>}
              </button>
            );
          })}
        </div>

        <div className="drawer-content">
          {activeTab === 'hero' && (
            <div className="unified-pane">
              {hasSpells && (
                <div className="unified-subtabs">
                  <button className={`unified-subtab ${heroView === 'sheet' ? 'active' : ''}`} onClick={() => setHeroView('sheet')}>Character</button>
                  <button className={`unified-subtab ${heroView === 'spells' ? 'active' : ''}`} onClick={() => setHeroView('spells')}>Spells</button>
                </div>
              )}
              {heroView === 'spells' && hasSpells ? <Spellbook /> : <CharacterSheet />}
            </div>
          )}

          {activeTab === 'pack' && <Inventory />}

          {activeTab === 'chronicle' && (
            <div className="unified-pane">
              <div className="unified-subtabs">
                <button className={`unified-subtab ${chronicleView === 'threads' ? 'active' : ''}`} onClick={() => setChronicleView('threads')}>Clocks &amp; Leads</button>
                <button className={`unified-subtab ${chronicleView === 'codex' ? 'active' : ''}`} onClick={() => setChronicleView('codex')}>World Codex</button>
                <button className={`unified-subtab ${chronicleView === 'notes' ? 'active' : ''}`} onClick={() => setChronicleView('notes')}>Notes</button>
              </div>

              {chronicleView === 'threads' && (
                <div className="chronicle-threads">
                  {(state.worldClocks || []).length > 0 && (
                    <div className="clock-list">
                      <span className="quest-section-label">Living World Clocks</span>
                      {state.worldClocks.map(clock => (
                        <div key={clock.id} className="clock-card">
                          <div className="clock-card-head">
                            <strong>{clock.name}</strong>
                            <span>{clock.progress}/{clock.max}</span>
                          </div>
                          <div className="clock-bar"><i style={{ width: `${Math.min(100, (clock.progress / Math.max(1, clock.max)) * 100)}%` }} /></div>
                          <small>{clock.location}{clock.faction ? ` · ${clock.faction}` : ''}</small>
                          {clock.summary && <p>{clock.summary}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                  <QuestLog />
                </div>
              )}

              {chronicleView === 'codex' && <Codex />}

              {chronicleView === 'notes' && (
                <div className="unified-notes">
                  <p className="unified-notes-hint">Private wanderer notes (auto-saved locally; never sent to the AI).</p>
                  <textarea
                    className="player-journal-textarea"
                    rows={12}
                    value={notes}
                    onChange={handleNotesChange}
                    placeholder="Jot down rumors, NPC secrets, hex clues, or plans..."
                  />
                  <div className="unified-notes-actions">
                    <button type="button" className="btn-tiny" onClick={onOpenContext}>Inspect AI Memory</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'camp' && (
            <div className="camp-pane">
              <div className="camp-card">
                <h4>Make Camp &amp; Recover</h4>
                <p>Short rest spends Hit Dice; Long rest restores HP/slots and advances the living world by one day.</p>
                <button type="button" className="btn-primary" onClick={onOpenRest}>Open Rest &amp; Recovery</button>
              </div>
              <div className="camp-card">
                <h4>Save &amp; Load</h4>
                <p>Autosave runs every turn. Manage manual checkpoint slots anytime.</p>
                <button type="button" className="btn-ghost" onClick={onOpenSave}>Open Save Slots</button>
              </div>
              <div className="camp-card">
                <h4>Oracle of Fate</h4>
                <p>Ask yes/no fate questions whenever you want chance to decide a world detail.</p>
                <button type="button" className="btn-ghost" onClick={onOpenOracle}>Open Oracle (Ctrl+O)</button>
              </div>
              {(state.factions || []).length > 0 && (
                <div className="camp-card">
                  <h4>Regional Factions</h4>
                  <div className="camp-factions">
                    {state.factions.map(f => (
                      <div key={f.id || f.name} className="camp-faction-row">
                        <strong>{f.name}</strong>
                        <span>Standing {f.standing >= 0 ? `+${f.standing}` : f.standing}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
