import { useState, useCallback, useEffect, useRef } from 'react';
import { useGame } from '../context/GameContext';
import Sidebar from './Sidebar';
import NarrativeDisplay from './NarrativeDisplay';
import CommandInput from './CommandInput';
import TutorialOverlay from './TutorialOverlay';
import { narrate, generateItem, generateCodexEntries, Dice, parseStateBlock } from '../services/ai';
import { Store } from '../services/storage';
import { getStories } from '../data/gameData';

export default function GameScreen() {
  const { state, dispatch } = useGame();
  const [sidebarTab, setSidebarTab] = useState('character');
  const [panelOpen, setPanelOpen] = useState(true);
  const initialNarrationDone = useRef(false);

  // Initial narration
  useEffect(() => {
    if (initialNarrationDone.current) return;
    initialNarrationDone.current = true;
    const startNarration = async () => {
      dispatch('SET_LOADING', true);
      try {
        const text = await narrate(state, 'look around');
        const { prose, updates } = parseStateBlock(text);
        dispatch('ADD_NARRATION', { text: prose || text });
        applyStateUpdates(updates, state);
        parseNarrativeText(prose || text, state);
      } catch (_err) {
        dispatch('ADD_NARRATION', {
          text: `You awaken in a strange place. The air is thick with mystery and the scent of adventure. Before you lies a world waiting to be explored. What do you do?`,
        });
      } finally {
        dispatch('SET_LOADING', false);
      }
    };
    startNarration();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard shortcuts
  useEffect(() => {
    const handle = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const tabMap = { 'i': 'inventory', 'c': 'character', 'q': 'quests', 'l': 'codex' };
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        dispatch('SET_MODAL', null);
      } else if (tabMap[key]) {
        if (!panelOpen) setPanelOpen(true);
        setSidebarTab(tabMap[key]);
        e.preventDefault();
      } else if (key === 'm') {
        dispatch('SET_MODAL', state.activeModal === 'map' ? null : 'map');
        e.preventDefault();
      } else if (key === 'j') {
        dispatch('SET_MODAL', state.activeModal === 'journal' ? null : 'journal');
        e.preventDefault();
      } else if (key === 'p') {
        setPanelOpen(p => !p);
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [state.activeModal, dispatch, panelOpen]);

  const applyStateUpdates = useCallback((updates, currentState) => {
    updates.forEach(u => {
      switch (u.type) {
        case 'QUEST_UPDATE':
          dispatch('ADD_QUEST', { title: u.title, status: u.status, objectives: u.detail ? [{ text: u.detail, done: u.status === 'completed' }] : [] });
          break;
        case 'FLAG':
          dispatch('SET_FLAG', { key: u.key, value: u.value });
          if (u.key === 'act_transition') dispatch('SET_ACT', parseInt(u.value, 10) || 2);
          break;
        case 'SCENE_TYPE':
          dispatch('SET_SCENE_TYPE', u.value);
          break;
        case 'LOCATION':
          dispatch('SET_LOCATION', u.value);
          break;
        case 'NPC':
          dispatch('ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: u.description } });
          break;
        case 'ITEM':
          generateItem(currentState, u.description).then(item => { if (item) dispatch('ADD_ITEM', item); });
          break;
        case 'XP': {
          const actMult = currentState.act === 3 ? 2 : currentState.act === 2 ? 1.5 : 1;
          dispatch('ADD_XP', Math.floor(u.amount * actMult));
          break;
        }
        case 'PUZZLE':
          dispatch('ADD_PUZZLE_NODE', { id: u.value.toLowerCase().replace(/[^a-z0-9]+/g, '_'), description: u.value });
          break;
        case 'END_GAME':
          dispatch('SET_TOAST', 'Your adventure has reached its end. Save to preserve your legend.');
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
          break;
        case 'BEAT':
          dispatch('SET_FLAG', { key: `beat_${u.value.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, value: true });
          break;
        default:
          break;
      }
    });
  }, [dispatch]);

  const detectSceneType = useCallback((text, cmd) => {
    const combatWords = ['attack', 'strike', 'fight', 'slash', 'stab', 'shoot', 'combat', 'battle', 'weapon', 'sword', 'bow', 'spell', 'fireball', 'bolt'];
    const dialogueWords = ['talk', 'speak', 'ask', 'tell', 'say', 'reply', 'respond', 'convince', 'persuade', 'discuss'];
    const downtimeWords = ['rest', 'sleep', 'camp', 'meditate', 'craft', 'repair', 'heal', 'recover', 'wait'];
    const combined = (cmd + ' ' + text).toLowerCase();
    if (combatWords.some(w => combined.includes(w))) return 'combat';
    if (dialogueWords.some(w => combined.includes(w))) return 'dialogue';
    if (downtimeWords.some(w => combined.includes(w))) return 'downtime';
    return 'exploration';
  }, []);

  const parseNarrativeText = useCallback((text, currentState) => {
    const itemMatch = text.match(/\[ITEM\]\s*(.+)/i);
    if (itemMatch) {
      generateItem(currentState, itemMatch[1]).then(item => {
        if (item) dispatch('ADD_ITEM', item);
      });
    }
    const npcMatch = text.match(/\[NPC\]\s*(.+?):\s*(.+)/i);
    if (npcMatch) {
      dispatch('ADD_CODEX', { category: 'npcs', entry: { name: npcMatch[1].trim(), description: npcMatch[2].trim() } });
    }
    const locMatch = text.match(/\[LOCATION\]\s*(.+?):\s*(.+)/i);
    if (locMatch) {
      dispatch('ADD_CODEX', { category: 'locations', entry: { name: locMatch[1].trim(), description: locMatch[2].trim() } });
      dispatch('SET_LOCATION', locMatch[1].trim());
    }
    generateCodexEntries(currentState, text).then(entries => {
      entries.forEach(entry => {
        dispatch('ADD_CODEX', { category: entry.category, entry: { name: entry.name, description: entry.description } });
      });
    });
    if (text.length > 100) {
      const xpGain = Math.min(20, Math.floor(text.length / 50) + Math.floor(Math.random() * 5));
      dispatch('ADD_XP', xpGain);
    }
  }, [dispatch]);

  const handleCommand = useCallback(async (cmd) => {
    const roll = Dice.consume() || Dice.d20();
    const rollStr = Dice.format(roll);
    dispatch('ADD_ACTION', { text: rollStr ? `${cmd} ${rollStr}` : cmd });
    dispatch('SET_LOADING', true);
    try {
      const text = await narrate(state, cmd);
      const { prose, updates } = parseStateBlock(text);
      dispatch('ADD_NARRATION', { text: prose || text });
      applyStateUpdates(updates, state);

      // Heuristic scene detection if AI didn't set it
      const sceneSet = updates.find(u => u.type === 'SCENE_TYPE');
      if (!sceneSet) {
        const detected = detectSceneType(prose || text, cmd);
        dispatch('SET_SCENE_TYPE', detected);
      }

      parseNarrativeText(prose || text, state);
    } catch (err) {
      dispatch('ADD_SYSTEM', { text: `Error: ${err.message}` });
    } finally {
      dispatch('SET_LOADING', false);
    }
  }, [state, dispatch, parseNarrativeText, applyStateUpdates, detectSceneType]);

  const handleUndo = useCallback(() => {
    const h = state.history;
    if (h.length < 2) return;
    let lastActionIdx = -1;
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].type === 'action') { lastActionIdx = i; break; }
    }
    if (lastActionIdx <= 0) return;
    const newHistory = h.slice(0, lastActionIdx);
    const prevTurn = newHistory.filter(e => e.type === 'action').length;
    dispatch('RESTORE_STATE', { ...state, history: newHistory, turn: prevTurn });
    dispatch('SET_TOAST', 'Undid last turn');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [state, dispatch]);

  const canUndo = state.history.filter(e => e.type === 'action').length > 1;

  const handleSave = (slot) => {
    Store.save(state.username, slot, state);
    dispatch('SET_TOAST', 'Saved!');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

  const handleLoad = (slot) => {
    const data = Store.load(state.username, slot);
    if (data) {
      const restored = Store.restore(data, getStories());
      dispatch('RESTORE_STATE', restored);
      dispatch('SET_MODAL', null);
      dispatch('SET_TOAST', 'Loaded!');
      setTimeout(() => dispatch('SET_TOAST', null), 2000);
    }
  };

  const c = state.character;
  const xpForNext = state.level * 100;
  const hpPct = Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100));
  const activeQuests = state.quests?.active?.length || 0;

  return (
    <>
      {/* Mini Status Bar */}
      <div className="status-bar">
        <div className="status-item">
          <span className="status-label">HP</span>
          <div className="status-hp-bar">
            <div className="status-hp-fill" style={{ width: `${hpPct}%` }} />
          </div>
          <span className={`status-value ${hpPct < 30 ? 'danger' : 'green'}`}>
            {c.hp}/{c.maxHp}
          </span>
        </div>
        <div className="status-item">
          <span className="status-label">Lv</span>
          <span className="status-value gold">{state.level}</span>
        </div>
        <div className="status-item">
          <span className="status-label">XP</span>
          <span className="status-value">{state.xp}/{xpForNext}</span>
        </div>
        <div className="status-item">
          <span className="status-label">Turn</span>
          <span className="status-value">{state.turn}</span>
        </div>
        <div className="status-item">
          <span className="status-icon">📍</span>
          <span className="status-value">{state.currentLocation}</span>
        </div>
        {activeQuests > 0 && (
          <div className="status-item">
            <span className="status-icon">📜</span>
            <span className="status-value gold">{activeQuests} quest{activeQuests > 1 ? 's' : ''}</span>
          </div>
        )}
      </div>

      <div className="game-screen">
        <main className="game-main">
          <NarrativeDisplay />
          <CommandInput
            onCommand={handleCommand}
            onUndo={handleUndo}
            canUndo={canUndo}
            disabled={state.loading}
          />
        </main>

        <Sidebar
          activeTab={sidebarTab}
          onTabChange={setSidebarTab}
          collapsed={!panelOpen}
        />

        <button
          className="panel-toggle"
          onClick={() => setPanelOpen(!panelOpen)}
          title={panelOpen ? 'Collapse panel (P)' : 'Expand panel (P)'}
        >
          {panelOpen ? '◀' : '▶'}
        </button>
      </div>

      {state.activeModal === 'save' && (
        <SaveLoadModal onSave={handleSave} onLoad={handleLoad} onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'help' && (
        <HelpModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'map' && (
        <MapModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'journal' && (
        <JournalModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {!state.tutorialSeen && (
        <TutorialOverlay onClose={() => dispatch('SET_TUTORIAL_SEEN')} />
      )}

      {state.toast && <div className="toast">{state.toast}</div>}
    </>
  );
}

function SaveLoadModal({ onSave, onLoad, onClose }) {
  const { state } = useGame();
  const saves = Object.entries(Store.get(state.username)).filter(([k]) => k.startsWith('slot_'));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Save / Load</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="save-slots">
          {(() => {
            const allSlots = new Set([1, 2, 3, 4, 5]);
            saves.forEach(([k]) => { const n = parseInt(k.replace('slot_', ''), 10); if (!isNaN(n)) allSlots.add(n); });
            return [...allSlots].sort((a, b) => a - b);
          })().map(slot => {
            const key = `slot_${slot}`;
            const data = saves.find(([k]) => k === key);
            return (
              <div key={slot} className="save-slot">
                <div className="save-slot-num">Slot {slot}</div>
                {data ? (
                  <div className="save-slot-info">
                    <span>{data[1].character?.name}</span>
                    <span>Turn {data[1].turn}, Lv {data[1].level}</span>
                    <span className="save-date">{new Date(data[1].savedAt).toLocaleDateString()}</span>
                  </div>
                ) : (
                  <div className="save-slot-empty">Empty</div>
                )}
                <div className="save-slot-actions">
                  <button className="btn-tiny" onClick={() => onSave(slot)}>Save</button>
                  {data && <button className="btn-tiny" onClick={() => { if (window.confirm('Load this save? Current progress will be lost.')) onLoad(slot); }}>Load</button>}
                  {data && <button className="btn-tiny danger" onClick={() => { Store.delete(state.username, slot); onClose(); }}>Del</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function HelpModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Help & Shortcuts</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="help-content">
          <p>Type commands to interact with the world. The AI Game Master will narrate your story.</p>
          <h3>Panels</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>C</kbd></td><td>Character sheet</td></tr>
              <tr><td><kbd>I</kbd></td><td>Inventory</td></tr>
              <tr><td><kbd>Q</kbd></td><td>Quest log</td></tr>
              <tr><td><kbd>L</kbd></td><td>Codex / Lore</td></tr>
              <tr><td><kbd>P</kbd></td><td>Toggle right panel</td></tr>
            </tbody>
          </table>
          <h3>Modals</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>M</kbd></td><td>World Map</td></tr>
              <tr><td><kbd>J</kbd></td><td>Journal / History</td></tr>
              <tr><td><kbd>Esc</kbd></td><td>Close any modal</td></tr>
            </tbody>
          </table>
          <h3>Input</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>↑↓</kbd></td><td>Command history</td></tr>
              <tr><td><kbd>Tab</kbd></td><td>Autocomplete</td></tr>
              <tr><td><kbd>Ctrl+Z</kbd></td><td>Undo last turn</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function MapModal({ onClose }) {
  const { state } = useGame();
  const locations = state.codex?.locations || [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content map-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>World Map</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="map-container">
          <div className="map-current">
            <span className="map-you-are">You are at</span>
            <span className="map-current-loc">{state.currentLocation}</span>
          </div>
          <div className="map-grid">
            {locations.length === 0 && (
              <div className="map-empty">
                <p>No locations discovered yet.</p>
                <p className="map-hint">Explore the world to reveal locations on your map.</p>
              </div>
            )}
            {locations.map((loc, i) => (
              <div key={i} className={`map-node ${loc.name === state.currentLocation ? 'current' : ''}`}>
                <div className="map-node-dot" />
                <span className="map-node-name">{loc.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function JournalModal({ onClose }) {
  const { state } = useGame();
  const history = state.history || [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content journal-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Journal</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="journal-container">
          <div className="journal-meta">
            <span>Turn {state.turn}</span>
            <span>Level {state.level}</span>
            <span>{state.currentLocation}</span>
          </div>
          <div className="journal-entries">
            {history.length === 0 && <div className="journal-empty">Your journey is just beginning.</div>}
            {history.map((entry, i) => (
              <div key={i} className={`journal-entry journal-${entry.type}`}>
                <span className="journal-turn">T{entry.turn}</span>
                <span className="journal-text">
                  {entry.type === 'action' ? '> ' : ''}{entry.text.slice(0, 150)}{entry.text.length > 150 ? '...' : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
