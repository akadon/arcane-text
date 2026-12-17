import { useState, useEffect, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { PROVIDERS, getConfig, setProvider, setModelConfig, checkServerStatus } from '../services/ai-config';
import { setAmbientVolume } from '../services/ambient';
import { isAutoUnloadEnabled, setAutoUnloadEnabled, unloadModel, loadModel } from '../services/model-control';
import { isComfyReachable } from '../services/comfyui';

const AMBIENT_SOUNDS = [
  { id: 'none', label: 'Off', icon: '🔇' },
  { id: 'rain', label: 'Rain', icon: '🌧' },
  { id: 'campfire', label: 'Campfire', icon: '🔥' },
  { id: 'dungeon', label: 'Dungeon', icon: '🕳' },
  { id: 'forest', label: 'Forest', icon: '🌲' },
  { id: 'tavern', label: 'Tavern', icon: '🍺' },
];

const SHORTCUTS = [
  { keys: '1 / 2 / 3', desc: 'Choose forward action' },
  { keys: 'C', desc: 'Hero & spells drawer' },
  { keys: 'I', desc: 'Pack & crafting drawer' },
  { keys: 'Q', desc: 'Chronicle, clocks & notes' },
  { keys: 'R', desc: 'Camp, rest & factions' },
  { keys: 'M', desc: 'Expand Living World Atlas' },
  { keys: 'W', desc: 'AI Workspace & memory' },
  { keys: 'Ctrl+O', desc: 'Oracle of Fate' },
  { keys: 'Ctrl+S', desc: 'Save / Load slots' },
  { keys: 'Ctrl+Z', desc: 'Undo last turn' },
  { keys: 'Ctrl+A', desc: 'Achievements' },
  { keys: '?', desc: 'Shortcuts & guide' },
  { keys: 'Esc', desc: 'Close panels' },
];

export default function SettingsDrawer({ onClose, onSave, onExport }) {
  const { state, dispatch } = useGame();
  const { theme, fontSize, narrativeVerbosity, ambientSound } = state;

  const [ai, setAi] = useState(() => getConfig());
  const [status, setStatus] = useState({ kind: 'idle', text: '' });
  const [dirty, setDirty] = useState(false);
  const [ambientVolume, setAmbientVolumeState] = useState(0.5);
  const [autoUnload, setAutoUnloadState] = useState(() => isAutoUnloadEnabled());
  const [modelBusy, setModelBusy] = useState(false);
  const [comfyOnline, setComfyOnline] = useState(null);

  const loadConfig = useCallback(() => {
    const cfg = getConfig();
    setAi(cfg);
    setDirty(false);
    return cfg;
  }, []);

  const testConnection = useCallback(async (cfg = ai) => {
    setStatus({ kind: 'checking', text: 'Checking…' });
    const result = await checkServerStatus({ baseUrl: cfg.baseUrl, provider: cfg.provider, apiKey: cfg.apiKey });
    if (result.online) {
      const model = result.model ? ` · ${result.model}` : '';
      const ctx = result.context ? ` · ${Math.round(result.context / 1024)}K ctx` : '';
      const models = result.models?.length ? ` · ${result.models.slice(0, 3).join(', ')}` : '';
      const unloaded = result.loaded === false;
      setStatus({
        kind: unloaded ? 'idle' : 'ok',
        text: unloaded ? `Unloaded — loads on your next turn${model}${ctx}` : `Online${model}${ctx}${models}`,
      });
    } else {
      setStatus({ kind: 'error', text: `Offline — ${result.reason || 'unreachable'}` });
    }
    return result;
  }, [ai]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        testConnection();
        isComfyReachable().then(ok => { if (!cancelled) setComfyOnline(ok); }).catch(() => {});
      }
    });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const chooseProvider = (id) => {
    setProvider(id);
    const cfg = loadConfig();
    setStatus({ kind: 'idle', text: '' });
    testConnection(cfg);
  };

  const saveAi = () => {
    setModelConfig({ apiKey: ai.apiKey, baseUrl: ai.baseUrl, model: ai.model });
    setDirty(false);
    testConnection(ai);
    dispatch('SET_TOAST', 'AI settings saved');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

  const providerMeta = PROVIDERS[ai.provider] || {};
  const isLocal = !!providerMeta.local;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="settings-drawer">
        <div className="settings-header">
          <span className="settings-title">Settings</span>
          <button className="settings-close" onClick={onClose} aria-label="Close settings">&times;</button>
        </div>

        <div className="settings-body">
          {/* AI provider */}
          <div className="settings-section">
            <span className="settings-label">AI Game Master</span>
            <div className="ai-provider-grid">
              {Object.entries(PROVIDERS).map(([id, p]) => (
                <button
                  key={id}
                  className={`settings-opt ${ai.provider === id ? 'active' : ''}`}
                  onClick={() => chooseProvider(id)}
                  title={p.description || p.label}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className={`ai-status ${status.kind}`}>
              <span className="ai-status-dot" />
              {status.text || 'Not checked'}
            </div>
            {isLocal && ai.provider === 'qwen' && (
              <div className="ai-hint">
                Start local Qwen with <code>npm run qwen</code> (or <code>G:\start-model.bat</code>).
                {comfyOnline !== null && (
                  <span> · Ideogram art server: <strong>{comfyOnline ? 'Online' : 'Offline (npm run comfy)'}</strong></span>
                )}
              </div>
            )}
            <label className="ai-field">
              <span>Endpoint</span>
              <input
                className="setup-input"
                value={ai.baseUrl}
                onChange={(e) => { setAi({ ...ai, baseUrl: e.target.value }); setDirty(true); }}
                placeholder="http://127.0.0.1:8080/v1/chat/completions"
                spellCheck={false}
              />
            </label>
            <label className="ai-field">
              <span>Model</span>
              <input
                className="setup-input"
                value={ai.model}
                onChange={(e) => { setAi({ ...ai, model: e.target.value }); setDirty(true); }}
                placeholder="Qwen4-35B-A3B"
                spellCheck={false}
              />
            </label>
            {!isLocal && (
              <label className="ai-field">
                <span>API Key</span>
                <input
                  className="setup-input"
                  type="password"
                  value={ai.apiKey}
                  onChange={(e) => { setAi({ ...ai, apiKey: e.target.value }); setDirty(true); }}
                  placeholder="sk-…"
                  spellCheck={false}
                />
              </label>
            )}
            <div className="settings-row" style={{ marginTop: 2 }}>
              <button className="settings-opt" onClick={() => testConnection()}>Test</button>
              <button className="settings-opt active" onClick={saveAi} disabled={!dirty}>Save</button>
            </div>
          </div>

          {ai.provider === 'qwen' && (
            <>
              <div className="settings-divider" />
              <div className="settings-section">
                <span className="settings-label">Local Model Memory</span>
                <div className="settings-row">
                  <button
                    className={`settings-opt ${autoUnload ? 'active' : ''}`}
                    onClick={() => { setAutoUnloadState(true); setAutoUnloadEnabled(true); }}
                  >
                    Unload after each turn
                  </button>
                  <button
                    className={`settings-opt ${!autoUnload ? 'active' : ''}`}
                    onClick={() => { setAutoUnloadState(false); setAutoUnloadEnabled(false); }}
                  >
                    Keep loaded
                  </button>
                </div>
                <div className="ai-hint">
                  Qwen unloads after 30 seconds of inactivity. Focusing the input or hovering an action preloads it, and the app warms Qwen again automatically after a local image finishes, so the next turn usually starts instantly. Local Ideogram images still unload Qwen while they render.
                </div>
                <div className="settings-row" style={{ marginTop: 2 }}>
                  <button
                    className="settings-opt"
                    disabled={modelBusy}
                    onClick={async () => {
                      setModelBusy(true);
                      const result = await unloadModel();
                      await testConnection();
                      setModelBusy(false);
                      dispatch('SET_TOAST', result.ok ? 'Local model unloaded' : `Unload: ${result.error || 'busy'}`);
                      setTimeout(() => dispatch('SET_TOAST', null), 2500);
                    }}
                  >
                    {modelBusy ? '…' : 'Unload now'}
                  </button>
                  <button
                    className="settings-opt"
                    disabled={modelBusy}
                    onClick={async () => {
                      setModelBusy(true);
                      const result = await loadModel();
                      await testConnection();
                      setModelBusy(false);
                      dispatch('SET_TOAST', result.ok ? 'Local model loaded' : `Load: ${result.error || 'busy'}`);
                      setTimeout(() => dispatch('SET_TOAST', null), 2500);
                    }}
                  >
                    {modelBusy ? '…' : 'Load now'}
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="settings-divider" />

          {/* Theme */}
          <div className="settings-section">
            <span className="settings-label">Theme</span>
            <div className="settings-row">
              <button
                className={`settings-opt ${theme === 'dark' ? 'active' : ''}`}
                onClick={() => dispatch('SET_THEME', 'dark')}
              >
                🌙 Dark
              </button>
              <button
                className={`settings-opt ${theme === 'light' ? 'active' : ''}`}
                onClick={() => dispatch('SET_THEME', 'light')}
              >
                ☀ Light
              </button>
            </div>
          </div>

          {/* Font size */}
          <div className="settings-section">
            <span className="settings-label">Font Size</span>
            <div className="settings-row">
              {['small', 'medium', 'large'].map(s => (
                <button
                  key={s}
                  className={`settings-opt ${fontSize === s ? 'active' : ''}`}
                  onClick={() => dispatch('SET_FONT_SIZE', s)}
                >
                  {s === 'small' ? 'A-' : s === 'large' ? 'A+' : 'Aa'}
                </button>
              ))}
            </div>
          </div>

          {/* Narrative verbosity */}
          <div className="settings-section">
            <span className="settings-label">Story Detail</span>
            <div className="settings-row">
              {[
                { key: 'classic', label: 'Brief' },
                { key: 'enhanced', label: 'Standard' },
                { key: 'literary', label: 'Rich' },
              ].map(({ key, label }) => (
                <button
                  key={key}
                  className={`settings-opt ${narrativeVerbosity === key ? 'active' : ''}`}
                  onClick={() => dispatch('SET_NARRATIVE_VERBOSITY', key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div className="settings-section">
            <span className="settings-label">Difficulty</span>
            <div className="settings-row">
              {['Easy', 'Medium', 'Hard'].map(d => (
                <button
                  key={d}
                  className={`settings-opt ${state.difficulty === d ? 'active' : ''}`}
                  onClick={() => dispatch('SET_DIFFICULTY', d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Ambient sound */}
          <div className="settings-section">
            <span className="settings-label">Ambient Sound</span>
            <div className="ambient-row">
              {AMBIENT_SOUNDS.map(s => (
                <button
                  key={s.id}
                  className={`ambient-opt ${ambientSound === s.id ? 'active' : ''}`}
                  onClick={() => dispatch('SET_AMBIENT_SOUND', s.id)}
                  title={s.label}
                >
                  {s.icon}
                </button>
              ))}
            </div>
            <label className="ambient-volume-row">
              <span className="settings-label">Volume</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={ambientVolume}
                onChange={e => {
                  const value = Number(e.target.value);
                  setAmbientVolumeState(value);
                  setAmbientVolume(value);
                }}
                aria-label="Ambient sound volume"
              />
            </label>
          </div>

          <div className="settings-divider" />

          {/* Actions */}
          <div className="settings-section">
            <span className="settings-label">Game</span>
            <div className="settings-row">
              <button className="settings-opt" onClick={() => { onSave(); onClose(); }}>
                💾 Save
              </button>
              <button className="settings-opt" onClick={() => { onExport(); onClose(); }}>
                📄 Export
              </button>
            </div>
            <div className="settings-row" style={{ marginTop: 4 }}>
              <button className="settings-opt" onClick={() => { dispatch('SET_MODAL', 'achievements'); onClose(); }}>
                🏆 Achievements
              </button>
            </div>
            <button
              className="settings-opt danger"
              style={{ marginTop: 4 }}
              onClick={() => {
                if (window.confirm('Start a new game? Unsaved progress will be lost.')) {
                  window.location.reload();
                }
              }}
            >
              ✦ New Game
            </button>
          </div>

          <div className="settings-divider" />

          {/* Shortcuts */}
          <div className="settings-section">
            <span className="settings-label">Shortcuts</span>
            {SHORTCUTS.map(s => (
              <div key={s.keys} className="settings-shortcut">
                <kbd>{s.keys}</kbd>
                <span>{s.desc}</span>
              </div>
            ))}
          </div>

          <div className="settings-divider" />

          {/* Game Stats */}
          <div className="settings-section">
            <span className="settings-label">Session Stats</span>
            <div className="settings-shortcut">
              <span>Turns</span>
              <span>{state.turn}</span>
            </div>
            <div className="settings-shortcut">
              <span>Quests completed</span>
              <span>{state.quests?.completed?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>Locations discovered</span>
              <span>{state.codex?.locations?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>NPCs met</span>
              <span>{state.codex?.npcs?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>Achievements</span>
              <span>{state.achievements?.length || 0}</span>
            </div>
            <div className="settings-shortcut">
              <span>Gold</span>
              <span>{state.resources?.gold || 0}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
