import { useState, useEffect } from 'react';
import { heroIsFeral } from '../../engine/world/hero-continuity.js';
import { useGame } from '../state/GameContext.jsx';
import { characterPortraitSignature } from '../../media/prompts/media';
import { useMediaSrc } from '../hooks/useMediaSrc';
import { Store } from '../../media/saves/storage';
import { translateRealmContext } from '../../engine/world/realm-lens.js';
import { getReputationProfile } from '../../engine/world/reputation.js';
import { scanChatForMissedGold } from '../../ai/agents/gold-audit.js';
import { scanChatForQuests } from '../../ai/agents/sheet-audit.js';
import HoverInfoCard from './HoverInfoCard.jsx';

export default function MmoSidebar({ openPanel, artStatus = null, onCancelArt = null, onRetryArt = null }) {
  const { state, dispatch } = useGame();
  const [persistStatus, setPersistStatus] = useState(() => Store.lastPersistStatus || { state: 'idle' });
  const [agentActivity, setAgentActivity] = useState(null);
  const [scanningGold, setScanningGold] = useState(false);
  const [scanningQuests, setScanningQuests] = useState(false);
  const [hoverInfo, setHoverInfo] = useState(null);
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
  const activeQuests = (state.quests?.active || []).filter(Boolean);
  const rep = getReputationProfile(state, location);
  const realm = translateRealmContext(state);
  const showCredits = realm.realmId === 'scifi' || (state.credits || 0) > 0;

  const actions = [
    { label: 'Hero', onClick: () => openPanel('hero') },
    { label: 'Pack', onClick: () => openPanel('pack') },
    { label: 'Chronicle', onClick: () => openPanel('chronicle') },
    { label: 'Camp', onClick: () => openPanel('camp') },
  ];
  const utilities = [
    { label: 'Shop', onClick: () => window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: 'shop' } })) },
    { label: 'Save', onClick: () => dispatch('SET_MODAL', 'save') },
  ];

  const handleGoldScan = async () => {
    if (scanningGold || state.loading) return;
    setHoverInfo(null);
    setScanningGold(true);
    try {
      const res = await scanChatForMissedGold(state);
      dispatch('SET_FLAG', { key: 'gold_scanned_turn', value: res.latestTurn });
      if (res.ok && res.netDelta !== 0) {
        dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: res.netDelta });
        const detail = res.entries.map(e => `${e.delta > 0 ? '+' : ''}${e.delta} gp (${e.reason})`).join(', ');
        const msg = `🪙 AI Gold Audit: ${detail} → ${res.netDelta > 0 ? '+' : ''}${res.netDelta} gp applied.`;
        dispatch('ADD_SYSTEM', { text: msg });
        dispatch('SET_TOAST', msg);
      } else {
        dispatch('SET_TOAST', res.summary || '🪙 Gold matches recent story — no missed changes.');
      }
      setTimeout(() => dispatch('SET_TOAST', null), 3500);
    } catch {
      dispatch('SET_TOAST', '🪙 Could not scan chat for gold right now.');
      setTimeout(() => dispatch('SET_TOAST', null), 2600);
    } finally {
      setScanningGold(false);
    }
  };

  const handleQuestSync = async () => {
    if (scanningQuests || state.loading) return;
    setScanningQuests(true);
    try {
      const res = await scanChatForQuests(state);
      dispatch('SET_FLAG', { key: 'quests_scanned_turn', value: res.latestTurn });
      let changed = 0;
      for (const q of (res.added || [])) {
        dispatch('ADD_QUEST', { title: q.title, description: q.description, objectives: q.objectives, status: 'active' });
        changed += 1;
      }
      for (const title of (res.completed || [])) {
        dispatch('ADD_QUEST', { title, status: 'completed' });
        changed += 1;
      }
      for (const title of (res.failed || [])) {
        dispatch('ADD_QUEST', { title, status: 'failed' });
        changed += 1;
      }
      const msg = changed > 0
        ? `📜 Quest Sync: ${res.summary || `Updated ${changed} quest(s).`}`
        : (res.summary || '📜 Quests are already up to date.');
      if (changed > 0) dispatch('ADD_SYSTEM', { text: msg });
      dispatch('SET_TOAST', msg);
      setTimeout(() => dispatch('SET_TOAST', null), 3200);
    } catch {
      dispatch('SET_TOAST', '📜 Could not sync quests right now.');
      setTimeout(() => dispatch('SET_TOAST', null), 2600);
    } finally {
      setScanningQuests(false);
    }
  };

  return (
    <aside className="mmo-sidebar" aria-label="Character, status and actions">
      <HoverInfoCard info={hoverInfo} />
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
          <div className="mmo-portrait-fallback" role="img" aria-label="Hero emblem">
            {artStatus?.active && artStatus.kind === 'portrait' && artStatus.previewUrl && (
              <img src={artStatus.previewUrl} alt="Live portrait preview" className="mmo-portrait-preview" />
            )}
            <div className="mmo-portrait-crest">
              <span>{portraitFallback}</span>
            </div>
            {artStatus?.active && artStatus.kind === 'portrait' ? (
              <small>Painting portrait {artStatus.pct || 0}%…</small>
            ) : onRetryArt ? (
              <button
                type="button"
                className="mmo-paint-pfp-btn"
                onClick={(e) => { e.stopPropagation(); onRetryArt({ keepSeed: true }); }}
              >
                ✦ Paint Portrait
              </button>
            ) : null}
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
          <span className="mmo-scene-pin" aria-hidden="true">◈</span>
          <b>{location}</b>
        </div>
        <div className="mmo-scene-chips">
          <span className="mmo-chip-ac">🛡 AC {state.armorClass ?? 10}</span>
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
        <button
          type="button"
          className="mmo-gold-btn"
          disabled={scanningGold || state.loading}
          onClick={handleGoldScan}
          onMouseEnter={(e) => setHoverInfo({
            rect: e.currentTarget.getBoundingClientRect(),
            title: '🪙 Gold Purse · AI Sync',
            badge: `${resources.gold || 0} gp`,
            body: 'Gold normally updates automatically. Click anytime to scan recent chat with AI for any missed payments or rewards.',
            footer: 'Tracks already-scanned turns so clicking twice never double-counts.',
          })}
          onMouseLeave={() => setHoverInfo(null)}
        >
          <em aria-hidden="true">🪙</em> {scanningGold ? 'Scanning…' : 'Gold'} <b>{resources.gold || 0}</b>
        </button>
        <button
          type="button"
          className={`mmo-rep-btn tone-${rep.tone}`}
          onClick={() => openPanel('hero')}
          onMouseEnter={(e) => setHoverInfo({
            rect: e.currentTarget.getBoundingClientRect(),
            title: `${rep.icon} Reputation · ${rep.label}`,
            badge: `${rep.score >= 0 ? '+' : ''}${rep.score}/10`,
            body: `Standing in ${rep.location}. Shop prices: ${rep.priceDeltaPct > 0 ? `+${rep.priceDeltaPct}% surcharge` : rep.priceDeltaPct < 0 ? `${rep.priceDeltaPct}% discount` : 'standard'}.`,
            footer: rep.dislikedNpcs.length > 0
              ? `Friction with: ${rep.dislikedNpcs.slice(0, 2).map(n => n.name).join(', ')}`
              : rep.likedNpcs.length > 0
                ? `Friends: ${rep.likedNpcs.slice(0, 2).map(n => n.name).join(', ')}`
                : 'Being kind lowers prices; rudeness can raise prices or trigger pranks & payback.',
          })}
          onMouseLeave={() => setHoverInfo(null)}
        >
          <em aria-hidden="true">{rep.icon}</em> {rep.label}
        </button>
        {showCredits && <span title="Helios-9 Credits"><em aria-hidden="true">💠</em> Credits <b>{state.credits || 0}</b></span>}
      </div>

      <details className="preference-fold hero-tools" open>
        <summary>Character &amp; gear</summary>
        <div className="mmo-action-grid four-col">
          {actions.map(action => (
            <button key={action.label} className="mmo-action-btn" onClick={action.onClick} title={action.label}>
              <span>{action.label}</span>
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

      {activeQuests.length > 0 && (
        <div className="mmo-quests-card" aria-label="Active quests">
          <div className="mmo-quests-head">
            <span>📜 Active Quests</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn-tiny"
                disabled={scanningQuests || state.loading}
                onClick={handleQuestSync}
                title="Scan recent chat with AI for accepted or completed quests"
              >
                {scanningQuests ? '…' : '↻'}
              </button>
              <b>{activeQuests.length}</b>
            </div>
          </div>
          {activeQuests.slice(0, 4).map((q, idx) => {
            const nextObj = Array.isArray(q.objectives)
              ? (q.objectives.find(o => o && !o.done)?.text || q.objectives[0]?.text || '')
              : '';
            const detail = nextObj || q.description || q.location || '';
            return (
              <button
                key={q.id || q.title || idx}
                type="button"
                className="mmo-quest-item"
                onClick={() => openPanel('chronicle')}
                title={detail || q.title || q.name}
              >
                <strong>{q.title || q.name || 'Accepted Quest'}</strong>
                {detail && <small>{detail}</small>}
              </button>
            );
          })}
        </div>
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
