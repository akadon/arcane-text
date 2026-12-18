import { getConfig } from '../services/ai-config';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useGame } from '../context/GameContext';
import { Store } from '../services/storage';
import AdventureHome from './AdventureHome';
import { getRaces, getClasses, getBackgrounds, SEXES } from '../data/gameData';
import { getStartingHP } from '../services/character-systems';
import { generateName } from '../services/names';
import { randomSpeciesCoat } from '../services/media';

const ScenarioEditor = lazy(() => import('./ScenarioEditor'));

const STAT_NAMES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const STAT_LABELS = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};
const POINT_POOL = 62;
const STAT_MIN = 8;
const STAT_MAX = 16;

function recommendedAllocFor(cls) {
  const primary = Object.entries(cls?.stats || {}).filter(([, v]) => v > 0).map(([k]) => k);
  const alloc = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }; // sum = 48 (+14 -> 62)
  if (primary.length === 1) {
    const p = primary[0];
    alloc[p] += 8;
    alloc[p === 'dex' ? 'con' : 'dex'] += 4;
    alloc[p === 'con' ? 'wis' : 'con'] += 2;
  } else if (primary.length === 2) {
    alloc[primary[0]] += 6;
    alloc[primary[1]] += 2;
    if (!primary.includes('dex')) alloc.dex += 4;
    else alloc.wis += 2;
    if (!primary.includes('con')) alloc.con += 2;
    else alloc.dex += 2;
  } else if (primary.length >= 3) {
    const sorted = [...primary].sort((a, b) => (cls.stats[b] || 0) - (cls.stats[a] || 0));
    alloc[sorted[0]] += 6;
    alloc[sorted[1]] += 4;
    alloc[sorted[2]] += 2;
    if (!primary.includes('dex')) alloc.dex += 2;
    else alloc.con += 2;
  } else {
    return { str: 10, dex: 12, con: 11, int: 10, wis: 10, cha: 9 };
  }
  return alloc;
}

