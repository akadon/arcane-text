import { useEffect } from 'react';
import { fallbackActionChoices } from '../../../engine/world/action-choices';
import { buildActionSpec } from '../../../engine/world/action-spec';

function hotkeysEnabled() {
  try { return localStorage.getItem('at_hotkeys') === 'on'; } catch { return false; }
}

function useShortcuts({
  state, dispatch, drawerOpen, drawerTab, showHints,
  setShowHints, showOracle, setShowOracle, showContext, setShowContext,
  showHubBoard, setShowHubBoard, bargainArmedRef, shopPanel, setShopPanel,
  viewingHistoricalPageRef, stateRef, openPanel, closeDrawer,
  stagedChoiceRef = null, stagedSkillRef = null, setStagedChoice = null, clearStaged = null,
}) {
  // Global keyboard shortcuts (Escape always closes open modals/drawers; all other hotkeys are opt-in and OFF by default)
  useEffect(() => {
    const handle = (e) => {
      if (document.querySelector('.story-info[open]')) return;
      const tag = e.target?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (showHubBoard) { setShowHubBoard(false); e.preventDefault(); return; }
        if (showHints) { setShowHints(false); e.preventDefault(); return; }
        if (showOracle) { setShowOracle(false); e.preventDefault(); return; }
        if (showContext) { setShowContext(false); e.preventDefault(); return; }
        if (shopPanel) { setShopPanel(null); e.preventDefault(); return; }
        if (drawerOpen) { closeDrawer(); e.preventDefault(); return; }
        if (state.activeModal) { dispatch('SET_MODAL', null); e.preventDefault(); return; }
        return;
      }
      if (typing) return;

      const currentSnapshot = stateRef.current;
      const anyOverlay = Boolean(
        !currentSnapshot?.tutorialSeen
        || (currentSnapshot?.character?.hp || 0) <= 0
        || showHubBoard
        || showContext
        || showHints
        || showOracle
        || shopPanel
        || drawerOpen
        || state.activeModal,
      );
      const noMod = !e.ctrlKey && !e.metaKey && !e.altKey;

      if ((key === '1' || key === '2' || key === '3') && noMod) {
        if (anyOverlay || viewingHistoricalPageRef.current) return;
        if (currentSnapshot?.loading) return;
        const activeChoices = currentSnapshot?.actionChoices?.length === 3
          ? currentSnapshot.actionChoices
          : fallbackActionChoices(currentSnapshot);
        const idx = Number(key) - 1;
        const rawChosen = activeChoices?.[idx];
        const chosen = rawChosen ? (rawChosen.id && rawChosen.oddsLabel ? rawChosen : buildActionSpec(rawChosen, currentSnapshot, idx)) : null;
        if (chosen?.command) {
          e.preventDefault();
          const opts = {
            fromChoice: true,
            actionId: chosen.id,
            actionSpec: chosen,
            ...(bargainArmedRef.current ? { bargain: true } : {}),
          };
          const alreadyStaged = stagedChoiceRef?.current?.index === idx;
          if (setStagedChoice && !alreadyStaged) {
            setStagedChoice({
              index: idx,
              label: chosen.label,
              command: chosen.command,
              skill: chosen.skill || chosen.check || '',
              dc: chosen.dc || null,
              odds: chosen.oddsLabel || 'Free',
              options: opts,
            });
            window.dispatchEvent(new CustomEvent('arcane-focus-composer'));
            return;
          }
          const activeSkill = stagedSkillRef?.current;
          const finalSpec = activeSkill
            ? { ...chosen, skill: activeSkill.key, check: activeSkill.key, checkKind: 'skill', skillOverride: true }
            : chosen;
          if (clearStaged) clearStaged();
          else if (setStagedChoice) setStagedChoice(null);
          window.dispatchEvent(new CustomEvent('arcane-command', {
            detail: {
              command: chosen.command,
              actionId: chosen.id,
              actionSpec: finalSpec,
              bargain: bargainArmedRef.current,
            },
          }));
        }
        return;
      }

      if (!hotkeysEnabled()) return;

      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      if (ctrlOrMeta && !e.altKey) {
        if (anyOverlay && key !== 's') return;
        if (key === 'h') { e.preventDefault(); setShowHints(v => !v); }
        else if (key === 'o') { e.preventDefault(); setShowOracle(v => !v); }
        else if (key === 's') {
          if (showContext || showHints || showOracle || drawerOpen || state.activeModal) return;
          e.preventDefault();
          dispatch('SET_MODAL', 'save');
        } else if (key === 'y') {
          e.preventDefault();
          if ((currentSnapshot?.redoStack?.length || 0) > 0) {
            dispatch('REDO_STATE');
            dispatch('SET_TOAST', 'Redid turn');
            setTimeout(() => dispatch('SET_TOAST', null), 1800);
          }
        } else if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          if ((currentSnapshot?.undoStack?.length || 0) > 0 || (currentSnapshot?.patchTimeline?.length || 0) > 0) {
            dispatch('POP_UNDO_STATE');
            dispatch('SET_TOAST', 'Undid last turn');
            setTimeout(() => dispatch('SET_TOAST', null), 1800);
          }
        }
        return;
      }

      if (!noMod || anyOverlay) return;

      const tabMap = { c: 'hero', b: 'hero', i: 'pack', q: 'chronicle', l: 'chronicle', n: 'chronicle', j: 'chronicle', r: 'camp' };
      if (e.key === '/') {
        e.preventDefault();
        document.querySelector('.command-input')?.focus();
      } else if (key === 'arrowleft' || key === 'arrowright') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('arcane-page-nav', { detail: { delta: key === 'arrowleft' ? -1 : 1 } }));
      } else if (e.key === '?') {
        e.preventDefault();
        dispatch('SET_MODAL', state.activeModal === 'help' ? null : 'help');
      } else if (key === 'w') {
        e.preventDefault();
        setShowContext(v => !v);
      } else if (tabMap[key]) {
        e.preventDefault();
        if (drawerOpen && drawerTab === tabMap[key]) closeDrawer();
        else openPanel(tabMap[key]);
      } else if (key === 'm') {
        e.preventDefault();
        dispatch('SET_MODAL', state.activeModal === 'map' ? null : 'map');
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [state.activeModal, dispatch, drawerOpen, drawerTab, closeDrawer, openPanel, showHints, showOracle, showContext, showHubBoard, shopPanel, stateRef, setShowHubBoard, setShowHints, setShowOracle, setShowContext, setShopPanel, viewingHistoricalPageRef, bargainArmedRef, stagedChoiceRef, stagedSkillRef, setStagedChoice, clearStaged]);

}

export { useShortcuts };
