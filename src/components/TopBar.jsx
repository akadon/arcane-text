import { useState, useEffect, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { getEngineHealthSnapshot } from '../services/comfyui';
import { getConfig } from '../services/ai-config';

export default function TopBar({ onOpenSettings }) {
  const { state, dispatch } = useGame();
  const { theme, screen } = state;
  const [health, setHealth] = useState(null);
  const [showHealth, setShowHealth] = useState(false);

  const probe = useCallback(async (isActive = () => true) => {
    const cfg = getConfig();
    if (cfg.provider && cfg.provider !== 'qwen' && cfg.provider !== 'ollama' && cfg.provider !== 'lmstudio') {
      const configured = Boolean(cfg.apiKey && cfg.baseUrl && cfg.model);
      const snap = await getEngineHealthSnapshot({ skipLlm: true, configured }).catch(() => ({ comfyOnline: false, comfyQueue: 0 }));
      if (isActive()) {
        setHealth({
          mode: 'cloud',
          provider: cfg.provider,
          llmOnline: configured,
          llmLoaded: configured,
          llmModel: cfg.model || null,
          comfyOnline: Boolean(snap.comfyOnline),
          comfyQueue: snap.comfyQueue || 0,
        });
      }
      return;
    }
    try {
      const snap = await getEngineHealthSnapshot(cfg);
      if (isActive()) setHealth({ mode: 'local', provider: cfg.provider || 'qwen', ...snap });
    } catch {
      if (isActive()) setHealth({ mode: 'local', provider: cfg.provider || 'qwen', llmOnline: false, comfyOnline: false });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initTimer = setTimeout(() => probe(() => active), 0);
    const timer = setInterval(() => probe(() => active), 25000);
    return () => { active = false; clearTimeout(initTimer); clearInterval(timer); };
  }, [screen, probe]);

  const healthTier = !health ? 'checking'
    : (health.llmOnline && health.comfyOnline) ? 'ready'
    : (health.llmOnline || health.mode === 'cloud') ? 'partial'
    : 'offline';

  const healthLabel = healthTier === 'ready' ? 'Qwen + Art'
    : healthTier === 'partial' ? (health?.mode === 'cloud' ? 'Cloud AI' : 'Qwen Only')
    : healthTier === 'checking' ? 'Engine…'
    : 'Offline';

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
        <div className="topbar-health-wrap">
          <button
            type="button"
            className={`topbar-health-pill ${healthTier}`}
            onClick={() => setShowHealth(v => !v)}
            title="Inspect local LLM & ComfyUI GPU health"
            aria-expanded={showHealth}
          >
            <span className="health-dot" aria-hidden="true" />
            <span>{healthLabel}</span>
          </button>
          {showHealth && (
            <div className="topbar-health-popover" role="dialog" aria-label="Engine diagnostics">
              <div><strong>Provider:</strong> {health?.provider || 'qwen'} ({health?.mode || 'local'})</div>
              <div>
                <strong>Text GM:</strong> {health?.llmOnline ? (health.llmLoaded === false ? 'Unloaded (Ready on turn)' : 'Online') : 'Offline'}
                {health?.llmModel ? ` · ${health.llmModel}` : ''}
                {health?.llmContext ? ` · ${health.llmContext} ctx` : ''}
              </div>
              <div>
                <strong>KV Cache:</strong>{' '}
                {!health?.llmOnline
                  ? 'Inactive'
                  : health?.mode === 'cloud'
                    ? 'Provider prompt cache'
                    : health?.provider === 'qwen'
                      ? (health?.kvSlots ? 'Prefix + /slots save/restore ready' : 'Prefix cache + Slot 0 ready')
                      : 'Prefix cache ready'}
              </div>
              <div><strong>ComfyUI (Nova XL):</strong> {health?.comfyOnline ? `Online (queue ${health.comfyQueue ?? 0})` : 'Asleep / Offline'}</div>
              {health?.mode === 'local' && (!health?.llmOnline || !health?.comfyOnline) && (
                <div style={{ marginTop: 4, fontSize: 11, opacity: 0.85 }}>
                  Start local: <code>npm run qwen</code> · <code>npm run comfy</code> · <code>npm run mock-llm</code>
                </div>
              )}
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <button type="button" className="btn-tiny" onClick={() => probe()}>↻ Refresh</button>
                <button type="button" className="btn-tiny" onClick={() => setShowHealth(false)}>Close</button>
              </div>
            </div>
          )}
        </div>

        <button
          className="topbar-btn"
          onClick={() => dispatch('SET_THEME', theme === 'dark' ? 'light' : 'dark')}
          title="Toggle theme"
          aria-label="Toggle light or dark theme"
        >
          {theme === 'dark' ? '☀' : '🌙'}
        </button>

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