export default function SetupScreen() {
  const { dispatch } = useGame();
  const [step, setStep] = useState('login');
  const [playerName, setPlayerName] = useState('');
  const [customDataRev, setCustomDataRev] = useState(0);

  const races = useMemo(() => { void customDataRev; return getRaces(); }, [customDataRev]);
  const classes = useMemo(() => { void customDataRev; return getClasses(); }, [customDataRev]);
  const backgrounds = useMemo(() => { void customDataRev; return getBackgrounds(); }, [customDataRev]);

  const [charName, setCharName] = useState('');
  const [sex, setSex] = useState('female');
  const [race, setRace] = useState(() => races[0]?.name || 'Human');
  const [customRace, setCustomRace] = useState('');
  const [cls, setCls] = useState(() => classes[0]);
  const [background, setBackground] = useState(() => backgrounds[0]);
  const [appearance, setAppearance] = useState('');
  const [difficulty, setDifficulty] = useState('Medium');
  const [showEditor, setShowEditor] = useState(false);
  const [customTale, setCustomTale] = useState('');
  const [statsTouched, setStatsTouched] = useState(false);
  const [baseAlloc, setBaseAlloc] = useState(() => recommendedAllocFor(classes[0]));

  const [saves, setSaves] = useState(null);
  useEffect(() => {
    let current = true;
    Store.adventures().then(records => { if (current) setSaves(records); });
    return () => { current = false; };
  }, []);

  function newOwner(name) {
    // Each run has its own autosave, manual slots and journal, even for repeat heroes.
    let owner = name;
    let suffix = 2;
    while (saves.some(save => save.owner === owner) || localStorage.getItem(Store.key(owner))) {
      owner = `${name} (${suffix++})`;
    }
    return owner;
  }

  const isPresetRace = !customRace.trim();
  const effectiveRace = customRace.trim() || race;

  const racialStats = useMemo(() => {
    if (!isPresetRace) return {};
    const r = races.find(item => item.name === race);
    return r?.stats || {};
  }, [race, isPresetRace, races]);

  const computedStats = useMemo(() => {
    const result = {};
    for (const k of STAT_NAMES) {
      result[k] = (baseAlloc[k] || STAT_MIN) + (racialStats[k] || 0) + (cls?.stats?.[k] || 0) + (background?.stats?.[k] || 0);
    }
    return result;
  }, [baseAlloc, racialStats, cls, background]);

  const hpBonus = (isPresetRace && race === 'Dwarf') ? 15 : 0;
  const startingHp = useMemo(() => {
    const conMod = Math.floor(((computedStats.con ?? 10) - 10) / 2);
    return Math.max(10, getStartingHP(cls?.name || 'Warrior', conMod) + hpBonus);
  }, [computedStats.con, cls?.name, hpBonus]);

  const pointsSpent = useMemo(() => STAT_NAMES.reduce((sum, k) => sum + (baseAlloc[k] || STAT_MIN), 0), [baseAlloc]);
  const pointsRemaining = POINT_POOL - pointsSpent;

  const autoTale = useMemo(() => {
    const name = charName.trim() || playerName.trim() || 'A wanderer';
    const pronoun = sex === 'male' ? 'man' : sex === 'female' ? 'woman' : 'traveler';
    return `${name} is a ${effectiveRace.toLowerCase()} ${cls?.name?.toLowerCase() || 'adventurer'} (${pronoun}) with a ${background?.name?.toLowerCase() || 'mysterious'} past, arriving at the bustling adventurer hub of Aurelia Crossing with no fixed destiny—ready for whatever contracts, rumors, curses, or distant frontiers fate throws ahead.`;
  }, [charName, playerName, sex, effectiveRace, cls?.name, background?.name]);

  const selectClass = (nextCls) => {
    setCls(nextCls);
    if (!statsTouched) {
      setBaseAlloc(recommendedAllocFor(nextCls));
    }
  };

  const adjustStat = (stat, delta) => {
    const cur = baseAlloc[stat];
    const next = cur + delta;
    if (next < STAT_MIN || next > STAT_MAX) return;
    if (delta > 0 && pointsRemaining < delta) return;
    setStatsTouched(true);
    setBaseAlloc(prev => ({ ...prev, [stat]: next }));
  };

  const recommendStats = () => {
    setStatsTouched(false);
    setBaseAlloc(recommendedAllocFor(cls));
  };

  const randomizeWanderer = () => {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const nextRace = pick(races);
    const nextClass = pick(classes);
    const nextBg = pick(backgrounds);
    const nextSex = pick(SEXES);
    setRace(nextRace.name);
    setCustomRace('');
    setCls(nextClass);
    setBackground(nextBg);
    setSex(nextSex.id);
    setCharName(generateName(nextRace.id || 'human'));
    setAppearance(randomSpeciesCoat(nextRace.name));
    setBaseAlloc(recommendedAllocFor(nextClass));
    setStatsTouched(false);
    setCustomTale('');
  };

  const handlePlayNow = (guided = false) => {
    const clean = playerName.trim() || 'Wanderer';
    dispatch('SET_USERNAME', newOwner(clean));
    const readyRace = races.find(r => /kitsune/i.test(r.name)) || races[0];
    const readyCls = classes.find(c => /mage|rogue/i.test(c.name)) || classes[0];
    const readyBg = backgrounds[0];
    const readyAlloc = recommendedAllocFor(readyCls);
    const readyStats = {};
    for (const k of STAT_NAMES) {
      readyStats[k] = (readyAlloc[k] || STAT_MIN) + (readyRace?.stats?.[k] || 0) + (readyCls?.stats?.[k] || 0) + (readyBg?.stats?.[k] || 0);
    }
    const conMod = Math.floor(((readyStats.con ?? 10) - 10) / 2);
    const hp = Math.max(10, getStartingHP(readyCls?.name || 'Mage', conMod));
    const readyItems = [
      ...(readyCls?.items || []),
      ...(readyBg?.items || []),
      {
        name: 'Healing Draught',
        type: 'consumable',
        slot: 'none',
        stats: { healing: 12 },
        identified: true,
        rarity: 'common',
        description: 'A guild-issue crimson tonic that heals wounds quickly in combat or exploration.',
      },
    ];
    dispatch('START_GAME', {
      story: null,
      openWorldSeed: Date.now(),
      difficulty: 'Medium',
      character: {
        name: clean === 'Wanderer' ? 'Mira' : clean,
        sex: 'Female',
        race: readyRace?.name || 'Kitsune',
        class: readyCls?.name || 'Mage',
        background: readyBg?.name || 'Guild Initiate',
        description: `A sharp-eyed ${readyRace?.name || 'Kitsune'} ${readyCls?.name || 'Mage'} arriving in Aurelia Crossing ready for adventure.`,
        portraitIdentity: randomSpeciesCoat(readyRace?.name || 'Kitsune'),
        hp,
        maxHp: hp,
        stats: readyStats,
        status: [],
      },
      startingItems: readyItems,
    });
    if (guided) dispatch('SET_GUIDED_MODE', true);
  };

  const handleCreateNew = () => {
    const clean = playerName.trim() || 'Wanderer';
    if (!charName.trim()) setCharName(clean);
    setStep('create');
  };

  const startGame = (guided = false) => {
    const finalCharName = charName.trim() || playerName.trim() || 'Wanderer';
    dispatch('SET_USERNAME', newOwner(playerName.trim() || finalCharName));
    const sexLabel = SEXES.find(s => s.id === sex)?.label || sex;
    const desc = customTale.trim() || autoTale;
    const startingItems = [
      ...(cls?.items || []),
      ...(background?.items || []),
      {
        name: 'Healing Draught',
        type: 'consumable',
        slot: 'none',
        stats: { healing: 12 },
        identified: true,
        rarity: 'common',
        description: 'A guild-issue crimson tonic that heals wounds quickly in combat or exploration.',
      },
    ];

    dispatch('START_GAME', {
      story: null, // Always launches a fresh living Open World centered on Aurelia Crossing
      openWorldSeed: Date.now(),
      difficulty,
      character: {
        name: finalCharName,
        sex: sexLabel,
        race: effectiveRace,
        class: cls?.name || 'Warrior',
        background: background?.name || 'Mysterious Past',
        description: desc,
        portraitIdentity: appearance.trim() || randomSpeciesCoat(effectiveRace),
        hp: startingHp,
        maxHp: startingHp,
        stats: { ...computedStats },
        status: [],
      },
      startingItems,
    });
    if (guided) dispatch('SET_GUIDED_MODE', true);
  };

  const statModifier = (val) => {
    const mod = Math.floor((val - 10) / 2);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  };

  if (step === 'login') {
    return (
      <>
        <AdventureHome saves={saves} name={playerName} onName={setPlayerName}
          onPlay={handlePlayNow} onCreate={handleCreateNew} onEditor={() => setShowEditor(true)} />
        {showEditor && (
          <Suspense fallback={null}>
            <ScenarioEditor onClose={() => { setShowEditor(false); setCustomDataRev(r => r + 1); }} />
          </Suspense>
        )}
      </>
    );
  }

  return (
    <div className="setup-screen create-screen forge-screen">
      <div className="setup-header">
        <h1 className="setup-title">Character Forge</h1>
        <p className="setup-subtitle">
          Begin at <strong>Aurelia Crossing</strong> · Stats and gear are ready to use
        </p>
      </div>

      <div className="setup-panel forge-panel">
        <div className="forge-top-bar">
          <button type="button" className="btn-ghost" onClick={() => setStep('login')}>&larr; Back</button>
          <button type="button" className="btn-ghost forge-rand-btn" onClick={randomizeWanderer}>
            🎲 Randomize Wanderer
          </button>
        </div>

        <div className="forge-identity-row">
          <div className="forge-field">
            <label className="setup-label" htmlFor="hero-name">Character name</label>
            <input
              className="setup-input"
              type="text"
              id="hero-name"
              maxLength={50}
              value={charName}
              onChange={e => setCharName(e.target.value)}
              placeholder={playerName.trim() || 'Adventurer name'}
            />
          </div>
          <div className="forge-field">
            <label className="setup-label">Sex</label>
            <div className="sex-row forge-sex-row">
              {SEXES.map(s => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={sex === s.id}
                  className={`sex-btn ${sex === s.id ? 'selected' : ''}`}
                  onClick={() => setSex(s.id)}
                >
                  <span className="sex-icon">{s.icon}</span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="forge-field">
            <label className="setup-label">Difficulty</label>
            <div className="difficulty-row">
              {['Easy', 'Medium', 'Hard'].map(d => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={difficulty === d}
                  className={`difficulty-btn ${difficulty === d ? 'active' : ''}`}
                  onClick={() => setDifficulty(d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="forge-section">
          <label className="setup-label">Race</label>
          <div className="forge-pill-grid">
            {races.map(r => (
              <button
                key={r.id}
                type="button"
                aria-pressed={race === r.name && isPresetRace}
                className={`race-btn forge-race-pill ${race === r.name && isPresetRace ? 'selected' : ''}`}
                onClick={() => { setRace(r.name); setCustomRace(''); }}
                title={r.desc}
              >
                <strong>{r.name}</strong>
                <span>{r.bonus}</span>
              </button>
            ))}
          </div>
          <input
            className="setup-input custom-race-input"
            type="text"
            aria-label="Custom race"
            value={customRace}
            onChange={e => setCustomRace(e.target.value)}
            placeholder="Custom race (optional)"
          />
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <input
              className="setup-input"
              style={{ flex: 1 }}
              type="text"
              aria-label="Appearance"
              value={appearance}
              onChange={e => setAppearance(e.target.value)}
              placeholder="Appearance (optional)"
            />
            <button
              type="button"
              className="btn-tiny"
              onClick={() => setAppearance(randomSpeciesCoat(effectiveRace))}
              title="Generate matching species coat, eyes & physique for Nova Furry XL consistency"
            >
              🎲 Look
            </button>
          </div>
        </div>

        <div className="forge-section">
          <label className="setup-label">Class</label>
          <div className="forge-class-grid">
            {classes.map(c => (
              <button
                key={c.id}
                type="button"
                aria-pressed={cls?.id === c.id}
                className={`class-card forge-class-card ${cls?.id === c.id ? 'selected' : ''}`}
                onClick={() => selectClass(c)}
              >
                <span className="class-icon">{c.icon}</span>
                <div className="class-info">
                  <strong>{c.name}</strong>
                  <span className="class-desc">{c.desc}</span>
                  <span className="class-items">{c.items.map(i => i.name).join(', ')}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="forge-section">
          <label className="setup-label">Background</label>
          <div className="forge-bg-grid">
            {backgrounds.map(bg => (
              <button
                key={bg.id}
                type="button"
                aria-pressed={background?.id === bg.id}
                className={`bg-card forge-bg-pill ${background?.id === bg.id ? 'selected' : ''}`}
                onClick={() => setBackground(bg)}
                title={bg.desc}
              >
                <strong>{bg.name}</strong>
                <span className="bg-items">{bg.items.map(i => i.name).join(', ')}</span>
              </button>
            ))}
          </div>
        </div>

        <details className="forge-details">
          <summary className="forge-details-summary">
            <span>Customize Ability Scores &amp; Backstory</span>
            <span className="forge-summary-stats">
              HP {startingHp} · {STAT_NAMES.map(s => `${s.toUpperCase()} ${computedStats[s]}`).join(' · ')}
            </span>
          </summary>

          <div className="forge-details-body">
            <div className="point-pool">
              <span className="point-pool-label">Ability Points Remaining</span>
              <div className="point-pool-right">
                <button type="button" className="btn-tiny" onClick={recommendStats}>Recommend</button>
                <span className={`point-pool-value ${pointsRemaining > 0 ? 'has-points' : ''}`}>{pointsRemaining}</span>
              </div>
            </div>

            <div className="stat-grid">
              {STAT_NAMES.map(s => {
                const base = baseAlloc[s] || STAT_MIN;
                const finalVal = computedStats[s];
                return (
                  <div key={s} className="stat-row">
                    <div className="stat-row-left">
                      <span className="stat-row-name">{s.toUpperCase()}</span>
                      <span className="stat-row-label">{STAT_LABELS[s]}</span>
                    </div>
                    <div className="stat-row-center">
                      <div className="stat-base-group">
                        <button type="button" className="stat-btn stat-dec" onClick={() => adjustStat(s, -1)} disabled={base <= STAT_MIN}>−</button>
                        <span className="stat-base-val">{base}</span>
                        <button type="button" className="stat-btn stat-inc" onClick={() => adjustStat(s, 1)} disabled={base >= STAT_MAX || pointsRemaining <= 0}>+</button>
                      </div>
                    </div>
                    <span className="stat-row-arrow">=</span>
                    <span className={`stat-row-total ${finalVal >= 16 ? 'high' : finalVal >= 12 ? 'good' : finalVal <= 8 ? 'low' : ''}`}>{finalVal}</span>
                    <span className="stat-row-mod">({statModifier(finalVal)})</span>
                  </div>
                );
              })}
            </div>

            <div className="prestory-box">
              <div className="prestory-title">Opening Backstory</div>
              <textarea
                className="setup-input tale-textarea"
                rows="3"
                value={customTale || autoTale}
                onChange={e => setCustomTale(e.target.value)}
                placeholder={autoTale}
              />
              {customTale && (
                <button type="button" className="btn-tiny tale-reset" onClick={() => setCustomTale('')}>Reset</button>
              )}
            </div>
          </div>
        </details>

        <div className="forge-footer">
          <div className="hero-summary"><strong>{charName.trim() || 'Wanderer'}</strong> · {effectiveRace} {cls?.name} · {startingHp} HP</div>
          <button type="button" className="btn-ghost" onClick={() => startGame(true)}>Guided story · Offline</button>
          <button type="button" className="btn-primary start-btn" onClick={() => startGame(false)}>
            Begin Adventure · {getConfig().label}
          </button>
        </div>
      </div>
    </div>
  );
}
