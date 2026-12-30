import { lazy, Suspense } from 'react';
import { HubBoardModal } from './Board.jsx';
import StoryInfo from '../../components/StoryInfo.jsx';
import UnifiedDrawer from '../../components/UnifiedDrawer.jsx';
import ContextViewer from '../../components/ContextViewer.jsx';
import ShopPanel from '../../components/ShopPanel.jsx';
import HintPanel from '../../components/HintPanel.jsx';
import OraclePanel from '../../components/OraclePanel.jsx';
import RestModal from '../../components/RestModal.jsx';
import { SessionZeroModal } from '../../components/SessionZeroModal.jsx';
import { AdventureHubModal } from '../../components/AdventureHubModal.jsx';

const LazyModals = lazy(() => import('./LazyModals.jsx'));
const TutorialOverlay = lazy(() => import('../../components/TutorialOverlay.jsx'));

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
