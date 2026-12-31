import { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import { useGame } from './state/GameContext.jsx';
import { Store } from '../media/saves/storage';
import TopBar from './components/TopBar.jsx';
import SetupScreen from './components/SetupScreen.jsx';
import ContentGate from './components/ContentGate.jsx';
import { exportPrintableChronicleHtml } from '../media/saves/chronicle-export';

const GameScreen = lazy(() => import('./components/GameScreen.jsx'));
const SettingsDrawer = lazy(() => import('./components/SettingsDrawer.jsx'));

function readReadingPrefs() {
  try {
    const stored = localStorage.getItem('at_read_width');
    return {
      width: !stored || stored === '65' ? 'full' : stored,
      fontFace: localStorage.getItem('at_read_font') || 'serif',
    };
  } catch {
    return { width: 'full', fontFace: 'serif' };
  }
}

export default function App() {
  const { state, dispatch } = useGame();
  const [leaving, setLeaving] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [skillsEditMode, setSkillsEditMode] = useState(false);
  const activeSkillsEdit = state.screen === 'game' && skillsEditMode;
  const [adultAccepted, setAdultAccepted] = useState(() => {
    try { return sessionStorage.getItem('at_age_ack') === '1'; } catch { return false; }
  });
  const [readingPrefs, setReadingPrefs] = useState(() => readReadingPrefs());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('data-font', state.fontSize);
    document.documentElement.setAttribute('data-width', readingPrefs.width);
    document.documentElement.setAttribute('data-font-face', readingPrefs.fontFace);
  }, [state.theme, state.fontSize, readingPrefs.width, readingPrefs.fontFace]);

  useEffect(() => {
    const sync = () => setReadingPrefs(readReadingPrefs());
    window.addEventListener('arcane-reading-prefs', sync);
    return () => window.removeEventListener('arcane-reading-prefs', sync);
  }, []);

  const handleExport = useCallback(() => {
    exportPrintableChronicleHtml(state);
    dispatch('SET_TOAST', 'Adventure exported!');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [state, dispatch]);

  async function saveAndExit() {
    if (state.loading || leaving) return;
    if (!state.history.length) {
      window.location.reload();
      return;
    }
    setLeaving(true);
    try {
      await Store.saveAsync(state.username, 'auto', state);
      // Re-create the session so outstanding timers and pending providers
      // from the previous hero can never deliver into a different campaign.
      window.location.reload();
    } catch {
      setLeaving(false);
      window.alert('Could not save your adventure. Free some browser storage or export your campaign before leaving.');
    }
  }

  if (!adultAccepted) return (
    <ContentGate onAccept={() => {
      try { sessionStorage.setItem('at_age_ack', '1'); } catch { /* private mode */ }
      setAdultAccepted(true);
    }} />
  );

  return (
    <div className="app" data-screen={state.screen}>
      <TopBar
        onHome={saveAndExit}
        leaving={leaving}
        onOpenSettings={() => setSettingsOpen(true)}
        skillsEditMode={activeSkillsEdit}
        onToggleSkillsEdit={() => setSkillsEditMode(v => !v)}
      />
      {leaving && <div className="saving-shade" role="status">Saving your adventure…</div>}
      {state.screen === 'setup' ? <SetupScreen /> : (
        <Suspense fallback={<div className="loading-screen">Entering Aurelia Crossing…</div>}>
          <GameScreen
            skillsEditMode={activeSkillsEdit}
            onToggleSkillsEdit={() => setSkillsEditMode(v => !v)}
          />
        </Suspense>
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsDrawer
            onClose={() => setSettingsOpen(false)}
            onSave={() => dispatch('SET_MODAL', 'save')}
            onExport={handleExport}
            onHome={saveAndExit}
            leaving={leaving}
          />
        </Suspense>
      )}
    </div>
  );
}
