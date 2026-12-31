import { useState } from 'react';
import { setLocalTtsSettings } from '../../../media/audio/tts-local';
import { AMBIENT_SOUNDS } from './options.js';
import { setAmbientVolume } from '../../../media/audio/ambient';

function ReadingSettings({
  dispatch, ambientSound, ambientVolume, setAmbientVolumeState, readWidth,
  setReadWidth, readFont, setReadFont, localTts, setLocalTts,
}) {
  const [hotkeysOn, setHotkeysOn] = useState(() => {
    try { return localStorage.getItem('at_hotkeys') === 'on'; } catch { return false; }
  });
  return (
    <>
    <details className="preference-fold ">
      <summary>Reading & sound</summary>
    <div className="settings-section">
      <label className="ai-field">Reading speed · {localTts.rate || 1}×
        <input type="range" min="0.65" max="1.5" step="0.05" value={localTts.rate || 1} onChange={event => {
          const rate = Number(event.target.value);
          setLocalTts(prev => ({ ...prev, rate }));
          setLocalTtsSettings({ rate });
        }} />
      </label>
      <span className="settings-label" style={{ marginTop: 8 }}>Reading Width &amp; Typeface (WCAG 2.2)</span>
      <div className="settings-row">
        {[{ id: '74', label: '74ch' }, { id: '96', label: '96ch' }, { id: 'full', label: 'Full' }].map(w => (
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
      <span className="settings-label" style={{ marginTop: 8 }}>Keyboard Shortcuts</span>
      <div className="settings-row">
        <button
          type="button"
          className={`settings-opt ${!hotkeysOn ? 'active' : ''}`}
          onClick={() => {
            setHotkeysOn(false);
            try { localStorage.setItem('at_hotkeys', 'off'); } catch { /* ignore */ }
          }}
        >
          Off (Default)
        </button>
        <button
          type="button"
          className={`settings-opt ${hotkeysOn ? 'active' : ''}`}
          onClick={() => {
            setHotkeysOn(true);
            try { localStorage.setItem('at_hotkeys', 'on'); } catch { /* ignore */ }
          }}
        >
          On
        </button>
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
    <details className="preference-fold ">
      <summary>Local voice server</summary>
    <div className="settings-section">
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
    </details>
    </details>
    </>
  );
}

export { ReadingSettings };
