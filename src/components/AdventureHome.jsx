import { useState } from 'react';
import { getStories } from '../data/gameData';
import { Store } from '../services/storage';
import { useGame } from '../context/GameContext';

function Bookmark({ save, latest, onResume }) {
  return (
    <button className={`bookmark ${latest ? 'home-continue-primary' : ''}`} onClick={() => onResume(save)}>
      <span>{latest ? 'Continue' : save.slot === 'auto' ? 'Autosave' : `Slot ${save.slot}`} · {save.name} {save.heroClass && `· ${save.heroClass}`}</span>
      <small>{save.place || 'Aurelia Crossing'} · Day {save.day} · Turn {save.turn}</small>
      <small>{save.guided ? 'Guided' : 'Free play'}{save.time ? ` · ${new Date(save.time).toLocaleString()}` : ''}</small>
    </button>
  );
}

export default function AdventureHome({ saves, name, onName, onPlay, onCreate, onEditor }) {
  const { dispatch } = useGame();
  const [resuming, setResuming] = useState(false);
  const [error, setError] = useState('');
  const [latest, ...others] = saves || [];

  async function resume({ owner, slot }) {
    setResuming(true);
    try {
      const saved = await Store.loadAsync(owner, slot);
      if (!saved?.character?.name) throw new Error();
      const restored = Store.restore(saved, getStories());
      dispatch('SET_USERNAME', owner);
      dispatch('RESTORE_STATE', { ...restored, gameStarted: true });
    } catch {
      setError('This save could not be opened. Try another adventure or slot.');
      setResuming(false);
    }
  }

  return (
    <main className="adventure-home">
      <section className="cover">
        <div className="cover-title">
          <div className="kicker">A solo roleplaying game</div>
          <h1>Arcane Text</h1>
          <div className="ornament" aria-hidden="true">✦</div>
        </div>
        <div className="cover-caption">Aurelia Crossing</div>
      </section>
      <div className="home-page">
        <fieldset className="home-menu" disabled={!saves || resuming} aria-busy={!saves || resuming}>
          <div className="kicker">{latest ? 'Your adventures' : 'The missing dock clerk'}</div>
          <h2>{latest ? 'Welcome back' : 'A sealed message'}</h2>
          {error && <p role="alert">{error}</p>}
          {latest ? <>
            <Bookmark save={latest} latest onResume={resume} />
            {others.length > 0 && (
              <details className="all-saves">
                <summary>Other adventures and saves ({others.length})</summary>
                {others.map(save => <Bookmark key={save.key} save={save} onResume={resume} />)}
              </details>
            )}
          </> : <p>A courier drops a brass cylinder at your feet. On its lid is the seal of the missing dock clerk.</p>}
          <button type="button" className="btn-play-now btn-guided-opening" onClick={() => onPlay(true)}>
            <span>{latest ? 'Play Now · New adventure' : 'Play Now'} <span aria-hidden="true">→</span></span>
            <small>Guided opening · Ready hero · Works offline</small>
          </button>
          <div className="home-alternatives">
            <button type="button" className="btn-create-new" onClick={onCreate}>Create New Adventure</button>
            <button type="button" onClick={() => onPlay(false)}>AI free play</button>
          </div>
          <p className="hosted-note">AI free play sends story context to OpenUncensored and uses credits.</p>
          <label className="name-field">Hero name <span>Optional</span>
            <input maxLength={50} value={name} onChange={event => onName(event.target.value)}
              placeholder="What should we call you?" onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) onPlay(true);
              }} />
          </label>
          <button type="button" className="editor-link" onClick={onEditor}>Edit races, classes and backgrounds</button>
        </fieldset>
      </div>
    </main>
  );
}
