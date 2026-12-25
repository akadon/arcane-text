import { useState, useCallback, useEffect } from 'react';
import { PANEL_ALIAS } from './panels.js';

export function usePanels() {
  const [subject, setSubject] = useState(null);
  useEffect(() => {
    const inspect = event => setSubject(event.detail);
    window.addEventListener('arcane-inspect', inspect);
    return () => window.removeEventListener('arcane-inspect', inspect);
  }, []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('hero');
  const [showHints, setShowHints] = useState(false);
  const [showOracle, setShowOracle] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [showHubBoard, setShowHubBoard] = useState(false);
  const [shopPanel, setShopPanel] = useState(null);

  const openPanel = useCallback((tab) => {
    setDrawerTab(PANEL_ALIAS[tab] || 'hero');
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  return {
    subject, setSubject, drawerOpen, drawerTab, setDrawerTab, openPanel, closeDrawer,
    showHints, setShowHints, showOracle, setShowOracle, showContext, setShowContext,
    showHubBoard, setShowHubBoard, shopPanel, setShopPanel,
  };
}
