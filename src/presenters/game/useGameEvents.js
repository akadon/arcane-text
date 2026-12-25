import { useEffect } from 'react';
import { PANEL_ALIAS } from './panels.js';

function useGameEvents({
  drawerOpen, drawerTab, setShowHints, setShowOracle, setShowContext,
  openPanel, closeDrawer, handleItemUse, handleCommand,
}) {
  useEffect(() => {
    const onCommand = (e) => {
      const c = e.detail?.command || e.detail;
      if (typeof c === 'string' && c.trim()) {
        const opts = {};
        if (e.detail?.actionId) opts.actionId = e.detail.actionId;
        if (e.detail?.actionSpec) opts.actionSpec = e.detail.actionSpec;
        if (e.detail?.bargain !== undefined) opts.bargain = Boolean(e.detail.bargain);
        if (e.detail?.retryWhiteCheck) opts.retryWhiteCheck = e.detail.retryWhiteCheck;
        handleCommand(c, opts);
      }
    };
    const onItemUse = (e) => { if (e.detail?.itemId) handleItemUse(e.detail.itemId); };
    const onPanel = (e) => {
      const tab = PANEL_ALIAS[e.detail?.tab];
      if (!tab) return;
      if (drawerOpen && drawerTab === tab) closeDrawer();
      else openPanel(tab);
    };
    const onToggle = (e) => {
      if (e.detail?.what === 'hints') setShowHints(v => !v);
      else if (e.detail?.what === 'oracle') setShowOracle(v => !v);
      else if (e.detail?.what === 'context') setShowContext(v => !v);
    };
    window.addEventListener('arcane-command', onCommand);
    window.addEventListener('arcane-use-item', onItemUse);
    window.addEventListener('arcane-panel', onPanel);
    window.addEventListener('arcane-toggle', onToggle);
    return () => {
      window.removeEventListener('arcane-command', onCommand);
      window.removeEventListener('arcane-use-item', onItemUse);
      window.removeEventListener('arcane-panel', onPanel);
      window.removeEventListener('arcane-toggle', onToggle);
    };
  }, [handleCommand, handleItemUse, openPanel, closeDrawer, drawerOpen, drawerTab, setShowHints, setShowOracle, setShowContext]);

}

export { useGameEvents };
