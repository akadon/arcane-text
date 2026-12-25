import { useHome } from '../presenters/home/useHome';
import { Bookmark } from '../views/home/Bookmark.jsx';

const routes = [
  ['player', 'Player mode', 'Play as Mira and let the narrator run the world.'],
  ['gm', 'Gamemaster mode', 'Write each scene and see how your player responds.'],
  ['create', 'Create character', 'Choose a few details or roll a whole new hero.'],
  ['load', 'Load', 'Browse your adventures and saved turns.'],
];

export default function AdventureHome({ saves, onPlayerMode, onGamemasterMode, onCreate }) {
  const { latest, others, resume, showLoad, setShowLoad, error, resuming } = useHome(saves);
  const actions = { player: onPlayerMode, gm: onGamemasterMode, create: onCreate, load: () => setShowLoad(true) };
  return (
    <main className="adventure-home">
      <section className="cover" aria-label="Aurelia Crossing">
        <div className="cover-title">
          <div className="kicker">The chronicles of Aurelia</div>
          <h1>Arcane Text</h1>
          <div className="ornament" aria-hidden="true">✦</div>
        </div>
        <span className="cover-caption">Aurelia Crossing</span>
      </section>
      <div className="home-page">
        <fieldset className="home-menu" disabled={!saves || resuming} aria-busy={!saves || resuming}>
          <div className="kicker">{showLoad ? 'The archive' : latest ? 'Welcome back' : 'A solo adventure'}</div>
          <h2>{showLoad ? 'Load adventure' : latest ? 'Pick up the thread' : 'Choose your role'}</h2>
          {error && <p role="alert">{error}</p>}
          {latest && <Bookmark save={latest} latest onResume={resume} />}
          {showLoad ? <>
            {!latest && <p>No saved adventures yet.</p>}
            <div className="all-saves">{others.map(save => <Bookmark key={save.key} save={save} onResume={resume} />)}</div>
            <button type="button" className="btn-load-back" onClick={() => setShowLoad(false)}>Back</button>
          </> : (
            <div className="home-routes">
              {routes.map(([id, title, description], index) => (
                <div key={id} className="route">
                  <button type="button" className={routeClass[id]} data-index={index + 1}
                    aria-label={title} aria-describedby={id + '-detail'} onClick={actions[id]}>{title}</button>
                  <small id={id + '-detail'}>{description}</small>
                </div>
              ))}
            </div>
          )}
          <small className="play-note">AI narration uses provider credits. Guided play works offline.</small>
        </fieldset>
      </div>
    </main>
  );
}

const routeClass = {
  player: 'btn-player-mode btn-play-now',
  gm: 'btn-gm-mode',
  create: 'btn-create-new',
  load: 'btn-load-saves',
};
