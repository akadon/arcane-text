import { useState } from 'react';
import { getStories } from '../../../engine/catalog/gameData';
import { Store } from '../../../media/saves/storage';
import { clearCampaignCouncilCues } from '../../../ai/agents/registry.js';
import { useGame } from '../../state/GameContext.jsx';

export function useHome(saves) {
  const { dispatch } = useGame();
  const [showLoad, setShowLoad] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [error, setError] = useState('');
  const [latest, ...others] = saves || [];

  async function resume({ owner, slot }) {
    setResuming(true);
    setError('');
    try {
      const saved = await Store.loadAsync(owner, slot);
      if (!saved?.character?.name) throw new Error();
      const restored = Store.restore(saved, getStories());
      clearCampaignCouncilCues();
      dispatch('SET_USERNAME', owner);
      dispatch('RESTORE_STATE', { ...restored, username: owner, undoStack: [], redoStack: [], gameStarted: true });
    } catch {
      setError('This save could not be opened. Try another adventure or slot.');
      setResuming(false);
    }
  }

  return { latest, others, resume, showLoad, setShowLoad, error, resuming };
}
