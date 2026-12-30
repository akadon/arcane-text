import { useHome } from '../presenters/home/useHome';
import { Bookmark } from '../views/home/Bookmark.jsx';

const ROUTES = [
  ['player', 'Player mode', 'Step into Aurelia as Mira and let the living world answer your choices.', 'realm-gold'],
  ['gm', 'Gamemaster mode', 'Direct every scene, twist, and roll while an AI hero plays through your world.', 'realm-violet'],
  ['create', 'Create character', 'Forge a bespoke species, class, background, and portrait lock—or roll fate.', 'realm-cyan'],
  ['load', 'Load', 'Open the Chronicle Vault to resume saved campaigns and branched timelines.', 'realm-bronze'],
];

const ROUTE_CLASS = {
  player: 'btn-player-mode btn-play-now',
  gm: 'btn-gm-mode',
  create: 'btn-create-new',
  load: 'btn-load-saves',
};

function RouteGlyph({ id }) {
  if (id === 'player') {
    return (
      <svg className="portal-glyph" viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
        <path d="M14 4.5 L16.8 11.2 L23.5 14 L16.8 16.8 L14 23.5 L11.2 16.8 L4.5 14 L11.2 11.2 Z" fill="currentColor" opacity="0.9" />
      </svg>
    );
  }
  if (id === 'gm') {
    return (
      <svg className="portal-glyph" viewBox="0 0 28 28" aria-hidden="true">
        <path d="M5 20 L8 9 L14 14 L20 9 L23 20 Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="14" cy="7" r="2" fill="currentColor" />
        <line x1="6" y1="23" x2="22" y2="23" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
      </svg>
    );
  }
  if (id === 'create') {
    return (
      <svg className="portal-glyph" viewBox="0 0 28 28" aria-hidden="true">
        <polygon points="14,3.5 23,8.7 23,19.3 14,24.5 5,19.3 5,8.7" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="14" cy="14" r="3.4" fill="currentColor" opacity="0.9" />
      </svg>
    );
  }
  return (
    <svg className="portal-glyph" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M6.5 5.5 H19.5 A2 2 0 0 1 21.5 7.5 V22.5 H8.5 A2 2 0 0 1 6.5 20.5 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <line x1="10.5" y1="10" x2="17.5" y2="10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="10.5" y1="14" x2="17.5" y2="14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      <line x1="10.5" y1="18" x2="15" y2="18" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.45" />
    </svg>
  );
}

function RiftBackdrop() {
  return (
    <svg className="rift-backdrop" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="riftGold" cx="18%" cy="22%" r="54%">
          <stop offset="0%" stopColor="#e8b862" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#e8b862" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="riftCyan" cx="84%" cy="26%" r="52%">
          <stop offset="0%" stopColor="#4cc9f0" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#4cc9f0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="riftSeam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f2ca78" stopOpacity="0" />
          <stop offset="35%" stopColor="#f2ca78" stopOpacity="0.32" />
          <stop offset="65%" stopColor="#5cd6ff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#5cd6ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#riftGold)" />
      <rect width="1440" height="900" fill="url(#riftCyan)" />
      <g opacity="0.16" stroke="#e8c076" fill="none" strokeWidth="1">
        <circle cx="720" cy="230" r="190" strokeDasharray="4 8" />
        <circle cx="720" cy="230" r="290" strokeDasharray="2 10" />
        <path d="M 110 790 Q 340 690 540 740 T 940 730 T 1340 780" strokeOpacity="0.5" />
      </g>
      <g opacity="0.18" stroke="#5cd6ff" fill="none" strokeWidth="1">
        <polygon points="1180,140 1245,178 1245,254 1180,292 1115,254 1115,178" />
        <polygon points="1265,260 1310,286 1310,338 1265,364 1220,338 1220,286" />
        <line x1="1180" y1="90" x2="1180" y2="380" strokeDasharray="3 7" />
      </g>
      <line x1="720" y1="40" x2="720" y2="860" stroke="url(#riftSeam)" strokeWidth="1.5" />
    </svg>
  );
}

export default function AdventureHome({ saves, onPlayerMode, onGamemasterMode, onCreate }) {
  const { latest, others, resume, deleteSave, showLoad, setShowLoad, error, resuming } = useHome(saves);
  const actions = { player: onPlayerMode, gm: onGamemasterMode, create: onCreate, load: () => setShowLoad(true) };

  const groupedOthers = (() => {
    const groups = new Map();
    for (const s of others) {
      const heroKey = String(s.name || s.owner || 'Wanderer').trim();
      if (!groups.has(heroKey)) groups.set(heroKey, []);
      groups.get(heroKey).push(s);
    }
    return [...groups.entries()].map(([heroName, list]) => ({
      heroName,
      saves: list,
      latestPlace: list[0]?.place || 'Aurelia Crossing',
      latestDay: list[0]?.day || 1,
      latestTurn: list[0]?.turn || 0,
    }));
  })();

  return (
    <main className="adventure-home">
      <RiftBackdrop />
      <div className="rift-stage">
        <header className="rift-masthead" aria-label="Arcane Text">
          <div className="kicker">Aurelia Crossing · Helios-9 Arcology</div>
          <h1>Arcane Text</h1>
          <div className="ornament" aria-hidden="true"><span>✦</span></div>
          <p className="masthead-sub">
            {showLoad
              ? 'Chronicle Vault · Saved campaigns and branched timelines'
              : latest
                ? 'Resume your active folio or cross into a new realm'
                : 'A living dual-realm RPG of sunlit guild plazas, wild hexes, and chrome spires'}
          </p>
        </header>

        <fieldset className="home-menu" disabled={!saves || resuming} aria-busy={!saves || resuming}>
          {error && <p className="home-error" role="alert">{error}</p>}
          {latest && <Bookmark save={latest} latest onResume={resume} />}

          {showLoad ? (
            <section className="chronicle-vault" aria-label="Saved adventures">
              {!latest && <p className="vault-empty">No saved adventures yet.</p>}
              {groupedOthers.length > 0 && (
                <div className="vault-groups">
                  {groupedOthers.map((grp, idx) => (
                    <details key={grp.heroName} className="vault-group" open={idx === 0 && grp.heroName === latest?.name}>
                      <summary>
                        <strong>📂 {grp.heroName} ({grp.saves.length})</strong>
                        <small>{grp.latestPlace} · Day {grp.latestDay} · Turn {grp.latestTurn}</small>
                      </summary>
                      <div className="all-saves">
                        {grp.saves.map(save => (
                          <Bookmark key={save.key} save={save} onResume={resume} onDelete={deleteSave} />
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              )}
              <button type="button" className="btn-load-back" onClick={() => setShowLoad(false)}>Back</button>
            </section>
          ) : (
            <div className="home-routes">
              {ROUTES.map(([id, title, description, accent]) => (
                <article key={id} className={`route portal-card ${accent}`}>
                  <div className="portal-head">
                    <RouteGlyph id={id} />
                    <span className="portal-arrow" aria-hidden="true">↗</span>
                  </div>
                  <button
                    type="button"
                    className={ROUTE_CLASS[id]}
                    aria-label={title}
                    aria-describedby={`${id}-detail`}
                    onClick={actions[id]}
                  >
                    {title}
                  </button>
                  <small id={`${id}-detail`}>{description}</small>
                </article>
              ))}
            </div>
          )}

          <footer className="home-foot">
            <small className="play-note">AI narration uses provider credits · Guided play works 100% offline</small>
          </footer>
        </fieldset>
      </div>
    </main>
  );
}
