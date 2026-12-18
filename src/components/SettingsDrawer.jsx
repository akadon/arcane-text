import { useState, useEffect, useRef } from 'react';
import { useGame } from '../context/GameContext';
import {
  getConfig,
  getNarratorPrefs,
  setNarratorPrefs,
  getUsage,
  checkServerStatus,
  NARRATOR_MODELS,
  SAMPLING_PRESETS,
} from '../services/ai-config';
import { setAmbientVolume } from '../services/ambient';
import {
  COMFY_QUALITY_PRESETS,
  COMFY_SAMPLERS,
  COMFY_SCHEDULERS,
  freeComfyModels,
  interruptComfy,
  isComfyReachable,
  listComfyModels,
} from '../services/comfyui';
import {
  applyComfyPreset,
  generateCharacterPortraitPrompt,
  generateSceneImagePrompt,
  getComfySettings,
  getImageSettings,
  requestImage,
  setComfySettings,
  setImageSettings,
} from '../services/media';
import {
  PREDICTION_TYPES,
  PROMPT_FAMILIES,
  RENDER_MODES,
  RESOLUTION_LOCKS,
  adaptPromptForFamily,
  checkLoraCompatibility,
  detectPredictionType,
  detectPromptFamily,
  getModeOverrides,
  resetModeOverrides,
  resolveRenderProfile,
  setModeOverride,
} from '../services/render-profiles';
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

