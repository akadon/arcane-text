import { lazy, Suspense } from 'react';
import { HubBoardModal } from './Board.jsx';

const StoryInfo = lazy(() => import('../../components/StoryInfo.jsx'));
const UnifiedDrawer = lazy(() => import('../../components/UnifiedDrawer.jsx'));
const ContextViewer = lazy(() => import('../../components/ContextViewer.jsx'));
const ShopPanel = lazy(() => import('../../components/ShopPanel.jsx'));
const HintPanel = lazy(() => import('../../components/HintPanel.jsx'));
const OraclePanel = lazy(() => import('../../components/OraclePanel.jsx'));
const LazyModals = lazy(() => import('./LazyModals.jsx'));
const RestModal = lazy(() => import('../../components/RestModal.jsx'));
const TutorialOverlay = lazy(() => import('../../components/TutorialOverlay.jsx'));
const SessionZeroModal = lazy(() => import('../../components/SessionZeroModal.jsx').then(m => ({ default: m.SessionZeroModal })));
const AdventureHubModal = lazy(() => import('../../components/AdventureHubModal.jsx').then(m => ({ default: m.AdventureHubModal })));

export function GameOverlays({ state, dispatch, panels, images, handleCommand, handleSave, handleLoad }) {
  const {
    subject, setSubject, drawerOpen, drawerTab, setDrawerTab, closeDrawer,
    showHints, setShowHints, showOracle, setShowOracle, showContext, setShowContext,
    showHubBoard, setShowHubBoard, shopPanel, setShopPanel,
  } = panels;
  const closeModal = () => dispatch('SET_MODAL', null);

  return (
    <Suspense fallback={null}>
      {subject && <StoryInfo state={state} subject={subject} close={() => setSubject(null)} />}
      {drawerOpen && (
        <UnifiedDrawer
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          onClose={closeDrawer}
          onOpenRest={() => { closeDrawer(); dispatch('SET_MODAL', 'rest'); }}
          onOpenSave={() => { closeDrawer(); dispatch('SET_MODAL', 'save'); }}
          onOpenOracle={() => { closeDrawer(); setShowOracle(true); }}
          onOpenContext={() => { closeDrawer(); setShowContext(true); }}
        />
      )}

      {showContext && <ContextViewer onClose={() => setShowContext(false)} />}
      {showHubBoard && (
        <HubBoardModal
          onClose={() => setShowHubBoard(false)}
          onSelectContract={(contractCmd, preEvents) => {
            setShowHubBoard(false);
            if (contractCmd) handleCommand(contractCmd, { preEvents: preEvents || [] });
          }}
        />
      )}
      {shopPanel && <ShopPanel key={shopPanel.shop.id} initialShop={shopPanel.shop} onClose={() => setShopPanel(null)} />}
      {showHints && <HintPanel state={state} onClose={() => setShowHints(false)} />}
      {showOracle && <OraclePanel onClose={() => setShowOracle(false)} />}

      {state.activeModal === 'rest' ? (
        <RestModal onClose={closeModal} />
      ) : state.activeModal === 'session_zero' ? (
        <SessionZeroModal state={state} dispatch={dispatch} onClose={closeModal} />
      ) : state.activeModal === 'adventure_hub' ? (
        <AdventureHubModal state={state} dispatch={dispatch} onClose={closeModal} />
      ) : state.activeModal ? (
        <LazyModals
          activeModal={state.activeModal}
          onSave={handleSave}
          onLoad={handleLoad}
          onClose={closeModal}
          images={images}
        />
      ) : null}

      {!state.tutorialSeen && <TutorialOverlay onClose={() => dispatch('SET_TUTORIAL_SEEN')} />}
      {state.toast && <div className="toast" role="status" aria-live="polite">{state.toast}</div>}
    </Suspense>
  );
}
