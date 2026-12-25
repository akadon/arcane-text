import { useState, useEffect } from 'react';
import { heroIsFeral, namePatch } from '../../engine/world/hero-continuity.js';
import { useGame } from '../state/GameContext.jsx';
import { characterPortraitSignature } from '../../media/prompts/media';
import { useMediaSrc } from '../hooks/useMediaSrc';
import { Store } from '../../media/saves/storage';

export default function MmoSidebar({ openPanel, artStatus = null, onCancelArt = null, onRetryArt = null }) {
  const { state, dispatch } = useGame();
  const [persistStatus, setPersistStatus] = useState(() => Store.lastPersistStatus || { state: 'idle' });
  const [agentActivity, setAgentActivity] = useState(null);
  useEffect(() => {
    const onStatus = (e) => setPersistStatus(e.detail || { state: 'idle' });
    const onAgent = (e) => setAgentActivity(e.detail?.label ? e.detail : null);
    window.addEventListener('arcane-persist-status', onStatus);
    window.addEventListener('arcane-agent-activity', onAgent);
    return () => {
      window.removeEventListener('arcane-persist-status', onStatus);
      window.removeEventListener('arcane-agent-activity', onAgent);
    };
  }, []);
  const character = state.character || {};
  const resources = state.resources || {};
  const hpPct = Math.max(0, Math.min(100, ((character.hp || 0) / Math.max(1, character.maxHp || 1)) * 100));
  const xpNext = Math.max(1, (state.level || 1) * 100);
  const xpPct = Math.max(0, Math.min(100, ((state.xp || 0) / xpNext) * 100));
  const rawPortrait = useMediaSrc(state.characterPortrait);
  const portraitStale = Boolean(rawPortrait && state.characterPortrait?.promptSignature !== characterPortraitSignature(character, state.bodyAnatomy));
  const portraitFormMismatch = Boolean(
    portraitStale
    && (
      heroIsFeral(character)
      || String(state.characterPortrait?.promptSignature || '').includes('quadruped-v2')
      || String(state.characterPortrait?.form || 'Baseline').toLowerCase() !== String(character.form || 'Baseline').toLowerCase()
    ),
  );
  const portrait = portraitFormMismatch ? '' : rawPortrait;
  const portraitFallback = (character.name || '✦').slice(0, 1).toUpperCase();
  const location = state.currentLocation || 'Aurelia Crossing';
  const conditions = state.conditions || [];
  const curses = (state.curses || []).filter(c => !c.removed);
  const form = String(character.form || '').trim();
  const transformedForm = form && !/^(human|original|normal|true|mortal)$/i.test(form) ? form : '';
  const topClock = (state.worldClocks || []).find(c => c.progress > 0 && c.progress < c.max) || (state.worldClocks || [])[0] || null;

  const actions = [
    { label: 'Hero', onClick: () => openPanel('hero'), key: 'C' },
    { label: 'Pack', onClick: () => openPanel('pack'), key: 'I' },
    { label: 'Chronicle', onClick: () => openPanel('chronicle'), key: 'Q' },
    { label: 'Camp', onClick: () => openPanel('camp'), key: 'R' },
  ];
  const utilities = [
    { label: 'Shop', onClick: () => window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: 'shop' } })) },
    { label: 'Save', onClick: () => dispatch('SET_MODAL', 'save') },
  ];

  return (
    <aside className="mmo-sidebar" aria-label="Character, status and actions">
      <div
        className="mmo-portrait-frame clickable"
        role="button"
        tabIndex={0}
        onClick={() => dispatch('SET_MODAL', 'portrait')}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dispatch('SET_MODAL', 'portrait'); } }}
        title="Inspect character portrait & appearance"
      >
        {portrait ? (
          <img src={portrait} alt={`${character.name || 'Adventurer'} portrait`} />
        ) : (
          <div className="mmo-portrait-fallback" role="img" aria-label="Hero initials">
            <span>{portraitFallback}</span>
          </div>
        )}
        <div className="mmo-portrait-overlay">
          <strong>{character.name || 'Adventurer'}</strong>
          <span>Lv {state.level || 1} · {character.race || 'Unknown'} {character.class || ''}</span>
          {transformedForm && <span className="mmo-form-label">🐾 {transformedForm}</span>}
        </div>
        {portraitStale && (
          <span className="mmo-repaint-badge">
            {artStatus?.active && artStatus.kind === 'portrait' ? `Painting ${artStatus.pct}%` : 'Repainting…'}
          </span>
        )}
      </div>

      {agentActivity?.label && (
        <div className="art-progress-pill" role="status" aria-live="polite">
          <div className="art-progress-head">
            <span>🧠 {agentActivity.label}</span>
          </div>
        </div>
      )}

      {artStatus?.active && (
        <div className="art-progress-pill" role="status" aria-live="polite">
          <div className="art-progress-head">
            <span>
              🎨 {artStatus.kind} · {artStatus.pass}
              {artStatus.max > 1 ? ` ${artStatus.step}/${artStatus.max}` : ''}
            </span>
            {onCancelArt && (
              <button type="button" className="art-cancel-btn" onClick={onCancelArt} title="Cancel local ComfyUI render" aria-label="Cancel render">
                ✕
              </button>
            )}
          </div>
          <div className="art-progress-bar">
            <i style={{ width: `${Math.max(5, Math.min(100, artStatus.pct || 0))}%` }} />
          </div>
        </div>
      )}

      {artStatus?.failed && !artStatus.active && (
        <div className="art-progress-pill art-failed" role="status" aria-live="polite">
          <div className="art-progress-head">
            <span>⚠ Art offline · {artStatus.kind}</span>
            {onRetryArt && (
              <button type="button" className="btn-tiny" onClick={() => onRetryArt({ keepSeed: true })} title="Retry local image render">
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {(persistStatus?.state === 'compact_only' || persistStatus?.state === 'degraded') && (
        <button
          type="button"
          className="persist-status-pill"
          onClick={() => dispatch('SET_MODAL', 'save')}
          title={persistStatus.detail || 'Open Save slots to protect your chronicle'}
        >
          ⚠ {persistStatus.state === 'compact_only' ? 'Mirroring full save…' : 'Recent pages only · Save'}
        </button>
      )}

      <div className="mmo-scene-strip" title={location}>
        <div className="mmo-scene-place">
          <b>{location}</b>
        </div>
        <div className="mmo-scene-chips">
          <span>AC {state.armorClass ?? 10}</span>
          <span>Day {state.day || 1}</span>
          <span>{state.timeOfDay || 'morning'}</span>
          <span>{state.weather || 'clear'}</span>
          {conditions.length > 0 && <span className="mmo-condition-chip">🩹 {conditions.length}</span>}
          {curses.length > 0 && <span className="mmo-condition-chip">☠ {curses.length}</span>}
        </div>
      </div>

      <div className="mmo-bars">
        <div className="mmo-bar-row">
          <span>HP</span>
          <div className="mmo-bar hp"><i style={{ width: `${hpPct}%` }} /></div>
          <b>{character.hp || 0}/{character.maxHp || 0}</b>
        </div>
        <div className="mmo-bar-row">
          <span>XP</span>
          <div className="mmo-bar xp"><i style={{ width: `${xpPct}%` }} /></div>
          <b>{state.xp || 0}/{xpNext}</b>
        </div>
      </div>

      <div className="mmo-wallet">
        <span title="Gold">Gold <b>{resources.gold || 0}</b></span>
        <span className={(resources.rations || 0) <= 2 ? 'low' : undefined} title="Rations">Rations <b>{resources.rations || 0}</b></span>
        <span className={(resources.torches || 0) === 0 ? 'low' : undefined} title="Torches">Torches <b>{resources.torches || 0}</b></span>
        <span title="Ammunition">Ammo <b>{resources.ammo || 0}</b></span>
      </div>

      <details className="hero-edit preference-fold">
        <summary>Edit character</summary>
        <form key={character.name} onSubmit={event => {
          event.preventDefault();
          const name = new FormData(event.currentTarget).get('name').trim();
          if (!name || state.loading) return;
          dispatch('UPDATE_CHARACTER', { ...namePatch(character, name), identityVersion: 1 });
          event.currentTarget.closest('details').open = false;
        }}>
          <label>Current name<input name="name" defaultValue={character.name} maxLength={36} required /></label>
          {character.formerNames?.length > 0 && <small>Formerly {character.formerNames.join(', ')}</small>}
          <button type="submit" className="btn-tiny" disabled={state.loading}>Save name</button>
        </form>
        <label>Body in illustrations
          <select value={character.bodyPreference || 'auto'} disabled={state.loading}
            onChange={event => dispatch('UPDATE_CHARACTER', { bodyPreference: event.target.value })}>
            <option value="auto">Follow story</option>
            <option value="feral">Four-legged</option>
            <option value="upright">Upright</option>
          </select>
        </label>
      </details>

      <details className="preference-fold hero-tools">
        <summary>Character &amp; gear</summary>
        <div className="mmo-action-grid four-col">
          {actions.map(action => (
            <button key={action.label} className="mmo-action-btn" onClick={action.onClick} title={`${action.label} (${action.key})`}>
              <span>{action.label}</span>
              <kbd>{action.key}</kbd>
            </button>
          ))}
        </div>
        <div className="mmo-action-utility">
          {utilities.map(action => (
            <button key={action.label} className="mmo-utility-btn" onClick={action.onClick} title={action.label}>
              {action.label}
            </button>
          ))}
        </div>
      </details>

      {topClock && (
        <button type="button" className="mmo-clock-pulse" onClick={() => openPanel('chronicle')}>
          <div className="mmo-clock-head">
            <span>⏳ {topClock.name}</span>
            <b>{topClock.progress}/{topClock.max}</b>
          </div>
          <div className="mmo-clock-bar"><i style={{ width: `${Math.min(100, (topClock.progress / Math.max(1, topClock.max)) * 100)}%` }} /></div>
          <small>{topClock.location}</small>
        </button>
      )}

      {state.storyShift && (
        <div className="mmo-chronicle-shift">
          <span>World Shifted</span>
          <p>{state.storyShift.text}</p>
        </div>
      )}
    </aside>
  );
}
