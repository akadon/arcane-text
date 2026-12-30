import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { Store } from '../../media/saves/storage';
import AdventureHome from './AdventureHome.jsx';
import { getRaces, getClasses, getBackgrounds, SEXES } from '../../engine/catalog/gameData';
import { STAT_NAMES, rollHeroProfile, buildAdventure } from '../../engine/world/character/creation';
import { runCharacterArchitectAgent } from '../../ai/agents/index';
import { readCharacterCardPng } from '../../media/saves/card-interop.js';

export default function SetupScreen() {
  const { dispatch } = useGame();
  const [step, setStep] = useState('home');
  const [choices, setChoices] = useState({});
  const [hero, setHero] = useState(null);
  const [craftingHero, setCraftingHero] = useState(false);
  const [importNote, setImportNote] = useState('');
  const [saves, setSaves] = useState(null);
  const cardInputRef = useRef(null);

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

  async function handleCardImport(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = readCharacterCardPng(bytes);
      const data = parsed?.data || parsed;
      if (!data?.name) throw new Error('No character card metadata found.');
      const matchedRace = races.find(r => data.tags?.some?.(t => String(t).toLowerCase() === r.name.toLowerCase()))?.name;
      const matchedRole = classes.find(c => data.tags?.some?.(t => String(t).toLowerCase() === c.name.toLowerCase()))?.name;
      setChoices(prev => ({
        ...prev,
        name: String(data.name).slice(0, 50),
        look: String(data.description || prev.look || '').slice(0, 250),
        tale: String(data.personality || data.scenario || prev.tale || '').slice(0, 1600),
        ...(matchedRace ? { race: matchedRace } : {}),
        ...(matchedRole ? { role: matchedRole } : {}),
      }));
      setImportNote(`Imported card: ${data.name}`);
    } catch {
      setImportNote('Could not read CCv3/CCv2 PNG card metadata.');
    }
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
            <div className="bookplate-head">
              <span className="kicker">Chronicle Dossier · New Traveler</span>
              <h1>Create character</h1>
              <p>Choose as much or as little as you like. Every blank gets rolled for you.</p>
            </div>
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
            {importNote && <small className="card-import-note" role="status">{importNote}</small>}
            <input ref={cardInputRef} type="file" accept="image/png" hidden onChange={handleCardImport} />
            <div className="bookplate-actions">
              <button type="button" className="btn-primary" onClick={rollHero}>Roll character</button>
              <button type="button" className="btn-ghost" onClick={() => cardInputRef.current?.click()}>Import Card (.png)</button>
            </div>
            <button type="button" className="btn-ghost" onClick={() => setStep('home')}>Back to start</button>
          </> : <>
            <div className="bookplate-head">
              <span className="kicker">Illuminated Bookplate</span>
              <h1>{hero.name}</h1>
              <strong>{hero.species.name} · {hero.role.name} · {hero.past.name} · {hero.sex}</strong>
            </div>
            <div className="bookplate-lore">
              <p>{hero.appearance}</p>
              <p>{hero.tale}</p>
            </div>
            <small>Base abilities before bonuses</small>
            <div className="roll-stats">{STAT_NAMES.map(k => <span key={k}><em>{k.toUpperCase()}</em><b>{hero.alloc[k]}</b></span>)}</div>
            <div className="bookplate-actions">
              <button type="button" className="btn-primary" onClick={() => handleStartAdventure('player', hero, Date.now())}>Play as character</button>
              <button type="button" className="btn-ghost" onClick={() => handleStartAdventure('gm', hero, Date.now())}>Start as gamemaster</button>
            </div>
            <div className="bookplate-secondary">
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
            </div>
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
