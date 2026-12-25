import { useState, useEffect, useCallback } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { getEngineHealthSnapshot } from '../../media/comfy/comfyui';
import { getComfySettings } from '../../media/prompts/media';
import { RESOLUTION_LOCKS } from '../../media/comfy/render-profiles';
import { getConfig } from '../../ai/routing/ai-config';

export default function TopBar({ onOpenSettings, onHome, leaving }) {
  const { state, dispatch } = useGame();
  const { theme, screen } = state;
  const diagnostics = screen === 'game' && !state.guidedMode;
  const [health, setHealth] = useState(null);
  const [showHealth, setShowHealth] = useState(false);

  const probe = useCallback(async (isActive = () => true) => {
    const snap = await getEngineHealthSnapshot();
    if (isActive()) setHealth(snap);
  }, []);

  useEffect(() => {
    if (!diagnostics) return;
    let active = true;
    const initTimer = setTimeout(() => probe(() => active), 0);
    const timer = setInterval(() => probe(() => active), 25000);
    return () => { active = false; clearTimeout(initTimer); clearInterval(timer); };
  }, [diagnostics, probe]);

  const healthTier = !health ? 'checking' : !health.configured ? 'offline' : health.comfyOnline ? 'ready' : 'partial';
  const healthLabel = !health ? 'Checking…' : !health.connected ? 'Server offline'
    : !health.configured ? 'Key missing' : health.comfyOnline ? 'AI + Art' : 'AI text';

  return (
    <header className="topbar">
      <a href="#story-chronicle" className="skip-to-chronicle">Skip to story</a>
      <div className="topbar-left">
        {screen === 'game' && (
          <button
            className="topbar-hamburger"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Open settings"
          >
            ☰
          </button>
        )}
        <h1 className="topbar-title">Arcane Text</h1>
        <span className="topbar-adult" title="18+ adult fantasy; consensual explicit content is allowed">18+</span>
      </div>

      <div className="topbar-right">
        {screen === 'game' && (
          <button type="button" className="home-link" onClick={onHome}
            disabled={leaving || state.loading} title="Save and return home"
            aria-label="Save and return home">Home</button>
        )}
        {diagnostics && <div className="topbar-health-wrap">
          <button
            type="button"
            className={`topbar-health-pill ${healthTier}`}
            onClick={() => setShowHealth(v => !v)}
            title="Check narration settings and local art"
            aria-expanded={showHealth}
          >
            <span className="health-dot" aria-hidden="true" />
            <span>{healthLabel}</span>
          </button>
          {showHealth && (
            <div className="topbar-health-popover" role="dialog" aria-label="Engine diagnostics">
              <div><strong>Command Code → OpenUncensored</strong> · {health?.configured ? 'Key saved' : 'Unavailable'}</div>
              <div style={{ fontSize: 11, opacity: 0.85 }}>DeepSeek → 1214 → GLM → 1017 → 0910 · {getConfig().samplingPreset || 'balanced'}</div>
              <div>Gear and rules · {health?.light ? (health.utility === 'custom' ? 'Custom' : 'Command Code') : 'Unavailable'}</div>
              <div>ComfyUI · {health?.comfyOnline ? `Local queue (${health.comfyQueue})` : 'Offline'}</div>
              {(() => {
                const c = getComfySettings();
                const lockLabel = RESOLUTION_LOCKS[c.resolutionLock || 'by_slot']?.label || 'Fixed per Slot';
                return <div style={{ opacity: 0.85, fontSize: 11 }}>Art · {c.preset || 'balanced'} · {lockLabel}</div>;
              })()}
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <button type="button" className="btn-tiny" onClick={() => probe()}>↻ Refresh</button>
                <button type="button" className="btn-tiny" onClick={() => { setShowHealth(false); onOpenSettings?.(); }}>Settings</button>
                <button type="button" className="btn-tiny" onClick={() => setShowHealth(false)}>Close</button>
              </div>
            </div>
          )}
        </div>}

        {screen === 'game' && (
          <button
            className="topbar-btn"
            onClick={() => dispatch('SET_THEME', theme === 'dark' ? 'light' : 'dark')}
            title="Toggle theme"
            aria-label="Toggle light or dark theme"
          >
            {theme === 'dark' ? '☀' : '🌙'}
          </button>
        )}

        {screen === 'game' && (
          <button
            className="topbar-btn"
            onClick={() => dispatch('SET_MODAL', state.activeModal === 'help' ? null : 'help')}
            title="Help"
            aria-label="Help"
          >
            ?
          </button>
        )}
      </div>
    </header>
  );
}
