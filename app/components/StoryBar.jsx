import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';

export default function StoryBar({ layout, setLayout, showMap, onBoard, onOracle, onPaint, onJournal }) {
  const { state, dispatch } = useGame();
  const [expanded, setExpanded] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [draftTags, setDraftTags] = useState('');
  const [draftMode, setDraftMode] = useState('');
  const place = state.currentLocation || 'Aurelia Crossing';
  const hub = state.locationEnvironment === 'scifi' || /helios/i.test(place)
    ? 'Terminal' : /vespera/i.test(place) ? 'Ledger' : 'Board';
  const subject = state.quests?.active?.[0]?.title || state.playerGoals?.find(g => g.status === 'active')?.title;
  const guided = state.guidedMode;
  const isGmMode = state.roleMode === 'gm';
  const modeLabel = isGmMode ? 'Gamemaster' : guided ? 'Guided' : 'Player';
  const canResume = Boolean(state.flags?.rift_step || state.flags?.dock_clerk_paid || state.flags?.cylinder_clue_found ||
    state.quests?.active?.some(quest => quest.title === 'The Missing Dock Clerk'));
  const lastNarration = [...(state.history || [])].reverse().find(e => e?.type === 'narration') || null;

  const toggleTagsPopover = () => {
    if (!tagsOpen) {
      setDraftTags(lastNarration?.imageTags || '');
      setDraftMode(lastNarration?.imageMode || '');
    }
    setTagsOpen(v => !v);
  };

  const handlePaintWithTags = (e) => {
    e.preventDefault();
    const cleaned = draftTags.trim();
    dispatch('UPDATE_LAST_NARRATION_IMAGE_TAGS', { imageTags: cleaned, imageMode: draftMode });
    onPaint({ imageTags: cleaned, imageMode: draftMode });
    setTagsOpen(false);
  };

  return (
    <header className="mmo-story-bar">
      <div className="chapter">
        <span className="kicker">{modeLabel} · Day {state.day || 1} · Turn {state.turn || 0}</span>
        <h2>{place}</h2>
      </div>
      <div className="reading-buttons">
        {!isGmMode && guided && (
          <button
            type="button"
            disabled={state.loading}
            onClick={() => {
              dispatch('SET_GUIDED_MODE', false);
              setExpanded(false);
              setTagsOpen(false);
              setLayout('auto');
            }}
            title="Switch from offline guided story to full freeform AI narrator"
          >
            Switch to AI
          </button>
        )}
        <button className="desk-only" aria-pressed={layout === 'focus'}
          onClick={() => setLayout(layout === 'focus' ? 'auto' : 'focus')}>{layout === 'focus' ? 'Exit focus' : 'Focus'}</button>
        <button className="desk-only" aria-pressed={showMap}
          onClick={() => setLayout(showMap ? 'book' : 'map')}>{showMap ? 'Hide map' : 'Map'}</button>
        <button className={guided ? '' : 'ai-tools'} aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>Tools {expanded ? '−' : '+'}</button>
      </div>
      <div className={`mmo-story-bar-actions ${expanded ? 'is-open' : ''} ${guided ? 'guided' : ''}`}>
        {subject && <button className="current-quest" onClick={onJournal} title={subject}>{subject}</button>}
        <button className="mmo-story-btn" onClick={() => window.dispatchEvent(new CustomEvent('arcane-inspect', { detail: {} }))} title="Ask without taking a turn">Info</button>
        <button className="mmo-story-btn" onClick={onBoard} title="Guild contracts and trade">{hub}</button>
        <button className="mmo-story-btn" onClick={() => dispatch('SET_MODAL', 'adventure_hub')} title="Mystery Board, Downtime, Mail, Heists, Cartridges & Legacy">World Hub</button>
        <button className="mmo-story-btn" onClick={() => dispatch('SET_MODAL', 'session_zero')} title="Configure Session Zero tone, crunch & campaign mode">Session 0</button>
        <button className="mmo-story-btn" onClick={onOracle} title="Oracle of Fate (Ctrl+O)">Oracle</button>
        <button className="mmo-story-btn" onClick={() => onPaint()} disabled={state.loading || !state.history.length}
          title="Illustrate this scene with ComfyUI">Paint</button>
        {state.sceneIllustrations?.length > 0 && (
          <button className="mmo-story-btn" onClick={() => dispatch('SET_MODAL', 'gallery')}>Gallery</button>
        )}
        {!isGmMode && (guided || canResume) && <button className="mmo-story-btn" disabled={state.loading} onClick={() => {
          dispatch('SET_GUIDED_MODE', !guided);
          setExpanded(false);
          setTagsOpen(false);
          setLayout('auto');
        }}>{guided ? 'Switch to AI' : 'Resume guided'}</button>}
        {!guided && (
          <button
            type="button"
            className={`mmo-story-btn ${tagsOpen ? 'active' : ''}`}
            onClick={toggleTagsPopover}
            disabled={state.loading || !lastNarration}
            aria-expanded={tagsOpen}
            title="Tweak ComfyUI scene tags before painting"
          >
            ⋯
          </button>
        )}
      </div>
      {tagsOpen && (
        <form className="paint-tags-popover" onSubmit={handlePaintWithTags}>
          <input
            type="text"
            className="paint-tags-input"
            value={draftTags}
            maxLength={280}
            onChange={e => setDraftTags(e.target.value)}
            placeholder="Comma-separated scene tags (e.g. amber eyes, lantern glow, close-up)"
            aria-label="Edit scene image tags"
          />
          <select
            className="paint-tags-mode"
            value={draftMode}
            onChange={e => setDraftMode(e.target.value)}
            aria-label="Scene render profile"
          >
            <option value="">Auto mode</option>
            <option value="default">Default</option>
            <option value="feral">Feral</option>
            <option value="duo">Duo</option>
            <option value="scifi">Sci-Fi</option>
          </select>
          <button type="submit" className="mmo-story-btn active">Paint</button>
          <button type="button" className="mmo-story-btn" onClick={() => setTagsOpen(false)} aria-label="Close tags editor">✕</button>
        </form>
      )}
    </header>
  );
}
