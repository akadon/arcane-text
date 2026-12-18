import { useGame } from '../context/GameContext';
import { characterPortraitSignature } from '../services/media';
import { useMediaSrc } from '../hooks/useMediaSrc';

const TYPE_ICON = {
  weapon: '⚔', armor: '🛡', consumable: '🧪', quest: '📜', misc: '✦',
};

function itemIcon(item) {
  if (!item) return '·';
  if (item.identified === false) return '❔';
  if (item.category === 'shield') return '🛡';
  if (item.category === 'ring') return '💍';
  if (item.category === 'amulet') return '📿';
  return TYPE_ICON[item.type] || TYPE_ICON[item.category] || '✦';
}

export default function MmoSidebar({ openPanel, artStatus = null, onCancelArt = null }) {
  const { state, dispatch } = useGame();
  const character = state.character || {};
  const resources = state.resources || {};
  const inventory = state.inventory || [];
  const hpPct = Math.max(0, Math.min(100, ((character.hp || 0) / Math.max(1, character.maxHp || 1)) * 100));
  const xpNext = Math.max(1, (state.level || 1) * 100);
  const xpPct = Math.max(0, Math.min(100, ((state.xp || 0) / xpNext) * 100));
  const rawPortrait = useMediaSrc(state.characterPortrait);
  const portraitStale = Boolean(rawPortrait && state.characterPortrait?.promptSignature !== characterPortraitSignature(character, state.bodyAnatomy));
  const portraitFormMismatch = Boolean(
    portraitStale
    && String(state.characterPortrait?.form || 'Baseline').toLowerCase() !== String(character.form || 'Baseline').toLowerCase(),
  );
  const portrait = portraitFormMismatch ? '' : rawPortrait;
  const portraitFallback = (character.name || '✦').slice(0, 1).toUpperCase();
  const location = state.currentLocation || 'Aurelia Crossing';
  const conditions = state.conditions || [];
  const curses = (state.curses || []).filter(c => !c.removed);
  const form = String(character.form || '').trim();
  const transformedForm = form && !/^(human|original|normal|true|mortal)$/i.test(form) ? form : '';
  const quickItems = inventory
    .filter(item => item.identified !== false && (
      item.type === 'consumable' || item.stats?.healing > 0 || item.charges || item.spells?.length > 0
    ))
    .slice(0, 4);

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

  const handleQuickItem = (item) => {
    if (item.type === 'consumable' || item.stats?.healing > 0) {
      window.dispatchEvent(new CustomEvent('arcane-use-item', { detail: { itemId: item.id } }));
    } else {
      openPanel('pack');
    }
  };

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

      {quickItems.length > 0 && (
        <div className="mmo-section">
          <div className="mmo-section-head">
            <span>Quick Use</span>
            <button onClick={() => openPanel('pack')}>All {inventory.length}</button>
          </div>
          <div className="mmo-quick-grid">
            {quickItems.map(item => (
              <button key={item.id} className="mmo-quick-item" onClick={() => handleQuickItem(item)} title={item.name}>
                <span className="mmo-item-icon">{itemIcon(item)}</span>
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mmo-section">
        <div className="mmo-section-head"><span>Actions</span></div>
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
      </div>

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
