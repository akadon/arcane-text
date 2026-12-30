import { setImageSettings, setComfySettings, applyComfyPreset } from '../../../media/prompts/media';
import { COMFY_QUALITY_PRESETS, COMFY_SAMPLERS, COMFY_SCHEDULERS } from '../../../media/comfy/comfyui';
import { RESOLUTION_LOCKS, checkLoraCompatibility } from '../../../media/comfy/render-profiles';
import { ComfyProfilePanel } from './ComfyProfilePanel.jsx';

function ArtSettings({
  state, setComfyOnline, sceneCadence, setSceneCadence, comfyCfg,
  setComfyCfgState, modeOverrides, setModeOverridesState, testMode, setTestMode,
  abBaseline, setAbBaseline, comfyInventory, comfyTest, setComfyTest,
  mountedRef,
}) {
  return (
    <>
      <details className="preference-fold ">
        <summary>Illustrations</summary>
        <div className="settings-section">
          <span className="settings-label">Scene Art Cadence</span>
          <div className="settings-row">
            {[{ id: 'dynamic', label: 'Story Auto' }, { id: 'every_turn', label: 'Every Turn' }, { id: 'milestones', label: 'Milestones' }, { id: 'manual', label: 'Manual' }].map(m => (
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
        </div>
        <details className="preference-fold ">
          <summary>Advanced image controls</summary>
          <div className="settings-section">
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

                <ComfyProfilePanel
                  state={state}
                  setComfyOnline={setComfyOnline}
                  comfyCfg={comfyCfg}
                  modeOverrides={modeOverrides}
                  setModeOverridesState={setModeOverridesState}
                  testMode={testMode}
                  setTestMode={setTestMode}
                  abBaseline={abBaseline}
                  setAbBaseline={setAbBaseline}
                  comfyInventory={comfyInventory}
                  comfyTest={comfyTest}
                  setComfyTest={setComfyTest}
                  mountedRef={mountedRef}
                />
              </>
            )}
          </div>
        </details>
      </details>
    </>
  );
}

export { ArtSettings };
