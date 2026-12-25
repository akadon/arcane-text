import { setImageSettings, setComfySettings, applyComfyPreset, generateCharacterPortraitPrompt, generateSceneImagePrompt, requestImage } from '../../../media/prompts/media';
import { COMFY_QUALITY_PRESETS, COMFY_SAMPLERS, COMFY_SCHEDULERS, interruptComfy, freeComfyModels } from '../../../media/comfy/comfyui';
import {
  RESOLUTION_LOCKS, checkLoraCompatibility, RENDER_MODES, detectPromptFamily, detectPredictionType,
  PROMPT_FAMILIES, setModeOverride, PREDICTION_TYPES, resetModeOverrides, resolveRenderProfile,
  adaptPromptForFamily,
} from '../../../media/comfy/render-profiles';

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
                  cfgZeroStar: profile.cfgZeroStar,
                  upscaleModel: profile.upscaleModel,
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

    </div>
    </details>
    </details>
    </>
  );
}

export { ArtSettings };