export default function SettingsDrawer({ onClose, onSave, onExport, onHome, leaving }) {
  const { state, dispatch } = useGame();
  const { theme, fontSize, narrativeVerbosity, ambientSound } = state;

  const ai = getConfig();
  const usage = getUsage(ai.provider);
  const [status, setStatus] = useState(null);
  const utilityUsage = getUsage(status?.utility || 'commandcode');
  const [ambientVolume, setAmbientVolumeState] = useState(0.5);
  const [comfyOnline, setComfyOnline] = useState(null);
  const [readWidth, setReadWidth] = useState(() => {
    try { return localStorage.getItem('at_read_width') || '65'; } catch { return '65'; }
  });
  const [readFont, setReadFont] = useState(() => {
    try { return localStorage.getItem('at_read_font') || 'serif'; } catch { return 'serif'; }
  });
  const [sceneCadence, setSceneCadence] = useState(() => getImageSettings().sceneCadence || 'milestones');
  const [comfyCfg, setComfyCfgState] = useState(() => getComfySettings());
  const [narratorPrefs, setNarratorPrefsState] = useState(() => getNarratorPrefs());
  const [modeOverrides, setModeOverridesState] = useState(() => getModeOverrides());
  const [testMode, setTestMode] = useState('default');
  const [abBaseline, setAbBaseline] = useState(false);
  const [comfyInventory, setComfyInventory] = useState({ checkpoints: [], loras: [], vaes: [] });
  const [comfyTest, setComfyTest] = useState(null);
  const [localTts, setLocalTts] = useState(() => getLocalTtsSettings());
  const zipInputRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    listComfyModels().then((inv) => {
      if (mountedRef.current) {
        setComfyInventory({ checkpoints: inv.checkpoints || [], loras: inv.loras || [], vaes: inv.vaes || [] });
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let current = true;
    checkServerStatus().then(result => { if (current) setStatus(result); });
    isComfyReachable().then(ok => { if (current) setComfyOnline(ok); }).catch(() => {});
    return () => { current = false; };
  }, []);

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

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="settings-drawer">
        <div className="settings-header">
          <span className="settings-title">Settings</span>
          <button className="settings-close" onClick={onClose} aria-label="Close settings">&times;</button>
        </div>

        <div className="settings-body">
          <section className="settings-section narrator-settings" aria-label="Narration and art">
            <span className="settings-label">AI Game Master</span>
            <div className="provider-line">
              <strong>{ai.label}</strong>
              <span role="status">{!status ? 'Checking…' : !status.connected ? 'Server offline'
                : status.configured ? 'Key saved' : 'Key missing'}</span>
            </div>
            <p>Story, dialogue and scene hints use your campaign context. AI play uses credits.</p>
            <p>{usage.replies} replies this session{usage.tokens ? ` · ${usage.tokens.toLocaleString()} reported tokens` : ''}</p>

            <label className="ai-field" style={{ marginTop: 6 }}>
              <span>Narrator Model</span>
              <select
                className="setup-input"
                value={narratorPrefs.model}
                onChange={e => setNarratorPrefsState(setNarratorPrefs({ model: e.target.value }))}
              >
                {NARRATOR_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
            <span className="settings-label" style={{ marginTop: 6 }}>Prose Sampling</span>
            <div className="settings-row">
              {Object.values(SAMPLING_PRESETS).map(sp => (
                <button
                  key={sp.id}
                  className={`settings-opt ${narratorPrefs.samplingPreset === sp.id ? 'active' : ''}`}
                  title={sp.desc}
                  onClick={() => setNarratorPrefsState(setNarratorPrefs({ samplingPreset: sp.id }))}
                >
                  {sp.label}
                </button>
              ))}
            </div>
            {status && !status.configured && <p>Run <code>npm run setup:text</code> on this PC and restart the game server.</p>}
            <div className="provider-line utility-status">
              <strong>{status?.utility === 'custom' ? 'Custom provider' : 'Command Code'}</strong>
              <span role="status">{!status ? 'Checking…' : !status.connected ? 'Server offline'
                : status.light ? 'Key saved' : 'Key missing'}</span>
            </div>
            <p>Gear reviews use visible stats, equipment slots, HP and combat status. Rules and potion tips use preset topics.</p>
            <p>{utilityUsage.replies} replies this session{utilityUsage.tokens ? ` · ${utilityUsage.tokens.toLocaleString()} reported tokens` : ''}</p>
            {status?.connected && !status.light && <p>Run <code>npm run setup:commandcode</code> and restart the game server.</p>}
            <div className="provider-line"><strong>Local art · ComfyUI</strong>
              <span>{comfyOnline === null ? 'Checking…' : comfyOnline ? 'Online' : 'Offline'}</span>
            </div>
            <p>Start art with <code>npm run comfy</code>. You can play while the image renders.</p>
          </section>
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
                <span className="settings-label" style={{ marginTop: 6 }}>Quality Preset (RTX 4080 SUPER)</span>
                <div className="settings-row">
                  {Object.values(COMFY_QUALITY_PRESETS).map(p => (
                    <button
                      key={p.id}
                      className={`settings-opt ${comfyCfg.preset === p.id ? 'active' : ''}`}
                      title={p.desc}
                      onClick={() => setComfyCfgState(applyComfyPreset(p.id))}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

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

                <div className="settings-comfy-grid">
                  <label className="ai-field">
                    <span>Sampler</span>
                    <select
                      className="setup-input"
                      value={comfyCfg.sampler || 'euler_ancestral'}
                      onChange={e => setComfyCfgState(setComfySettings({ sampler: e.target.value, preset: 'custom' }))}
                    >
                      {COMFY_SAMPLERS.map(s => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ai-field">
                    <span>Scheduler</span>
                    <select
                      className="setup-input"
                      value={comfyCfg.scheduler || 'karras'}
                      onChange={e => setComfyCfgState(setComfySettings({ scheduler: e.target.value, preset: 'custom' }))}
                    >
                      {COMFY_SCHEDULERS.map(s => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="settings-comfy-grid" style={{ marginTop: 4 }}>
                  <label className="ai-field">
                    <span>Resolution Lock</span>
                    <select
                      className="setup-input"
                      value={comfyCfg.resolutionLock || 'by_slot'}
                      onChange={e => setComfyCfgState(setComfySettings({ resolutionLock: e.target.value }))}
                    >
                      {Object.values(RESOLUTION_LOCKS).map(rl => (
                        <option key={rl.id} value={rl.id}>{rl.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ai-field">
                    <span>Hi-Res Output Size</span>
                    <select
                      className="setup-input"
                      value={comfyCfg.lockOutputResolution !== false ? 'locked' : 'upscaled'}
                      onChange={e => setComfyCfgState(setComfySettings({ lockOutputResolution: e.target.value === 'locked' }))}
                    >
                      <option value="locked">Locked SSAA (Exact Size)</option>
                      <option value="upscaled">Keep Upscaled (1.25×/1.35×)</option>
                    </select>
                  </label>
                </div>

                <label className="ai-field" style={{ marginTop: 4 }}>
                  <span>VAE</span>
                  <select
                    className="setup-input"
                    value={comfyCfg.useBakedVae ? '__baked__' : (comfyCfg.vae || 'sdxl_vae.safetensors')}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '__baked__') setComfyCfgState(setComfySettings({ useBakedVae: true }));
                      else setComfyCfgState(setComfySettings({ useBakedVae: false, vae: val }));
                    }}
                  >
                    <option value="__baked__">Checkpoint Baked VAE</option>
                    {[...new Set([comfyCfg.vae || 'sdxl_vae.safetensors', ...(comfyInventory.vaes || [])].filter(Boolean))].map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </label>

                {comfyInventory.loras.length > 0 && (() => {
                  const globalLoraCheck = checkLoraCompatibility(comfyCfg.loraName, comfyCfg.checkpoint);
                  return (
                    <>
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
                      {!globalLoraCheck.compatible && (
                        <p className="settings-lora-warn" role="alert">⚠ {globalLoraCheck.warning}</p>
                      )}
                    </>
                  );
                })()}

                <div className="settings-row" style={{ marginTop: 6 }}>
                  <button
                    className={`settings-opt ${comfyCfg.hiresFix !== false ? 'active' : ''}`}
                    onClick={() => {
                      if (comfyCfg.hiresFix === false) {
                        setComfyCfgState(setComfySettings({ hiresFix: true, hiresMode: 'pixel', preset: 'custom' }));
                      } else if ((comfyCfg.hiresMode || 'pixel') === 'pixel') {
                        setComfyCfgState(setComfySettings({ hiresFix: true, hiresMode: 'latent', preset: 'custom' }));
                      } else {
                        setComfyCfgState(setComfySettings({ hiresFix: false, preset: 'custom' }));
                      }
                    }}
                    title="Cycle Hi-Res 2nd pass: Pixel Lanczos (sharpest) -> Latent Bislerp -> Off"
                  >
                    Hi-Res: {comfyCfg.hiresFix === false ? 'Off' : (comfyCfg.hiresMode || 'pixel') === 'pixel' ? 'Pixel Lanczos' : 'Latent'}
                  </button>
                  <button
                    className={`settings-opt ${(comfyCfg.pagScale ?? 1.5) > 0 ? 'active' : ''}`}
                    onClick={() => {
                      const levels = [0, 1.2, 1.5, 1.8, 2.2];
                      const cur = Number(comfyCfg.pagScale ?? 1.5);
                      const next = levels.find(v => v > cur + 0.05) ?? levels[0];
                      setComfyCfgState(setComfySettings({ pagScale: next, preset: 'custom' }));
                    }}
                    title="Perturbed Attention Guidance sharpens eyes, paws & fur strands (1.5 recommended)"
                  >
                    PAG: {(comfyCfg.pagScale ?? 1.5) > 0 ? comfyCfg.pagScale : 'Off'}
                  </button>
                  <button
                    className="settings-opt"
                    onClick={() => {
                      const levels = [3.8, 4.3, 4.8, 5.3, 5.8];
                      const cur = Number(comfyCfg.cfg ?? 4.8);
                      const next = levels.find(v => v > cur + 0.1) ?? levels[0];
                      setComfyCfgState(setComfySettings({ cfg: next, preset: 'custom' }));
                    }}
                    title="Click to cycle Illustrious CFG scale (4.3–5.3 recommended)"
                  >
                    CFG {comfyCfg.cfg}
                  </button>
                  <button
                    className="settings-opt"
                    onClick={() => {
                      const levels = [22, 26, 30, 34];
                      const cur = Number(comfyCfg.steps ?? 26);
                      const next = levels.find(v => v > cur) ?? levels[0];
                      setComfyCfgState(setComfySettings({ steps: next, preset: 'custom' }));
                    }}
                    title="Click to cycle base sampling steps (22–34)"
                  >
                    {comfyCfg.steps} steps
                  </button>
                  <button
                    className={`settings-opt ${comfyCfg.keepWarm !== false ? 'active' : ''}`}
                    onClick={() => setComfyCfgState(setComfySettings({ keepWarm: comfyCfg.keepWarm === false }))}
                    title="Keep Nova Furry XL resident in GPU VRAM between turns for instant warm renders"
                  >
                    Warm VRAM: {comfyCfg.keepWarm !== false ? 'On' : 'Off'}
                  </button>
                  <button
                    className={`settings-opt ${comfyCfg.matureVisuals ? 'active' : ''}`}
                    onClick={() => setComfyCfgState(setComfySettings({ matureVisuals: !comfyCfg.matureVisuals }))}
                  >
                    18+ Uncensored: {comfyCfg.matureVisuals ? 'On' : 'Safe'}
                  </button>
                </div>

                <details className="settings-mode-routing">
                  <summary>Multi-Model &amp; Mode Routing ({Object.keys(modeOverrides).filter(k => Object.keys(modeOverrides[k] || {}).length > 0).length} custom)</summary>
                  <p className="settings-routing-note">
                    Drop extra SDXL, NoobAI, or Pony checkpoints into <code>C:\ComfyUI\models\checkpoints</code> (or LoRAs into <code>models\loras</code>).
                    Same-checkpoint jobs batch automatically; VRAM swaps happen without forced unloads.
                  </p>
                  {Object.values(RENDER_MODES).map(m => {
                    const ov = modeOverrides[m.id] || {};
                    const resolvedCkpt = ov.checkpoint || comfyCfg.checkpoint;
                    const autoFam = detectPromptFamily(resolvedCkpt);
                    const autoPred = detectPredictionType(resolvedCkpt);
                    const activePred = ov.predictionType || autoPred;
                    const activeLora = ov.loraName !== undefined ? ov.loraName : comfyCfg.loraName;
                    const loraCompat = checkLoraCompatibility(activeLora, resolvedCkpt, ov.promptFamily || '');
                    return (
                      <div key={m.id} className="settings-mode-card">
                        <div className="settings-mode-head">
                          <strong>{m.label}</strong>
                          <span>
                            {ov.promptFamily ? PROMPT_FAMILIES[ov.promptFamily]?.label : `Auto: ${PROMPT_FAMILIES[autoFam]?.label}`}
                            {' · '}
                            {activePred === 'v_prediction' ? 'v-pred' : 'ε-pred'}
                          </span>
                        </div>
                        <small className="settings-mode-desc">{m.desc}</small>
                        <div className="settings-comfy-grid">
                          <label className="ai-field">
                            <span>Checkpoint</span>
                            <select
                              className="setup-input"
                              value={ov.checkpoint || 'inherit'}
                              onChange={e => setModeOverridesState(setModeOverride(m.id, { checkpoint: e.target.value }))}
                            >
                              <option value="inherit">Inherit Default</option>
                              {[...new Set([comfyCfg.checkpoint, ...(comfyInventory.checkpoints || [])].filter(Boolean))].map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </label>
                          <label className="ai-field">
                            <span>Prompt Family</span>
                            <select
                              className="setup-input"
                              value={ov.promptFamily || 'inherit'}
                              onChange={e => setModeOverridesState(setModeOverride(m.id, { promptFamily: e.target.value }))}
                            >
                              <option value="inherit">Auto ({PROMPT_FAMILIES[autoFam]?.label})</option>
                              {Object.values(PROMPT_FAMILIES).map(f => (
                                <option key={f.id} value={f.id}>{f.label}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <div className="settings-comfy-grid">
                          <label className="ai-field">
                            <span>Prediction</span>
                            <select
                              className="setup-input"
                              value={ov.predictionType || 'inherit'}
                              onChange={e => setModeOverridesState(setModeOverride(m.id, { predictionType: e.target.value }))}
                            >
                              <option value="inherit">Auto ({autoPred === 'v_prediction' ? 'v-pred' : 'ε-pred'})</option>
                              {Object.values(PREDICTION_TYPES).map(pt => (
                                <option key={pt.id} value={pt.id}>{pt.label}</option>
                              ))}
                            </select>
                          </label>
                          {comfyInventory.loras.length > 0 && (
                            <label className="ai-field">
                              <span>Mode LoRA</span>
                              <select
                                className="setup-input"
                                value={ov.loraName || 'inherit'}
                                onChange={e => setModeOverridesState(setModeOverride(m.id, { loraName: e.target.value }))}
                              >
                                <option value="inherit">Inherit Default</option>
                                <option value="none">None (Disable)</option>
                                {comfyInventory.loras.map(l => (
                                  <option key={l} value={l}>{l}</option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                        {!loraCompat.compatible && (
                          <p className="settings-lora-warn" role="alert">⚠ {loraCompat.warning}</p>
                        )}
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    className="settings-opt"
                    style={{ marginTop: 6 }}
                    onClick={() => setModeOverridesState(resetModeOverrides())}
                  >
                    Reset Mode Overrides
                  </button>
                </details>

                <div className="settings-row" style={{ marginTop: 8 }}>
                  <select
                    className="setup-input"
                    style={{ flex: '1 1 130px' }}
                    aria-label="Test render mode"
                    value={testMode}
                    onChange={e => setTestMode(e.target.value)}
                  >
                    <option value="default">Test: Default Portrait</option>
                    <option value="feral">Test: Feral Quadruped</option>
                    <option value="scifi">Test: Sci-Fi Scene</option>
                    <option value="world_map">Test: World Map</option>
                  </select>
                  <button
                    className={`settings-opt ${abBaseline ? 'active' : ''}`}
                    onClick={() => setAbBaseline(v => !v)}
                    title="A/B diagnostic mode: fixed seed 778899 with PAG & Hi-Res disabled to evaluate raw checkpoint anatomy"
                  >
                    A/B Raw: {abBaseline ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="settings-row" style={{ marginTop: 6 }}>
                  <button
                    className="settings-opt active"
                    disabled={comfyTest?.running}
                    onClick={async () => {
                      const baseChar = state.character?.name
                        ? state.character
                        : { name: 'Kael', race: 'Kitsune', class: 'Rogue', sex: 'Male', portraitIdentity: 'russet-copper fur with ivory-white chest fluff, amber slit eyes' };
                      const profile = resolveRenderProfile(
                        { mode: testMode, kind: testMode === 'world_map' ? 'world_map' : testMode === 'scifi' ? 'scene' : 'portrait', diagnosticBaseline: abBaseline },
                        comfyCfg,
                        modeOverrides,
                      );
                      let rawPrompt;
                      if (testMode === 'world_map') {
                        rawPrompt = '';
                      } else if (testMode === 'feral') {
                        rawPrompt = generateCharacterPortraitPrompt({ ...baseChar, form: 'red fox', formDescription: 'wild red fox standing on all four paws with bushy white-tipped tail' }, undefined, null);
                      } else if (testMode === 'scifi') {
                        rawPrompt = generateSceneImagePrompt('Neon rain shimmers across chrome catwalks inside Helios-9 Arcology.', baseChar.name, 'Helios-9 Arcology', 'rain', undefined, baseChar.form || baseChar.race, '', baseChar.portraitIdentity || '', [], { sex: baseChar.sex, timeOfDay: 'night' });
                      } else {
                        rawPrompt = generateCharacterPortraitPrompt(baseChar, undefined, state.bodyAnatomy || null);
                      }
                      const finalPrompt = rawPrompt ? adaptPromptForFamily(rawPrompt, profile.promptFamily) : '';
                      setComfyTest({ running: true, status: `Submitting ${profile.modeLabel} (${profile.promptFamily})…`, pct: 5 });
                      const res = await requestImage(finalPrompt || 'no humans, empty map, (parchment map:1.4), fantasy world map, overhead cartography', {
                        checkpoint: profile.checkpoint,
                        loraName: profile.loraName,
                        loraStrength: profile.loraStrength,
                        sampler: profile.sampler,
                        scheduler: profile.scheduler,
                        cfg: profile.cfg,
                        steps: profile.steps,
                        clipSkip: profile.clipSkip,
                        predictionType: profile.predictionType,
                        pagScale: profile.pagScale,
                        hiresFix: profile.hiresFix,
                        hiresMode: profile.hiresMode,
                        hiresScale: profile.hiresScale,
                        hiresDenoise: profile.hiresDenoise,
                        lockOutputResolution: profile.lockOutputResolution,
                        keepWarm: profile.keepWarm,
                        worldMap: profile.worldMap,
                        width: profile.width,
                        height: profile.height,
                        seed: abBaseline ? 778899 : Math.floor(Math.random() * 999999),
                        onProgress: (p) => {
                          if (!mountedRef.current) return;
                          setComfyTest({
                            running: true,
                            status: `${p.pass || 'Rendering'} ${p.step}/${p.max} (${p.pct}%)`,
                            pct: p.pct,
                          });
                        },
                      });
                      if (!mountedRef.current) return;
                      if (res.ok) {
                        setComfyOnline(true);
                        setComfyTest({
                          running: false,
                          url: res.localUrl || res.url,
                          status: `${profile.modeLabel} · ${profile.width}×${profile.height}${abBaseline ? ' [A/B Raw]' : ''} · ${((res.elapsedMs || 0) / 1000).toFixed(1)}s`,
                        });
                      } else {
                        setComfyTest({ running: false, error: res.error || 'Render failed.' });
                      }
                    }}
                  >
                    {comfyTest?.running ? 'Rendering…' : '⚡ Test Render'}
                  </button>
                  {comfyTest?.running && (
                    <button
                      className="settings-opt"
                      onClick={async () => {
                        await interruptComfy();
                        if (mountedRef.current) setComfyTest({ running: false, error: 'Canceled.' });
                      }}
                    >
                      ✕ Stop
                    </button>
                  )}
                  <button
                    className="settings-opt"
                    onClick={async () => {
                      await freeComfyModels();
                      if (mountedRef.current) {
                        setComfyTest(prev => ({ ...(prev || {}), running: false, status: 'ComfyUI VRAM unloaded.' }));
                      }
                    }}
                    title="Release Nova Furry XL from GPU VRAM immediately"
                  >
                    Free VRAM
                  </button>
                </div>

                {comfyTest && (
                  <div className="settings-test-preview">
                    {comfyTest.status && <span className="settings-test-status">{comfyTest.status}</span>}
                    {comfyTest.error && <span className="settings-test-err">{comfyTest.error}</span>}
                    {comfyTest.url && (
                      <img src={comfyTest.url} alt="ComfyUI test render" className="settings-test-img" />
                    )}
                  </div>
                )}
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
            <button className="settings-opt" onClick={onHome} disabled={leaving || state.loading || !state.history.length}>
              Save and return home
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
