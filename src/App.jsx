import { useEffect, useState, useCallback } from 'react';
import { useGame } from './context/GameContext';
import TopBar from './components/TopBar';
import SetupScreen from './components/SetupScreen';
import GameScreen from './components/GameScreen';
import SettingsDrawer from './components/SettingsDrawer';
import ContentGate from './components/ContentGate';

export default function App() {
  const { state, dispatch } = useGame();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adultAccepted, setAdultAccepted] = useState(() => {
    try { return sessionStorage.getItem('at_age_ack') === '1'; } catch { return false; }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('data-font', state.fontSize);
  }, [state.theme, state.fontSize]);

  const handleExport = useCallback(() => {
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${state.character.name}'s Adventure</title>
<style>body{max-width:700px;margin:40px auto;font:16px/1.7 Georgia,serif;color:#2c2c2c;background:#faf8f5;padding:20px}
.action{color:#b8860b;font:13px monospace;margin:8px 0;border-bottom:1px solid #e8e0d0}
.narration{margin:12px 0}
.system{color:#888;font-style:italic;font-size:14px}
.day-header{text-align:center;color:#b8860b;margin:24px 0 12px;font-size:18px;border-top:1px solid #d4c8a0;padding-top:20px}
h1{text-align:center;color:#5c3a0a}</style></head><body>
<h1>The Saga of ${state.character.name}</h1>
<p style="text-align:center;color:#888">${state.character.race} · ${state.character.class} · ${state.character.background} · Day ${state.day} · Level ${state.level}</p>
${state.history.map(e => e.type === 'action' ? `<div class="action">&gt; ${e.text}</div>` : e.type === 'system' ? `<div class="system">${e.text}</div>` : `<div class="narration">${e.text}</div>`).join('\n')}
</body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${state.character.name.replace(/[^a-z0-9]+/gi, '_')}_adventure.html`;
    a.click(); URL.revokeObjectURL(url);
    dispatch('SET_TOAST', 'Adventure exported!');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [state, dispatch]);

  return (
    <div className="app">
      <TopBar onOpenSettings={() => setSettingsOpen(true)} />
      {state.screen === 'setup' ? <SetupScreen /> : <GameScreen />}
      {settingsOpen && (
        <SettingsDrawer
          onClose={() => setSettingsOpen(false)}
          onSave={() => dispatch('SET_MODAL', 'save')}
          onExport={handleExport}
        />
      )}
      {!adultAccepted && (
        <ContentGate onAccept={() => {
          try { sessionStorage.setItem('at_age_ack', '1'); } catch { /* private mode */ }
          setAdultAccepted(true);
        }} />
      )}
    </div>
  );
}
