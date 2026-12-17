import { useState, useEffect, useCallback, useRef } from 'react';
import { useGame } from '../context/GameContext';
import { PROVIDERS, getConfig, setProvider, setModelConfig, checkServerStatus, getQwenTuning, setQwenTuning } from '../services/ai-config';
import { QWEN_TUNING_PRESETS } from '../services/ai-adapters';
import { setAmbientVolume } from '../services/ambient';
import { isAutoUnloadEnabled, setAutoUnloadEnabled, unloadModel, loadModel } from '../services/model-control';
import { isComfyReachable, listComfyModels } from '../services/comfyui';
import { getImageSettings, setImageSettings, getComfySettings, setComfySettings } from '../services/media';
import { getLocalTtsSettings, setLocalTtsSettings } from '../services/tts-local';
import { exportCampaignBundle, importCampaignBundle } from '../services/db';
import { Store } from '../services/storage';
import { getStories } from '../data/gameData';
import { exportPrintableChronicleHtml } from '../services/chronicle-export';
import { buildMinimalPngBytes, buildCharacterCardV3Payload, writeCharacterCardPng } from '../services/card-interop';

const AMBIENT_SOUNDS = [
  { id: 'auto', label: 'Auto (Biome)', icon: '🧭' },
  { id: 'none', label: 'Off', icon: '🔇' },
  { id: 'rain', label: 'Rain', icon: '🌧' },
  { id: 'campfire', label: 'Campfire', icon: '🔥' },
  { id: 'dungeon', label: 'Dungeon', icon: '🕳' },
  { id: 'forest', label: 'Forest', icon: '🌲' },
  { id: 'harbor', label: 'Harbor', icon: '⚓' },
  { id: 'scifi', label: 'Helios Synth', icon: '💠' },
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
  const [readWidth, setReadWidth] = useState(() => {
    try { return localStorage.getItem('at_read_width') || '65'; } catch { return '65'; }
  });
  const [readFont, setReadFont] = useState(() => {
    try { return localStorage.getItem('at_read_font') || 'serif'; } catch { return 'serif'; }
  });
  const [sceneCadence, setSceneCadence] = useState(() => getImageSettings().sceneCadence || 'milestones');
  const [qwenTuning, setQwenTuningState] = useState(() => getQwenTuning());
  const [comfyCfg, setComfyCfgState] = useState(() => getComfySettings());
  const [comfyInventory, setComfyInventory] = useState({ checkpoints: [], loras: [] });
  const [localTts, setLocalTts] = useState(() => getLocalTtsSettings());
  const zipInputRef = useRef(null);

  useEffect(() => {
    listComfyModels().then((inv) => {
      setComfyInventory({ checkpoints: inv.checkpoints || [], loras: inv.loras || [] });
    }).catch(() => {});
  }, []);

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
                Start local Qwen4 with <code>npm run qwen</code> (<code>C:\llama.cpp\basalt-serve-console.ps1</code>).
                {comfyOnline !== null && (
                  <span> · Nova Furry XL (ComfyUI): <strong>{comfyOnline ? 'Online' : 'Offline (npm run comfy)'}</strong></span>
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
                  Qwen4-Heretic stays responsive across Basalt-Ada and unloads before Nova Furry XL renders on your GPU. Pick a campaign sampling &amp; reasoning preset below:
                </div>
                <span className="settings-label" style={{ marginTop: 8 }}>Qwen4-Heretic Fine-Tuning</span>
                <div className="settings-row">
                  {Object.values(QWEN_TUNING_PRESETS).map(preset => (
                    <button
                      key={preset.id}
                      className={`settings-opt ${qwenTuning.mode === preset.id ? 'active' : ''}`}
                      onClick={() => setQwenTuningState(setQwenTuning({ mode: preset.id }))}
                      title={preset.desc}
                    >
                      {preset.id === 'furry_rp' ? 'Uncensored RP' : preset.id === 'deep_campaign' ? 'Deep Think' : 'Brisk'}
                    </button>
                  ))}
                </div>
                <label className="ambient-volume-row" style={{ marginTop: 6 }}>
                  <span className="settings-label">Temp ({Number(qwenTuning.temperature || 0.82).toFixed(2)})</span>
                  <input
                    type="range"
                    min="0.5"
                    max="1.1"
                    step="0.02"
                    value={qwenTuning.temperature}
                    onChange={e => setQwenTuningState(setQwenTuning({ temperature: Number(e.target.value) }))}
                    aria-label="Qwen4 sampling temperature"
                  />
                </label>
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
            <span className="settings-label" style={{ marginTop: 8 }}>Reading Width &amp; Typeface (WCAG 2.2)</span>
            <div className="settings-row">
              {[{ id: '56', label: '56ch' }, { id: '65', label: '65ch' }, { id: '74', label: '74ch' }].map(w => (
                <button
                  key={w.id}
                  className={`settings-opt ${readWidth === w.id ? 'active' : ''}`}
                  onClick={() => {
                    setReadWidth(w.id);
                    try { localStorage.setItem('at_read_width', w.id); } catch { /* ignore */ }
                    window.dispatchEvent(new CustomEvent('arcane-reading-prefs'));
                  }}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <div className="settings-row" style={{ marginTop: 4 }}>
              {[{ id: 'serif', label: 'Serif' }, { id: 'sans', label: 'Hyperlegible' }, { id: 'dyslexic', label: 'Dyslexic' }].map(f => (
                <button
                  key={f.id}
                  className={`settings-opt ${readFont === f.id ? 'active' : ''}`}
                  onClick={() => {
                    setReadFont(f.id);
                    try { localStorage.setItem('at_read_font', f.id); } catch { /* ignore */ }
                    window.dispatchEvent(new CustomEvent('arcane-reading-prefs'));
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Image & Local TTS */}
          <div className="settings-section">
            <span className="settings-label">Scene Art Cadence</span>
            <div className="settings-row">
              {[{ id: 'milestones', label: 'Milestones' }, { id: 'every_turn', label: 'Every Turn' }, { id: 'manual', label: 'Manual' }].map(m => (
                <button
                  key={m.id}
                  className={`settings-opt ${sceneCadence === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setSceneCadence(m.id);
                    setImageSettings({ sceneCadence: m.id });
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <span className="settings-label" style={{ marginTop: 8 }}>Local Image Model &amp; Fine-Tuning (ComfyUI)</span>
            <div className="settings-row">
              {[
                { id: 'nova_furry_xl', label: 'Nova Furry XL' },
                { id: 'ideogram', label: 'Ideogram (Legacy)' },
              ].map(p => (
                <button
                  key={p.id}
                  className={`settings-opt ${comfyCfg.provider === p.id ? 'active' : ''}`}
                  onClick={() => setComfyCfgState(setComfySettings({ provider: p.id }))}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {comfyCfg.provider === 'nova_furry_xl' && (
              <>
                <label className="ai-field" style={{ marginTop: 4 }}>
                  <span>Checkpoint</span>
                  <select
                    className="setup-input"
                    value={comfyCfg.checkpoint}
                    onChange={e => setComfyCfgState(setComfySettings({ checkpoint: e.target.value }))}
                  >
                    {[...new Set([comfyCfg.checkpoint, ...(comfyInventory.checkpoints || [])].filter(Boolean))].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {comfyInventory.loras.length > 0 && (
                  <label className="ai-field" style={{ marginTop: 4 }}>
                    <span>Style / Furry LoRA ({comfyCfg.loraStrength})</span>
                    <select
                      className="setup-input"
                      value={comfyCfg.loraName || 'none'}
                      onChange={e => setComfyCfgState(setComfySettings({ loraName: e.target.value }))}
                    >
                      <option value="none">None</option>
                      {comfyInventory.loras.map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="settings-row" style={{ marginTop: 4 }}>
                  <button
                    className={`settings-opt ${comfyCfg.hiresFix !== false ? 'active' : ''}`}
                    onClick={() => setComfyCfgState(setComfySettings({ hiresFix: comfyCfg.hiresFix === false }))}
                    title="2nd-pass bislerp 1.25× latent upscale & detail sampling (~18s total on RTX 4080 SUPER)"
                  >
                    Hi-Res 2-Pass: {comfyCfg.hiresFix !== false ? 'On' : 'Off'}
                  </button>
                  <button
                    className={`settings-opt ${comfyCfg.matureVisuals ? 'active' : ''}`}
                    onClick={() => setComfyCfgState(setComfySettings({ matureVisuals: !comfyCfg.matureVisuals }))}
                  >
                    18+ Uncensored: {comfyCfg.matureVisuals ? 'On' : 'Safe'}
                  </button>
                  <button
                    className="settings-opt"
                    onClick={() => setComfyCfgState(setComfySettings({ cfg: comfyCfg.cfg >= 5.5 ? 3.5 : Number((comfyCfg.cfg + 0.5).toFixed(1)) }))}
                    title="Click to cycle Illustrious CFG scale (3.5–5.5 recommended)"
                  >
                    CFG {comfyCfg.cfg}
                  </button>
                  <button
                    className="settings-opt"
                    onClick={() => setComfyCfgState(setComfySettings({ steps: comfyCfg.steps >= 36 ? 24 : comfyCfg.steps + 4 }))}
                    title="Click to cycle sampling steps (24–36)"
                  >
                    {comfyCfg.steps} steps
                  </button>
                </div>
              </>
            )}

            <span className="settings-label" style={{ marginTop: 8 }}>Local CPU TTS (Kokoro / Piper)</span>
            <div className="settings-row">
              <button
                className={`settings-opt ${localTts.enabled ? 'active' : ''}`}
                onClick={() => {
                  const next = { ...localTts, enabled: !localTts.enabled };
                  setLocalTts(next);
                  setLocalTtsSettings({ enabled: next.enabled });
                }}
              >
                {localTts.enabled ? 'CPU TTS On' : 'CPU TTS Off'}
              </button>
              <input
                className="setup-input"
                style={{ flex: 1, minWidth: 120 }}
                value={localTts.url}
                onChange={e => {
                  const url = e.target.value;
                  setLocalTts(prev => ({ ...prev, url }));
                  setLocalTtsSettings({ url });
                }}
                placeholder="http://127.0.0.1:8880/v1/audio/speech"
                aria-label="Local CPU TTS endpoint"
              />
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
              <button
                className="settings-opt"
                onClick={async () => {
                  try {
                    const bundle = await exportCampaignBundle(state, state.username || 'adventurer');
                    const blob = new Blob([bundle.bytes], { type: 'application/zip' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = bundle.filename;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 2000);
                    dispatch('SET_TOAST', 'Exported .arcane.zip bundle');
                  } catch {
                    dispatch('SET_TOAST', 'Bundle export unavailable');
                  }
                  setTimeout(() => dispatch('SET_TOAST', null), 2400);
                  onClose();
                }}
              >
                🗜 Export .arcane.zip
              </button>
              <button
                className="settings-opt"
                onClick={() => zipInputRef.current?.click()}
              >
                📥 Import .arcane.zip
              </button>
              <input
                ref={zipInputRef}
                type="file"
                accept=".arcane.zip,.zip"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const buf = await file.arrayBuffer();
                    const { campaign, mediaCount } = await importCampaignBundle(buf);
                    const restored = Store.restore(campaign, getStories());
                    restored.username = state.username || restored.username || 'default';
                    restored.gameStarted = true;
                    restored.undoStack = [];
                    dispatch('RESTORE_STATE', restored);
                    window.dispatchEvent(new CustomEvent('arcane-state-restored', { detail: { day: restored.day || 1 } }));
                    Store.save(restored.username, 'auto', restored);
                    dispatch('SET_TOAST', `Imported bundle (${mediaCount} media assets)`);
                  } catch (err) {
                    dispatch('SET_TOAST', `Import failed: ${err?.message || 'invalid zip'}`);
                  } finally {
                    e.target.value = '';
                    setTimeout(() => dispatch('SET_TOAST', null), 2600);
                    onClose();
                  }
                }}
              />
            </div>
            <div className="settings-row" style={{ marginTop: 4 }}>
              <button
                className="settings-opt"
                onClick={() => {
                  exportPrintableChronicleHtml(state);
                  dispatch('SET_TOAST', 'Illustrated book HTML exported');
                  setTimeout(() => dispatch('SET_TOAST', null), 2400);
                  onClose();
                }}
              >
                📖 Book HTML
              </button>
              <button
                className="settings-opt"
                onClick={() => {
                  const png = writeCharacterCardPng(buildMinimalPngBytes(), buildCharacterCardV3Payload(state));
                  const blob = new Blob([png], { type: 'image/png' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${String(state.character?.name || 'hero').replace(/[^a-z0-9]+/gi, '_')}.ccv3.png`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 2000);
                  dispatch('SET_TOAST', 'Exported SillyTavern CCv3 PNG Card');
                  setTimeout(() => dispatch('SET_TOAST', null), 2400);
                  onClose();
                }}
              >
                🪪 CCv3 Card PNG
              </button>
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
