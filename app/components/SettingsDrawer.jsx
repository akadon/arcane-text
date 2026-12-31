import { useGame } from '../state/GameContext.jsx';
import { getUsage, getNarratorPrefs, checkServerStatus } from '../../ai/routing/ai-config';
import { useState, useRef, useEffect } from 'react';
import { getImageSettings, getComfySettings } from '../../media/prompts/media';
import { getModeOverrides } from '../../media/comfy/render-profiles';
import { getLocalTtsSettings } from '../../media/audio/tts-local';
import { listComfyModels, isComfyReachable } from '../../media/comfy/comfyui';
import { ReadingSettings } from '../views/settings/ReadingSettings.jsx';
import { ArtSettings } from '../views/settings/ArtSettings.jsx';
import { SaveSettings } from '../views/settings/SaveSettings.jsx';
import { NarratorSettings } from '../views/settings/NarratorSettings.jsx';
import { SessionStatistics } from '../views/settings/SessionStatistics.jsx';

export default function SettingsDrawer({ onClose, onSave, onExport, onHome, leaving }) {
  const { state, dispatch } = useGame();
  const { theme, fontSize, narrativeVerbosity, ambientSound } = state;

  const usage = getUsage('story');
  const [status, setStatus] = useState(null);
  const utilityUsage = getUsage(status?.utility || 'commandcode');
  const [ambientVolume, setAmbientVolumeState] = useState(0.5);
  const [comfyOnline, setComfyOnline] = useState(null);
  const [readWidth, setReadWidth] = useState(() => {
    try {
      const stored = localStorage.getItem('at_read_width');
      return !stored || stored === '65' ? 'full' : stored;
    } catch { return 'full'; }
  });
  const [readFont, setReadFont] = useState(() => {
    try { return localStorage.getItem('at_read_font') || 'serif'; } catch { return 'serif'; }
  });
  const [sceneCadence, setSceneCadence] = useState(() => getImageSettings().sceneCadence || 'every_turn');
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
          <section className="settings-section play-style">
            <span className="settings-label">Fights</span>
            <div className="settings-row">
              {['story', 'tactical'].map(style => (
                <button key={style} className={`settings-opt ${state.combatStyle === style ? 'active' : ''}`}
                  aria-pressed={state.combatStyle === style} disabled={state.loading}
                  onClick={() => dispatch('SET_COMBAT_STYLE', style)}>
                  {style === 'story' ? 'Story' : 'Tactical'}
                </button>
              ))}
            </div>
            <p>{state.combatStyle === 'story' ? 'Resolve danger through the story. Talk, fight or walk away.' :
              state.combat?.active ? 'Switching to Story ends this encounter without rewards.' : 'Play out rounds with attacks, health and enemy turns.'}</p>
          </section>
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
  <ReadingSettings dispatch={dispatch}
          ambientSound={ambientSound}
          ambientVolume={ambientVolume}
          setAmbientVolumeState={setAmbientVolumeState}
          readWidth={readWidth}
          setReadWidth={setReadWidth}
          readFont={readFont}
          setReadFont={setReadFont}
          localTts={localTts}
          setLocalTts={setLocalTts} />

  <ArtSettings state={state}
          setComfyOnline={setComfyOnline}
          sceneCadence={sceneCadence}
          setSceneCadence={setSceneCadence}
          comfyCfg={comfyCfg}
          setComfyCfgState={setComfyCfgState}
          modeOverrides={modeOverrides}
          setModeOverridesState={setModeOverridesState}
          testMode={testMode}
          setTestMode={setTestMode}
          abBaseline={abBaseline}
          setAbBaseline={setAbBaseline}
          comfyInventory={comfyInventory}
          comfyTest={comfyTest}
          setComfyTest={setComfyTest}
          mountedRef={mountedRef} />

  <SaveSettings onClose={onClose}
          onSave={onSave}
          onExport={onExport}
          onHome={onHome}
          leaving={leaving}
          state={state}
          dispatch={dispatch}
          zipInputRef={zipInputRef} />

  <NarratorSettings state={state}
          dispatch={dispatch}
          usage={usage}
          status={status}
          utilityUsage={utilityUsage}
          comfyOnline={comfyOnline}
          narratorPrefs={narratorPrefs}
          setNarratorPrefsState={setNarratorPrefsState} />

  <SessionStatistics state={state} />

        </div>
      </div>
    </>
  );
}
