import { useState, useMemo } from 'react';
import ScenarioEditor from './ScenarioEditor';
import { useGame } from '../context/GameContext';
import { Store } from '../services/storage';
import { getStories, getRaces, getClasses, getBackgrounds, SEXES } from '../data/gameData';
import { getStartingHP } from '../services/character-systems';

function StoryCard({ story, selected, onSelect }) {
  return (
    <button
      className={`story-card ${selected ? 'selected' : ''}`}
      onClick={() => onSelect(story)}
    >
      <h3>{selected ? '✦ ' : ''}{story.title}</h3>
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

const STAT_NAMES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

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
  const [showEditor, setShowEditor] = useState(false);
  const [customTale, setCustomTale] = useState('');
  const [storyQuery, setStoryQuery] = useState('');
  const [storyPage, setStoryPage] = useState(0);
  const [baseAlloc, setBaseAlloc] = useState({ str: 6, dex: 6, con: 6, int: 7, wis: 7, cha: 8 });
  const POINT_POOL = 40;
  const STAT_MIN = 5;
  const STAT_MAX = 18;

  // Merge base + custom data
  const stories = useMemo(() => getStories(), []);
  const filteredStories = useMemo(() => {
    const q = storyQuery.trim().toLowerCase();
    if (!q) return stories;
    return stories.filter(story =>
      `${story.title} ${story.genre || ''} ${story.description || ''} ${(story.tags || []).join(' ')}`.toLowerCase().includes(q)
    );
  }, [stories, storyQuery]);
  const storyPageSize = 12;
  const storyPageCount = Math.max(1, Math.ceil(filteredStories.length / storyPageSize));
  const visibleStories = filteredStories.slice(storyPage * storyPageSize, (storyPage + 1) * storyPageSize);
  const races = useMemo(() => getRaces(), []);
  const classes = useMemo(() => getClasses(), []);
  const backgrounds = useMemo(() => getBackgrounds(), []);

  const existingSaves = useMemo(() => {
    const key = `at_saves_${playerName.trim() || state.username || 'default'}`;
    try {
      const saves = JSON.parse(localStorage.getItem(key) || '{}');
      return Object.entries(saves)
        .filter(([k]) => k.startsWith('slot_'))
        .map(([k, v]) => ({ slot: k.replace('slot_', ''), ...v }));
    } catch {
      return [];
    }
  }, [playerName, state.username]);

  const isPresetRace = !customRace.trim();
  const effectiveRace = customRace.trim() || race;

  const racialStats = useMemo(() => {
    if (!isPresetRace) return {};
    const r = races.find(r => r.name === race);
    return r?.stats || {};
  }, [race, isPresetRace, races]);

  const computedStats = useMemo(() => {
    const result = {};
    for (const k of STAT_NAMES) {
      result[k] = (baseAlloc[k] || STAT_MIN) + (racialStats[k] || 0) + (cls.stats[k] || 0) + (background.stats[k] || 0);
    }
    return result;
  }, [baseAlloc, racialStats, cls, background]);

  const hpBonus = (isPresetRace && race === 'Dwarf') ? 15 : 0;
  const startingHp = useMemo(() => {
    const conMod = Math.floor(((computedStats.con ?? 10) - 10) / 2);
    return Math.max(10, getStartingHP(cls.name, conMod) + hpBonus);
  }, [computedStats.con, cls.name, hpBonus]);

  const autoTale = useMemo(() => {
    const name = charName.trim() || playerName.trim() || '...';
    const pronoun = sex === 'male' ? 'man' : sex === 'female' ? 'woman' : 'wanderer';
    const labels = { str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' };
    const raceName = effectiveRace.toLowerCase();
    const className = cls.name.toLowerCase();
    const bgName = background.name.toLowerCase();

    // Stat analysis
    const classStats = Object.entries(cls.stats).filter(([, v]) => v > 0).map(([k]) => k);
    const sorted = STAT_NAMES.map(k => ({ stat: k, base: baseAlloc[k] || STAT_MIN, final: computedStats[k] })).sort((a, b) => b.base - a.base);
    const highest = sorted[0];
    const dumpedClass = classStats.find(k => (baseAlloc[k] || STAT_MIN) <= 6);
    const strongNonClass = sorted.find(s => !classStats.includes(s.stat) && s.base >= 14);
    const maxed = sorted.filter(s => s.final >= 18);
    const weak = sorted.filter(s => s.base <= 5);

    // Background flavor
    const bgFlavors = {
      noble: 'The weight of an old name and older expectations still rests on your shoulders. The family crest opens doors — and draws daggers.',
      outlander: 'The wilds taught you more than any master ever could: the tracks of beasts, the taste of stormwater, the silence before a predator strikes.',
      scholar: 'Years among dusty tomes taught you that the most dangerous things in the world are not swords, but secrets. You carry a half-finished theory that could change everything.',
      urchin: 'The streets taught you what no academy could: shadows are shelter, whispers are weapons, and trust is the most expensive currency.',
      soldier: 'You left pieces of yourself on a dozen battlefields. The war is over now, but your hands still remember the weight of a blade and the cost of following orders.',
      acolyte: 'The temple raised you in the old faith. You have seen what the divine can heal — and what it can destroy.',
      merchant: 'Trade routes taught you a hundred tongues and one truth: everything has a price. You know how to read a contract, a face, and a room about to turn hostile.',
      mysterious: `The past is a locked door. You carry a strange amulet and a torn letter in an unknown hand. The answers are out there — perhaps in ${selectedStory.id === 'kiara' ? 'Thornwall, where the old names are still whispered' : 'the world that awaits'}.`,
    };
    const bgFlavor = bgFlavors[background.id] || '';

    // Build tale
    let tale = `You are ${name}, a ${pronoun} of ${raceName} blood. `;

    // Natural gifts & flaws
    if (maxed.length >= 2) {
      tale += `Gifted beyond measure in ${labels[maxed[0].stat]} and ${labels[maxed[1].stat]}, you seemed destined for greatness. `;
    } else if (maxed.length === 1) {
      tale += `Your ${labels[maxed[0].stat]} was the talk of your village — a prodigy's gift that set you apart from the day you could walk. `;
    } else if (highest.base >= 15) {
      tale += `From an early age your ${labels[highest.stat]} set you apart from your peers. `;
    } else if (highest.base >= 13) {
      tale += `Capable and steady, you showed early promise in ${labels[highest.stat]}. `;
    }

    if (weak.length >= 2) {
      tale += `But your ${labels[weak[0].stat]} and ${labels[weak[1].stat]} were always your undoing — gaps no amount of effort could close. `;
    } else if (weak.length === 1 && weak[0].base <= 5) {
      tale += `Yet your ${labels[weak[0].stat]} lagged far behind, a flaw you learned to hide but never to fix. `;
    }

    // Class struggle
    if (dumpedClass && strongNonClass && strongNonClass.stat !== dumpedClass) {
      tale += `Drawn to the ${className}'s calling, you threw yourself into its teachings — but the path demanded ${labels[dumpedClass]}, the one virtue you could never summon. Your natural ${labels[strongNonClass.stat]} carried you far, but not far enough. The order turned you away, or you turned from it; either way, the door closed. `;
    } else if (dumpedClass) {
      tale += `The ${className}'s path called to you, but the demands of ${labels[dumpedClass]} proved too great. You struggled where others flowed, and eventually the calling became a wound. `;
    } else if (classStats.length >= 2 && sorted.filter(s => classStats.includes(s.stat) && s.base >= 14).length === classStats.length) {
      tale += `The ${className}'s life was not a choice so much as an inevitability — your gifts aligned too perfectly with its demands to consider any other road. `;
    }

    // Background turn
    if (dumpedClass || (weak.length > 0 && background.id !== 'mysterious')) {
      tale += `So you turned instead to the life of a ${bgName}. `;
    } else {
      tale += `Shaped by your years as a ${bgName}, `;
    }

    tale += bgFlavor + ' ';

    // Closing
    const world = selectedStory.id === 'kiara' ? 'the fallen kingdom of Tenma' : 'a world of untold adventure';
    tale += `Now, in ${world}, your next chapter begins.`;

    return tale;
  }, [charName, playerName, sex, effectiveRace, cls.name, cls.stats, background.id, background.name, selectedStory.id, baseAlloc, computedStats, STAT_MIN]);

  const handleLogin = () => {
    if (!playerName.trim()) return;
    dispatch('SET_USERNAME', playerName.trim());
  };

  const handleContinue = (data) => {
    if (!data) return;
    dispatch('SET_USERNAME', playerName.trim());
    const restored = Store.restore(data, getStories());
    restored.gameStarted = true;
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
    const desc = customTale.trim() || autoTale;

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
        hp: startingHp,
        maxHp: startingHp,
        stats: { ...computedStats },
        status: [],
      },
      startingItems,
    });
  };

  const pointsSpent = useMemo(() => {
    let sum = 0;
    for (const k of STAT_NAMES) sum += baseAlloc[k] || STAT_MIN;
    return sum;
  }, [baseAlloc]);

  const pointsRemaining = POINT_POOL - pointsSpent;

  const adjustStat = (stat, delta) => {
    const cur = baseAlloc[stat];
    const next = cur + delta;
    if (next < STAT_MIN || next > STAT_MAX) return;
    if (delta > 0 && pointsRemaining < delta) return;
    setBaseAlloc(prev => ({ ...prev, [stat]: next }));
  };

  const statModifier = (val) => {
    const mod = Math.floor((val - 10) / 2);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  };

  const recommendStats = () => {
    const primary = Object.entries(cls.stats).filter(([, v]) => v > 0).map(([k]) => k);
    const alloc = { str: 5, dex: 5, con: 5, int: 5, wis: 5, cha: 5 };
    if (primary.length === 1) {
      alloc[primary[0]] = 15;
    } else if (primary.length === 2) {
      alloc[primary[0]] = 10;
      alloc[primary[1]] = 10;
    } else if (primary.length >= 3) {
      const sorted = [...primary].sort((a, b) => (cls.stats[b] || 0) - (cls.stats[a] || 0));
      alloc[sorted[0]] = 9;
      alloc[sorted[1]] = 8;
      alloc[sorted[2]] = 8;
    }
    setBaseAlloc(alloc);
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

          <button className="btn-ghost editor-link" onClick={() => setShowEditor(true)}>
            ⚙ Customize content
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
      {STAT_NAMES.map(s => (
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
            <h2 className="wizard-step-title">Assign Ability Scores</h2>
            <p className="wizard-step-desc">
              Distribute <strong>{POINT_POOL}</strong> points across your six abilities. Bonuses from race, class, and background are added on top.
            </p>

            <div className="point-pool">
              <span className="point-pool-label">Points Remaining</span>
              <div className="point-pool-right">
                <button className="btn-tiny" onClick={recommendStats} title={`Auto-allocate for ${cls.name}`}>Recommend</button>
                <span className={`point-pool-value ${pointsRemaining < 0 ? 'over' : pointsRemaining > 0 ? 'has-points' : ''}`}>
                  {pointsRemaining}
                </span>
              </div>
            </div>

            <div className="stat-grid">
              {STAT_NAMES.map(s => {
                const base = baseAlloc[s] || STAT_MIN;
                const bonusRace = racialStats[s] || 0;
                const bonusClass = cls.stats[s] || 0;
                const bonusBg = background.stats[s] || 0;
                const totalBonus = bonusRace + bonusClass + bonusBg;
                const finalVal = base + totalBonus;

                const canDec = base > STAT_MIN;
                const canInc = base < STAT_MAX && pointsRemaining > 0;

                return (
                  <div key={s} className="stat-row">
                    <div className="stat-row-left">
                      <span className="stat-row-name">{s.toUpperCase()}</span>
                      <span className="stat-row-label">
                        {s === 'str' ? 'Strength' : s === 'dex' ? 'Dexterity' : s === 'con' ? 'Constitution' : s === 'int' ? 'Intelligence' : s === 'wis' ? 'Wisdom' : 'Charisma'}
                      </span>
                    </div>

                    <div className="stat-row-center">
                      <div className="stat-base-group">
                        <button className="stat-btn stat-dec" onClick={() => adjustStat(s, -1)} disabled={!canDec}>−</button>
                        <span className="stat-base-val">{base}</span>
                        <button className="stat-btn stat-inc" onClick={() => adjustStat(s, 1)} disabled={!canInc}>+</button>
                      </div>
                    </div>

                    <div className="stat-row-bonuses">
                      {bonusRace !== 0 && <span className="stat-chip chip-race" title="Race bonus">Race {bonusRace > 0 ? '+' : ''}{bonusRace}</span>}
                      {bonusClass !== 0 && <span className="stat-chip chip-class" title="Class bonus">{cls.name.slice(0, 4)} {bonusClass > 0 ? '+' : ''}{bonusClass}</span>}
                      {bonusBg !== 0 && <span className="stat-chip chip-bg" title="Background bonus">BG {bonusBg > 0 ? '+' : ''}{bonusBg}</span>}
                    </div>

                    <span className="stat-row-arrow">=</span>

                    <span className={`stat-row-total ${finalVal >= 16 ? 'high' : finalVal >= 12 ? 'good' : finalVal <= 8 ? 'low' : ''}`}>{finalVal}</span>
                    <span className="stat-row-mod">({statModifier(finalVal)})</span>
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
              <textarea
                className="setup-input tale-textarea"
                rows="6"
                value={customTale || autoTale}
                onChange={e => setCustomTale(e.target.value)}
                placeholder={autoTale}
              />
              {customTale && (
                <button className="btn-tiny tale-reset" onClick={() => setCustomTale('')}>
                  Reset to default
                </button>
              )}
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

            <div className="story-controls">
              <input
                className="setup-input story-search"
                type="text"
                value={storyQuery}
                onChange={e => { setStoryQuery(e.target.value); setStoryPage(0); }}
                placeholder={`Search ${stories.length} stories by title, genre or tag...`}
                aria-label="Search stories"
              />
              <button
                className="btn-ghost"
                onClick={() => {
                  const pool = filteredStories.length > 0 ? filteredStories : stories;
                  setSelectedStory(pool[Math.floor(Math.random() * pool.length)]);
                }}
              >
                Surprise Me
              </button>
            </div>
            <div className="story-page-meta">
              <span>{filteredStories.length} of {stories.length} stories</span>
              <span>Page {storyPage + 1}/{storyPageCount}</span>
            </div>
            <div className="story-grid">
              {visibleStories.map(s => (
                <StoryCard
                  key={s.id}
                  story={s}
                  selected={selectedStory.id === s.id}
                  onSelect={setSelectedStory}
                />
              ))}
            </div>
            <div className="story-pager">
              <button className="btn-tiny" disabled={storyPage === 0} onClick={() => setStoryPage(p => Math.max(0, p - 1))}>Previous</button>
              <span>{selectedStory.title}</span>
              <button className="btn-tiny" disabled={storyPage >= storyPageCount - 1} onClick={() => setStoryPage(p => Math.min(storyPageCount - 1, p + 1))}>Next</button>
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
                    {STAT_NAMES.map(s => `${s.toUpperCase()} ${computedStats[s]}`).join(' · ')}
                  </span>
                </div>
                <div className="confirm-row"><span className="confirm-label">HP</span><span>{startingHp}</span></div>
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
