import { useState, useEffect, useMemo } from 'react';
import { useGame } from '../context/GameContext';
import { STORIES, RACES, SEXES, CLASSES, BACKGROUNDS } from '../data/gameData';

function StoryCard({ story, selected, onSelect }) {
  return (
    <button
      className={`story-card ${selected ? 'selected' : ''}`}
      onClick={() => onSelect(story)}
    >
      <h3>{story.title}</h3>
      <span className="story-meta">{story.genre} &middot; {story.difficulty}</span>
      <p>{story.description}</p>
    </button>
  );
}

export default function SetupScreen() {
  const { state, dispatch } = useGame();
  const [step, setStep] = useState('login'); // 'login' | 'create'
  const [playerName, setPlayerName] = useState(state.username || '');

  // Character creation fields
  const [charName, setCharName] = useState('');
  const [sex, setSex] = useState('male');
  const [race, setRace] = useState('Human');
  const [customRace, setCustomRace] = useState('');
  const [cls, setCls] = useState(CLASSES[0]);
  const [background, setBackground] = useState(BACKGROUNDS[0]);
  const [selectedStory, setSelectedStory] = useState(STORIES[0]);
  const [existingSaves, setExistingSaves] = useState([]);

  useEffect(() => {
    const key = `at_saves_${playerName.trim() || state.username || 'default'}`;
    try {
      const saves = JSON.parse(localStorage.getItem(key) || '{}');
      const slots = Object.entries(saves)
        .filter(([k]) => k.startsWith('slot_'))
        .map(([k, v]) => ({ slot: k.replace('slot_', ''), ...v }));
      setExistingSaves(slots);
    } catch {
      setExistingSaves([]);
    }
  }, [playerName, state.username]);

  const isPresetRace = !customRace.trim();

  // Live stat preview
  const statPreview = useMemo(() => {
    const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const raceData = isPresetRace ? RACES.find(r => r.name === race) : null;
    const raceStats = raceData?.stats || {};
    const classStats = cls?.stats || {};
    const bgStats = background?.stats || {};

    const result = {};
    for (const k of Object.keys(base)) {
      result[k] = base[k] + (raceStats[k] || 0) + (classStats[k] || 0) + (bgStats[k] || 0);
    }
    return result;
  }, [isPresetRace, race, cls, background]);

  const effectiveRace = customRace.trim() || race;
  const hpBonus = (isPresetRace && race === 'Dwarf') ? 15 : 0;

  const handleLogin = () => {
    if (!playerName.trim()) return;
    dispatch('SET_USERNAME', playerName.trim());
  };

  const handleContinue = (data) => {
    if (!data) return;
    dispatch('SET_USERNAME', playerName.trim());
    const restored = {
      ...data,
      story: STORIES.find(s => s.id === data.storyId) || STORIES[0],
    };
    dispatch('RESTORE_STATE', restored);
  };

  const handleCreateNew = () => {
    if (!playerName.trim()) return;
    dispatch('SET_USERNAME', playerName.trim());
    if (!charName.trim()) {
      setCharName(playerName.trim());
    }
    setStep('create');
  };

  const startGame = () => {
    const finalCharName = charName.trim() || playerName.trim();
    let raceName, raceStats;
    if (customRace.trim()) {
      raceName = customRace.trim();
      raceStats = {};
    } else {
      const raceData = RACES.find(r => r.name === race) || RACES[0];
      raceName = raceData.name;
      raceStats = raceData.stats || {};
    }

    const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const stats = Object.fromEntries(
      Object.keys(base).map(k => [
        k,
        base[k] + (raceStats[k] || 0) + (cls.stats[k] || 0) + (background.stats[k] || 0),
      ])
    );

    const sexLabel = SEXES.find(s => s.id === sex)?.label || sex;
    const desc = `A ${sexLabel.toLowerCase()} ${raceName.toLowerCase()} ${cls.name.toLowerCase()}, ${background.name.toLowerCase()}, beginning their journey.`;

    const startingItems = [...cls.items, ...background.items];

    dispatch('START_GAME', {
      story: selectedStory,
      character: {
        name: finalCharName,
        sex: sexLabel,
        race: raceName,
        class: cls.name,
        background: background.name,
        description: desc,
        hp: 100 + hpBonus,
        maxHp: 100 + hpBonus,
        stats,
        status: [],
      },
      startingItems,
    });
  };

  const loadSave = (data) => {
    dispatch('SET_USERNAME', playerName.trim());
    const restored = {
      ...data,
      story: STORIES.find(s => s.id === data.storyId) || STORIES[0],
    };
    dispatch('RESTORE_STATE', restored);
  };

  // ========================
  // LOGIN SCREEN
  // ========================
  if (step === 'login') {
    return (
      <div className="setup-screen">
        <div className="setup-header">
          <h1 className="setup-title">Arcane Text</h1>
          <p className="setup-subtitle">AI-Driven Text Adventure Engine</p>
        </div>

        <div className="setup-panel setup-panel-narrow">
          <div className="login-input-group">
            <label className="setup-label">Your Name</label>
            <input
              className="setup-input setup-input-lg"
              type="text"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
              placeholder="What should we call you?"
              autoFocus
            />
          </div>

          {existingSaves.length > 0 && (
            <div className="continue-section">
              <div className="continue-header">
                <span className="continue-icon">📂</span>
                <span>Welcome back, <strong>{playerName.trim()}</strong></span>
              </div>
              <div className="save-slots-mini">
                {existingSaves.map((data) => (
                  <button
                    key={data.slot}
                    className="btn-ghost load-save-btn"
                    onClick={() => loadSave(data)}
                  >
                    <span className="load-save-name">
                      {data.character?.name || 'Unknown'}
                      <span className="load-save-race"> the {data.character?.race || '?'}</span>
                    </span>
                    <span className="save-meta">
                      {data.character?.class ? `${data.character.class} · ` : ''}
                      Turn {data.turn}, Lv {data.level} · {data.storyTitle || data.story?.title}
                    </span>
                    <span className="save-date">{new Date(data.savedAt).toLocaleDateString()}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            className="btn-primary btn-create-new"
            onClick={handleCreateNew}
            disabled={!playerName.trim()}
          >
            Create New Adventure
          </button>
        </div>
      </div>
    );
  }

  // ========================
  // CHARACTER CREATION
  // ========================
  const statNames = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

  return (
    <div className="setup-screen create-screen">
      <div className="setup-header">
        <h1 className="setup-title">Arcane Text</h1>
        <p className="setup-subtitle">
          Forge your legend, <strong>{playerName.trim()}</strong>
        </p>
      </div>

      <div className="setup-panel create-panel">
        {/* Stat Preview */}
        <div className="stat-preview-bar">
          {statNames.map(s => (
            <div key={s} className="stat-preview-item">
              <span className="stat-preview-name">{s.toUpperCase()}</span>
              <span className="stat-preview-val">{statPreview[s]}</span>
            </div>
          ))}
        </div>

        {/* Character Name & Sex */}
        <div className="create-row-2col">
          <div className="setup-section">
            <label className="setup-label">Character Name</label>
            <input
              className="setup-input"
              type="text"
              value={charName}
              onChange={e => setCharName(e.target.value)}
              placeholder={playerName.trim() || 'Enter character name'}
            />
          </div>
          <div className="setup-section">
            <label className="setup-label">Sex</label>
            <div className="sex-row">
              {SEXES.map(s => (
                <button
                  key={s.id}
                  className={`sex-btn ${sex === s.id ? 'selected' : ''}`}
                  onClick={() => setSex(s.id)}
                >
                  <span className="sex-icon">{s.icon}</span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Race */}
        <div className="setup-section">
          <label className="setup-label">Race</label>
          <div className="race-grid">
            {RACES.map(r => (
              <button
                key={r.id}
                className={`race-btn ${race === r.name && isPresetRace ? 'selected' : ''}`}
                onClick={() => { setRace(r.name); setCustomRace(''); }}
              >
                <strong>{r.name}</strong>
                <span className="race-desc">{r.desc}</span>
                <span className="race-bonus">{r.bonus}</span>
              </button>
            ))}
          </div>
          <input
            className="setup-input custom-race-input"
            type="text"
            value={customRace}
            onChange={e => setCustomRace(e.target.value)}
            placeholder="Or type your own (Dragonborn, Goblin, Android...)"
          />
        </div>

        {/* Class */}
        <div className="setup-section">
          <label className="setup-label">Class</label>
          <div className="class-grid">
            {CLASSES.map(c => (
              <button
                key={c.id}
                className={`class-card ${cls.id === c.id ? 'selected' : ''}`}
                onClick={() => setCls(c)}
              >
                <span className="class-icon">{c.icon}</span>
                <div className="class-info">
                  <strong>{c.name}</strong>
                  <span className="class-desc">{c.desc}</span>
                  <span className="class-stats">
                    {Object.entries(c.stats).filter(([,v]) => v > 0).map(([k, v]) => `+${v} ${k.toUpperCase()}`).join(' · ')}
                  </span>
                  <span className="class-items">
                    Starts with: {c.items.map(i => i.name).join(', ')}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Background */}
        <div className="setup-section">
          <label className="setup-label">Background</label>
          <div className="background-grid">
            {BACKGROUNDS.map(bg => (
              <button
                key={bg.id}
                className={`bg-card ${background.id === bg.id ? 'selected' : ''}`}
                onClick={() => setBackground(bg)}
              >
                <div className="bg-info">
                  <strong>{bg.name}</strong>
                  <span className="bg-desc">{bg.desc}</span>
                  <span className="bg-stat">
                    {Object.entries(bg.stats).filter(([,v]) => v > 0).map(([k, v]) => `+${v} ${k.toUpperCase()}`).join(' · ') || 'Mysterious'}
                  </span>
                  <span className="bg-items">
                    {bg.items.map(i => i.name).join(', ')}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Story */}
        <div className="setup-section">
          <label className="setup-label">Story</label>
          <div className="story-grid">
            {STORIES.map(s => (
              <StoryCard
                key={s.id}
                story={s}
                selected={selectedStory.id === s.id}
                onSelect={setSelectedStory}
              />
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="setup-actions">
          <button className="btn-ghost" onClick={() => setStep('login')}>
            &larr; Back
          </button>
          <button className="btn-primary start-btn" onClick={startGame}>
            Begin Adventure
          </button>
        </div>
      </div>
    </div>
  );
}
