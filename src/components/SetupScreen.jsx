import { useState, useEffect, useMemo } from 'react';
import ScenarioEditor from './ScenarioEditor';
import { useGame } from '../context/GameContext';
import { getStories, getRaces, getClasses, getBackgrounds, saveCustomData, SEXES, STORIES, RACES, CLASSES, BACKGROUNDS } from '../data/gameData';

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

const STEPS = [
  { id: 'race', label: 'Race' },
  { id: 'class', label: 'Class' },
  { id: 'background', label: 'Background' },
  { id: 'stats', label: 'Stats' },
  { id: 'identity', label: 'Identity' },
  { id: 'story', label: 'Story' },
];

function rollStat() {
  const dice = Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);
  dice.sort((a, b) => b - a);
  return dice.slice(0, 3).reduce((s, v) => s + v, 0);
}

function rollAllStats() {
  return Array.from({ length: 6 }, () => rollStat()).sort((a, b) => b - a);
}

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

export default function SetupScreen() {
  const { state, dispatch } = useGame();
  const [step, setStep] = useState('login');
  const [playerName, setPlayerName] = useState(state.username || '');
  const [stepIdx, setStepIdx] = useState(0);

  // Creation fields
  const [charName, setCharName] = useState('');
  const [sex, setSex] = useState('male');
  const [race, setRace] = useState('Human');
  const [customRace, setCustomRace] = useState('');
  const [cls, setCls] = useState(() => getClasses()[0]);
  const [background, setBackground] = useState(() => getBackgrounds()[0]);
  const [selectedStory, setSelectedStory] = useState(() => getStories()[0]);
  const [difficulty, setDifficulty] = useState('Medium');
  const [existingSaves, setExistingSaves] = useState([]);
  const [showEditor, setShowEditor] = useState(false);
  const [rolledStats, setRolledStats] = useState(() => rollAllStats());
  const [assignments, setAssignments] = useState({});
  const [statMethod, setStatMethod] = useState('rolled');

  // Merge base + custom data
  const stories = useMemo(() => getStories(), []);
  const races = useMemo(() => getRaces(), []);
  const classes = useMemo(() => getClasses(), []);
  const backgrounds = useMemo(() => getBackgrounds(), []);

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

  useEffect(() => {
    // Auto-assign stats when rolled values or class change
    const vals = statMethod === 'standard' ? [...STANDARD_ARRAY] : [...rolledStats];
    const order = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    const primary = Object.entries(cls.stats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const newAssign = {};
    let idx = 0;
    // Assign highest to primary class stats
    for (const [statName] of primary) {
      if (idx < vals.length) newAssign[statName] = vals[idx++];
    }
    // Assign remaining to other stats
    for (const s of order) {
      if (!(s in newAssign) && idx < vals.length) newAssign[s] = vals[idx++];
    }
    setAssignments(newAssign);
  }, [rolledStats, statMethod, cls.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const isPresetRace = !customRace.trim();
  const effectiveRace = customRace.trim() || race;

  const racialStats = useMemo(() => {
    if (!isPresetRace) return {};
    const r = races.find(r => r.name === race);
    return r?.stats || {};
  }, [race, isPresetRace]);

  const computedStats = useMemo(() => {
    const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const result = {};
    for (const k of Object.keys(base)) {
      result[k] = (assignments[k] || 10) + (racialStats[k] || 0) + (cls.stats[k] || 0) + (background.stats[k] || 0);
    }
    return result;
  }, [assignments, racialStats, cls, background]);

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
      story: stories.find(s => s.id === data.storyId) || stories[0],
    };
    dispatch('RESTORE_STATE', restored);
  };

  const handleCreateNew = () => {
    if (!playerName.trim()) return;
    dispatch('SET_USERNAME', playerName.trim());
    if (!charName.trim()) setCharName(playerName.trim());
    setStep('create');
  };

  const startGame = () => {
    const finalCharName = charName.trim() || playerName.trim();
    let raceName;
    if (customRace.trim()) {
      raceName = customRace.trim();
    } else {
      const raceData = races.find(r => r.name === race) || races[0];
      raceName = raceData.name;
    }

    const sexLabel = SEXES.find(s => s.id === sex)?.label || sex;
    const desc = `A ${sexLabel.toLowerCase()} ${raceName.toLowerCase()} ${cls.name.toLowerCase()}, ${background.name.toLowerCase()}, beginning their journey.`;

    const startingItems = [...cls.items, ...background.items];

    dispatch('START_GAME', {
      story: selectedStory,
      difficulty,
      character: {
        name: finalCharName,
        sex: sexLabel,
        race: raceName,
        class: cls.name,
        background: background.name,
        description: desc,
        hp: 100 + hpBonus,
        maxHp: 100 + hpBonus,
        stats: { ...computedStats },
        status: [],
      },
      startingItems,
    });
  };

  const doRoll = () => {
    setRolledStats(rollAllStats());
    setStatMethod('rolled');
  };

  const useStandard = () => {
    setStatMethod('standard');
  };

  const assignStat = (statName, value) => {
    // Swap: the stat that currently has this value gets the old value
    const newAssign = { ...assignments };
    const oldVal = assignments[statName];
    const swappedStat = Object.entries(assignments).find(([, v]) => v === value);
    if (swappedStat) {
      newAssign[swappedStat[0]] = oldVal;
    }
    newAssign[statName] = value;
    setAssignments(newAssign);
  };

  const rerollOne = (statName) => {
    const newVal = rollStat();
    const newAssign = { ...assignments, [statName]: newVal };
    setAssignments(newAssign);
    // Also update rolledStats to include the new value
    const oldVal = assignments[statName];
    setRolledStats(prev => {
      const idx = prev.indexOf(oldVal);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = newVal;
        return copy;
      }
      return prev;
    });
  };

  const statNames = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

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
                    onClick={() => handleContinue(data)}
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

          <div className="privacy-badge">
            <span className="privacy-icon">🔒</span>
            Your adventure lives entirely in your browser. No accounts. No tracking. Just story.
          </div>

          <button className="btn-ghost editor-link" onClick={() => setShowEditor(true)}>
            ⚙ Customize content (races, classes, backgrounds, stories)
          </button>

          {showEditor && <ScenarioEditor onClose={() => setShowEditor(false)} />}
        </div>
      </div>
    );
  }

  // ========================
  // WIZARD STEPS
  // ========================
  const currentStep = STEPS[stepIdx];

  const goNext = () => {
    if (stepIdx < STEPS.length - 1) setStepIdx(stepIdx + 1);
  };
  const goBack = () => {
    if (stepIdx > 0) setStepIdx(stepIdx - 1);
  };

  const renderStatPreview = (compact) => (
    <div className={`stat-preview-bar ${compact ? 'stat-preview-compact' : ''}`}>
      {statNames.map(s => (
        <div key={s} className="stat-preview-item">
          <span className="stat-preview-name">{s.toUpperCase()}</span>
          <span className="stat-preview-val">{computedStats[s]}</span>
        </div>
      ))}
    </div>
  );

  const renderStepContent = () => {
    switch (currentStep.id) {
      // --- RACE ---
      case 'race':
        return (
          <div className="wizard-step-content">
            <h2 className="wizard-step-title">Choose Your Race</h2>
            <p className="wizard-step-desc">Your race determines your innate abilities and traits.</p>
            <div className="race-grid">
              {races.map(r => (
                <button
                  key={r.id}
                  className={`race-btn ${race === r.name && isPresetRace ? 'selected' : ''}`}
                  onClick={() => { setRace(r.name); setCustomRace(''); }}
                >
                  <strong>{r.name}</strong>
                  <span className="race-desc">{r.desc}</span>
                  <span className="race-bonus">{r.bonus}</span>
                  <span className="race-stat-detail">
                    {Object.entries(r.stats).filter(([,v]) => v !== 0).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k.toUpperCase()}`).join(' · ')}
                  </span>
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
        );

      // --- CLASS ---
      case 'class':
        return (
          <div className="wizard-step-content">
            <h2 className="wizard-step-title">Choose Your Class</h2>
            <p className="wizard-step-desc">Your class defines your combat style and skills.</p>
            <div className="class-grid">
              {classes.map(c => (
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
        );

      // --- BACKGROUND ---
      case 'background':
        return (
          <div className="wizard-step-content">
            <h2 className="wizard-step-title">Choose Your Background</h2>
            <p className="wizard-step-desc">Your life before the adventure began.</p>
            <div className="background-grid">
              {backgrounds.map(bg => (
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
                    <span className="bg-items">{bg.items.map(i => i.name).join(', ')}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        );

      // --- STATS ---
      case 'stats':
        return (
          <div className="wizard-step-content">
            <h2 className="wizard-step-title">Roll Your Stats</h2>
            <p className="wizard-step-desc">
              Assign ability scores. Bonuses from race, class, and background are already applied.
            </p>

            <div className="stat-method-row">
              <button
                className={`btn-ghost ${statMethod === 'rolled' ? 'active' : ''}`}
                onClick={doRoll}
              >
                🎲 Roll 4d6 Drop Lowest
              </button>
              <button
                className={`btn-ghost ${statMethod === 'standard' ? 'active' : ''}`}
                onClick={useStandard}
              >
                📋 Standard Array
              </button>
            </div>

            <div className="stat-assign-grid">
              {statNames.map(s => {
                const available = statMethod === 'standard' ? STANDARD_ARRAY : rolledStats;
                const currentVal = assignments[s];
                const bonusFromRace = racialStats[s] || 0;
                const bonusFromClass = cls.stats[s] || 0;
                const bonusFromBg = background.stats[s] || 0;
                const totalBonus = bonusFromRace + bonusFromClass + bonusFromBg;
                const finalVal = (currentVal || 0) + totalBonus;

                return (
                  <div key={s} className="stat-assign-row">
                    <div className="stat-assign-header">
                      <span className="stat-assign-name">{s.toUpperCase()}</span>
                      {totalBonus !== 0 && (
                        <span className="stat-assign-bonus">{totalBonus > 0 ? '+' : ''}{totalBonus}</span>
                      )}
                    </div>
                    <div className="stat-assign-controls">
                      <select
                        className="stat-assign-select"
                        value={currentVal || ''}
                        onChange={e => assignStat(s, parseInt(e.target.value, 10))}
                      >
                        {available.map(v => (
                          <option key={v} value={v}>{v}</option>
                        ))}
                      </select>
                      <span className="stat-assign-arrow">→</span>
                      <span className="stat-assign-final">{finalVal}</span>
                      {statMethod === 'rolled' && (
                        <button className="stat-reroll-btn" onClick={() => rerollOne(s)} title="Re-roll this stat">🎲</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      // --- IDENTITY ---
      case 'identity':
        return (
          <div className="wizard-step-content">
            <h2 className="wizard-step-title">Who Are You?</h2>

            <div className="setup-section">
              <label className="setup-label">Character Name</label>
              <input
                className="setup-input"
                type="text"
                value={charName}
                onChange={e => setCharName(e.target.value)}
                placeholder={playerName.trim() || 'Enter your character name'}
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

            <div className="prestory-box">
              <div className="prestory-title">Your Tale So Far</div>
              <p className="prestory-text">
                You are <strong>{charName.trim() || '...'}</strong>, a {sex === 'male' ? 'man' : sex === 'female' ? 'woman' : 'wanderer'} of {effectiveRace.toLowerCase()} blood.
                As a <strong>{cls.name.toLowerCase()}</strong> with a background as a <strong>{background.name.toLowerCase()}</strong>,
                {background.id === 'noble' && ' you carry the weight of an old name and older expectations. The family crest still opens doors — and draws daggers.'}
                {background.id === 'outlander' && ' the wilds raised you better than any city ever could. You know the tracks of beasts, the taste of stormwater, and the silence before a predator strikes.'}
                {background.id === 'scholar' && ' years among dusty tomes taught you that the most dangerous things in the world are not swords, but secrets. You carry a half-finished theory that could change everything.'}
                {background.id === 'urchin' && ' the streets taught you what no academy could: shadows are shelter, whispers are weapons, and trust is the most expensive currency of all.'}
                {background.id === 'soldier' && ' you left pieces of yourself on a dozen battlefields. The war is over now, but your hands still remember the weight of a blade and the cost of following orders.'}
                {background.id === 'acolyte' && ' the temple raised you in the old faith. You have seen what the divine can heal — and what it can destroy. Your prayers still carry the tremor of that second sight.'}
                {background.id === 'merchant' && ' trade routes taught you a hundred tongues and one truth: everything has a price. You know how to read a contract, a face, and a room about to turn hostile.'}
                {background.id === 'mysterious' && ' the past is a locked door. You carry a strange amulet and a torn letter in an unknown hand. The answers are out there — perhaps in {selectedStory.id === \'kiara\' ? \'Thornwall, where the Light of Auren once burned bright\' : \'the world that awaits\'}.'}
                {' '}Now, in {selectedStory.id === 'kiara' ? 'the fallen kingdom of Kiara' : 'a world of untold adventure'}, your next chapter begins.
              </p>
            </div>
          </div>
        );

      // --- STORY & CONFIRM ---
      case 'story':
        return (
          <div className="wizard-step-content">
            <h2 className="wizard-step-title">Choose Your Story</h2>
            <p className="wizard-step-desc">Select the adventure and difficulty.</p>

            <div className="setup-section">
              <label className="setup-label">Difficulty</label>
              <div className="difficulty-row">
                {['Easy', 'Medium', 'Hard'].map(d => (
                  <button
                    key={d}
                    className={`difficulty-btn ${difficulty === d ? 'active' : ''}`}
                    onClick={() => setDifficulty(d)}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="story-grid">
              {stories.map(s => (
                <StoryCard
                  key={s.id}
                  story={s}
                  selected={selectedStory.id === s.id}
                  onSelect={setSelectedStory}
                />
              ))}
            </div>

            <div className="confirm-section">
              <h3 className="confirm-title">Review Your Character</h3>
              <div className="confirm-grid">
                <div className="confirm-row"><span className="confirm-label">Name</span><span>{charName.trim() || playerName.trim()}</span></div>
                <div className="confirm-row"><span className="confirm-label">Sex</span><span>{SEXES.find(s => s.id === sex)?.label}</span></div>
                <div className="confirm-row"><span className="confirm-label">Race</span><span>{effectiveRace}</span></div>
                <div className="confirm-row"><span className="confirm-label">Class</span><span>{cls.name} {cls.icon}</span></div>
                <div className="confirm-row"><span className="confirm-label">Background</span><span>{background.name}</span></div>
                <div className="confirm-row">
                  <span className="confirm-label">Stats</span>
                  <span className="confirm-stats">
                    {statNames.map(s => `${s.toUpperCase()} ${computedStats[s]}`).join(' · ')}
                  </span>
                </div>
                <div className="confirm-row"><span className="confirm-label">HP</span><span>{100 + hpBonus}</span></div>
                <div className="confirm-row"><span className="confirm-label">Story</span><span>{selectedStory.title}</span></div>
              </div>
              <div className="confirm-items">
                <span className="confirm-label">Starting Items</span>
                <span className="confirm-item-list">
                  {[...cls.items, ...background.items].map(i => i.name).join(', ')}
                </span>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="setup-screen create-screen">
      <div className="setup-header">
        <h1 className="setup-title">Arcane Text</h1>
        <p className="setup-subtitle">
          Forging <strong>{playerName.trim()}'s</strong> legend
        </p>
      </div>

      {/* Progress Stepper */}
      <div className="wizard-stepper">
        {STEPS.map((s, i) => (
          <div key={s.id} className={`stepper-item ${i === stepIdx ? 'active' : ''} ${i < stepIdx ? 'done' : ''}`}>
            <div className="stepper-dot" />
            <span className="stepper-label">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Live stat bar */}
      {renderStatPreview(true)}

      <div className="setup-panel create-panel">
        {renderStepContent()}

        <div className="wizard-nav">
          <button className="btn-ghost" onClick={stepIdx === 0 ? () => setStep('login') : goBack}>
            &larr; {stepIdx === 0 ? 'Login' : 'Back'}
          </button>
          <span className="wizard-step-indicator">{stepIdx + 1} / {STEPS.length}</span>
          {stepIdx < STEPS.length - 1 ? (
            <button className="btn-primary" onClick={goNext}>Next</button>
          ) : (
            <button className="btn-primary start-btn" onClick={startGame}>Begin Adventure</button>
          )}
        </div>
      </div>
    </div>
  );
}
