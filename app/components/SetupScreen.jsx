import { useEffect, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { Store } from '../../media/saves/storage';
import AdventureHome from './AdventureHome.jsx';
import { getRaces, getClasses, getBackgrounds, SEXES } from '../../engine/catalog/gameData';
import { STAT_NAMES, rollHeroProfile, buildAdventure } from '../../engine/world/character/creation';
import { runCharacterArchitectAgent } from '../../ai/agents/index';

export default function SetupScreen() {
  const { dispatch } = useGame();
  const [step, setStep] = useState('home');
  const [choices, setChoices] = useState({});
  const [hero, setHero] = useState(null);
  const [craftingHero, setCraftingHero] = useState(false);
  const [saves, setSaves] = useState(null);

  useEffect(() => {
    let current = true;
    Store.adventures().then(records => { if (current) setSaves(records); });
    return () => { current = false; };
  }, []);

  function newOwner(name) {
    let owner = name;
    let suffix = 2;
    while ((saves || []).some(save => save.owner === owner) || localStorage.getItem(Store.key(owner))) {
      owner = `${name} (${suffix++})`;
    }
    return owner;
  }

  const races = getRaces();
  const classes = getClasses();
  const backgrounds = getBackgrounds();

  const catalog = { races, classes, backgrounds };
  function rollHero() {
    setHero(rollHeroProfile(choices, catalog));
    setStep('review');
  }

  function handleStartAdventure(mode, custom, seed) {
    const adventure = buildAdventure(mode, custom, seed, catalog);
    const owner = mode === 'gm' ? `GM ${adventure.character.name}` : custom?.name || 'Wanderer';
    dispatch('SET_USERNAME', newOwner(owner));
    dispatch('START_GAME', adventure);
  }

  if (step === 'roll' || step === 'review') {
    const field = key => ({
      value: choices[key] || '',
      onChange: event => setChoices({ ...choices, [key]: event.target.value }),
    });
    const menus = [['race', 'Race', races], ['role', 'Class', classes], ['past', 'Background', backgrounds], ['sex', 'Sex', SEXES]];
    return (
      <main className="setup-screen create-screen">
        <section className="setup-panel hero-roll">
          {step === 'roll' ? <>
            <h1>Create character</h1>
            <p>Choose as much or as little as you like. Every blank gets rolled for you.</p>
            <label>Name<input className="setup-input" maxLength={50} placeholder="Random" {...field('name')} /></label>
            <div className="roll-fields">
              {menus.map(([key, title, list]) => <label key={key}>{title}
                <select aria-label={title} className="setup-input" {...field(key)}>
                  <option value="">Random</option>
                  {list.map(item => <option key={item.id} value={key === 'sex' ? item.id : item.name}>{item.name || item.label}</option>)}
                </select>
              </label>)}
            </div>
            <label>Appearance<input className="setup-input" placeholder="Random" maxLength={250} {...field('look')} /></label>
            <label>Backstory<textarea className="setup-input" placeholder="Based on your roll" maxLength={1600} {...field('tale')} /></label>
            <button type="button" className="btn-primary" onClick={rollHero}>Roll character</button>
            <button type="button" className="btn-ghost" onClick={() => setStep('home')}>Back to start</button>
          </> : <>
            <h1>{hero.name}</h1>
            <strong>{hero.species.name} · {hero.role.name} · {hero.past.name} · {hero.sex}</strong>
            <p>{hero.appearance}</p><p>{hero.tale}</p>
            <small>Base abilities before bonuses</small><div className="roll-stats">{STAT_NAMES.map(k => <span key={k}>{k.toUpperCase()} {hero.alloc[k]}</span>)}</div>
            <button type="button" className="btn-primary" onClick={() => handleStartAdventure('player', hero, Date.now())}>Play as character</button>
            <button type="button" className="btn-ghost" onClick={() => handleStartAdventure('gm', hero, Date.now())}>Start as gamemaster</button>
            <button type="button" className="btn-ghost forge-rand-btn" onClick={rollHero}>Reroll blanks</button>
            <button
              type="button"
              className="btn-ghost"
              disabled={craftingHero}
              onClick={async () => {
                setCraftingHero(true);
                const res = await runCharacterArchitectAgent(hero);
                if (res?.ok && res.data) {
                  setHero(prev => ({
                    ...prev,
                    appearance: res.data.appearance || prev.appearance,
                    tale: res.data.tale || prev.tale,
                    ...(res.data.portraitIdentity ? { portraitIdentity: res.data.portraitIdentity } : {}),
                  }));
                }
                setCraftingHero(false);
              }}
            >
              {craftingHero ? 'Weaving backstory…' : 'Weave look & backstory (AI)'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setStep('roll')}>Change choices</button>
          </>}
        </section>
      </main>
    );
  }

  return (
    <AdventureHome
      onCreate={() => setStep('roll')}
      saves={saves}
      onPlayerMode={() => handleStartAdventure('player', null, Date.now())}
      onGamemasterMode={() => handleStartAdventure('gm', null, Date.now())}
    />
  );
}
