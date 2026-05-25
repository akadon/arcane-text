import { useEffect } from 'react';
import { useGame } from './context/GameContext';
import TopBar from './components/TopBar';
import SetupScreen from './components/SetupScreen';
import GameScreen from './components/GameScreen';

export default function App() {
  const { state } = useGame();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('data-font', state.fontSize);
  }, [state.theme, state.fontSize]);

  return (
    <div className="app">
      <TopBar />
      {state.screen === 'setup' ? <SetupScreen /> : <GameScreen />}
    </div>
  );
}
