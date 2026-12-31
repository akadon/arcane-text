import { useState, useEffect } from 'react';
import { useGame } from '../state/GameContext.jsx';
import HoverInfoCard from './HoverInfoCard.jsx';

const CHAT_ZOOM_KEY = 'at_chat_zoom';
const SCENE_VIBES = [
  { id: 'auto', label: 'Vibe: Auto', tip: 'Automatically matches the live mood of your scene (warm, playful, quiet, gritty, or discovery).' },
  { id: 'warm', label: 'Vibe: Warm', tip: 'Prioritizes character chemistry, tenderness, and tactile closeness with zero outside interruptions.' },
  { id: 'playful', label: 'Vibe: Playful', tip: 'Leans into wit, teasing, character quirks, and light banter.' },
  { id: 'gritty', label: 'Vibe: Gritty', tip: 'Sharpens stakes, tension, and visceral action.' },
  { id: 'mysterious', label: 'Vibe: Mystery', tip: 'Emphasizes uncanny details and layered clues without riddle-spam.' },
];

function loadChatZoom() {
  try {
    const val = Number(localStorage.getItem(CHAT_ZOOM_KEY));
    if (Number.isFinite(val) && val >= 80 && val <= 160) return Math.round(val / 10) * 10;
  } catch { /* ignore */ }
  return 100;
}

export default function StoryBar({ layout, setLayout, showMap, onBoard, onOracle, onPaint, onJournal }) {
  const { state, dispatch } = useGame();
  const [expanded, setExpanded] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [draftTags, setDraftTags] = useState('');
  const [draftMode, setDraftMode] = useState('');
  const [hoverInfo, setHoverInfo] = useState(null);
  const [chatZoom, setChatZoom] = useState(loadChatZoom);

  useEffect(() => {
    document.documentElement.style.setProperty('--chat-zoom', String(chatZoom / 100));
    try { localStorage.setItem(CHAT_ZOOM_KEY, String(chatZoom)); } catch { /* ignore */ }
  }, [chatZoom]);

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
  const timeOfDay = state.timeOfDay || 'morning';
  const timeLabel = timeOfDay.charAt(0).toUpperCase() + timeOfDay.slice(1);
  const nightTurns = Number(state.flags?.night_turns_awake || 0);
  const daylightBadge = timeOfDay === 'night'
    ? (nightTurns >= 3
      ? { cls: 'late-night', label: '⚠ Late Night · Rest!', tip: 'You have been awake deep into the night. Click to open Camp and take a Long Rest before exhaustion hits.' }
      : { cls: 'night', label: '🌙 Night · Rest soon', tip: 'Night has fallen. Click to open Camp when you are ready to rest.' })
    : timeOfDay === 'evening'
      ? { cls: 'evening', label: '🌆 Dusk soon', tip: 'Evening is setting in — nightfall is only a few turns away.' }
      : null;

  const hoverTip = (title, body, badge = '') => ({
    onMouseEnter: (e) => setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      preferBelow: true,
      title,
      badge,
      body,
    }),
    onMouseLeave: () => setHoverInfo(null),
    onFocus: (e) => setHoverInfo({
      rect: e.currentTarget.getBoundingClientRect(),
      preferBelow: true,
      title,
      badge,
      body,
    }),
    onBlur: () => setHoverInfo(null),
  });

  const toggleTagsPopover = () => {
    setHoverInfo(null);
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

  const activeVibeId = String(state.flags?.scene_vibe || 'auto');
  const activeVibe = SCENE_VIBES.find(v => v.id === activeVibeId) || SCENE_VIBES[0];
  const cycleVibe = () => {
    const idx = SCENE_VIBES.findIndex(v => v.id === activeVibe.id);
    const next = SCENE_VIBES[(idx + 1) % SCENE_VIBES.length];
    dispatch('SET_FLAG', { key: 'scene_vibe', value: next.id });
    dispatch('SET_TOAST', `Scene ${next.label}`);
    setTimeout(() => dispatch('SET_TOAST', null), 1800);
  };

  return (
    <header className="mmo-story-bar">
      <HoverInfoCard info={hoverInfo} />
      <div className="chapter">
        <span className="kicker">
          {modeLabel} · Day {state.day || 1} · {timeLabel} · Turn {state.turn || 0}
          {daylightBadge && (
            <button
              type="button"
              className={`daylight-pill ${daylightBadge.cls}`}
              onClick={() => window.dispatchEvent(new CustomEvent('arcane-panel', { detail: { tab: 'camp' } }))}
              {...hoverTip(daylightBadge.label, daylightBadge.tip, 'Clock')}
            >
              {daylightBadge.label}
            </button>
          )}
        </span>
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
            {...hoverTip('Switch to AI', 'Switch from offline guided play to full freeform AI narration.')}
          >
            Switch to AI
          </button>
        )}
        <div className="chat-zoom-group" role="group" aria-label="Chat text zoom">
          <button
            type="button"
            disabled={chatZoom <= 80}
            onClick={() => setChatZoom(z => Math.max(80, z - 10))}
            aria-label="Zoom out chat"
            title="Smaller chat text"
          >
            −
          </button>
          <button
            type="button"
            className="chat-zoom-pct"
            onClick={() => setChatZoom(100)}
            aria-label={`Chat zoom ${chatZoom}%, click to reset`}
            {...hoverTip('Chat Zoom', 'Adjust reading text size in the story chat. Click the percentage to reset to 100%.', `${chatZoom}%`)}
          >
            {chatZoom}%
          </button>
          <button
            type="button"
            disabled={chatZoom >= 160}
            onClick={() => setChatZoom(z => Math.min(160, z + 10))}
            aria-label="Zoom in chat"
            title="Larger chat text"
          >
            +
          </button>
        </div>
        <button className="desk-only" aria-pressed={layout === 'focus'}
          onClick={() => setLayout(layout === 'focus' ? 'auto' : 'focus')}>{layout === 'focus' ? 'Exit focus' : 'Focus'}</button>
        <button className="desk-only" aria-pressed={showMap}
          onClick={() => setLayout(showMap ? 'book' : 'map')}>{showMap ? 'Hide map' : 'Map'}</button>
        <button className={guided ? '' : 'ai-tools'} aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>Tools {expanded ? '−' : '+'}</button>
      </div>
      <div className={`mmo-story-bar-actions ${expanded ? 'is-open' : ''} ${guided ? 'guided' : ''}`}>
        {subject && <button className="current-quest" onClick={onJournal} title={subject}>{subject}</button>}
        <button
          type="button"
          className="mmo-story-btn"
          aria-pressed={activeVibe.id !== 'auto'}
          onClick={cycleVibe}
          {...hoverTip(activeVibe.label, `${activeVibe.tip} Click to cycle scene tone.`, 'Tone')}
        >
          {activeVibe.label}
        </button>
        <button
          className="mmo-story-btn"
          onClick={() => { setHoverInfo(null); window.dispatchEvent(new CustomEvent('arcane-inspect', { detail: {} })); }}
          {...hoverTip('Scene Info', 'Ask out-of-character questions about the current scene, people, or clues — time stays paused.', 'OOC')}
        >
          Info
        </button>
        <button
          className="mmo-story-btn"
          onClick={() => { setHoverInfo(null); onBoard(); }}
          {...hoverTip(hub, 'Browse local guild contracts, bounties, and currency exchange.')}
        >
          {hub}
        </button>
        <button
          className="mmo-story-btn"
          onClick={() => { setHoverInfo(null); dispatch('SET_MODAL', 'adventure_hub'); }}
          {...hoverTip('World Hub', 'Downtime training & crafting, Mystery Clue Board, Dawn Mail, Campfire scenes, and Special Encounters.')}
        >
          World Hub
        </button>
        <button
          className="mmo-story-btn"
          onClick={() => { setHoverInfo(null); dispatch('SET_MODAL', 'session_zero'); }}
          {...hoverTip('Campaign Setup', 'Tune story tone, combat rules (Story / Tactical / Crunch), pacing director, and campaign format.', 'Rules')}
        >
          Campaign
        </button>
        <button
          className="mmo-story-btn"
          onClick={() => { setHoverInfo(null); onOracle(); }}
          {...hoverTip('Oracle of Fate', 'Ask a yes/no question of fate for unexpected twists and solo GM guidance (Ctrl+O).', 'Fate')}
        >
          Oracle
        </button>
        <button
          className="mmo-story-btn"
          onClick={() => { setHoverInfo(null); onPaint(); }}
          disabled={state.loading || !state.history.length}
          {...hoverTip('Paint Scene', 'Illustrate the current story moment with local ComfyUI.')}
        >
          Paint
        </button>
        {state.sceneIllustrations?.length > 0 && (
          <button
            className="mmo-story-btn"
            onClick={() => { setHoverInfo(null); dispatch('SET_MODAL', 'gallery'); }}
            {...hoverTip('Art Gallery', 'Browse all scene illustrations painted during this campaign.')}
          >
            Gallery
          </button>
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
            {...hoverTip('Scene Art Tags', 'Tweak custom visual tags or render mode before painting.')}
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
