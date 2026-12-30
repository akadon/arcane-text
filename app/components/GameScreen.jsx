import { useGame } from '../state/GameContext.jsx';
import { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { createNarrationStream } from '../../ai/narrator/narration-stream';
import { useImageOrchestrator } from '../hooks/useImageOrchestrator';
import { usePanels } from '../presenters/game/usePanels.js';
import { useTurnRunner } from '../presenters/game/useTurnRunner.js';
import { useSpellSync } from '../presenters/game/useSpellSync.js';
import { useGamemaster } from '../presenters/game/useGamemaster.js';
import { useOpening } from '../presenters/game/useOpening.js';
import { useSessionEffects } from '../presenters/game/useSessionEffects.js';
import { useShortcuts } from '../presenters/game/useShortcuts.js';
import { useTurnActions } from '../presenters/game/useTurnActions.js';
import { useCommandRouter } from '../presenters/game/useCommandRouter.js';
import { useGameEvents } from '../presenters/game/useGameEvents.js';
import { useTimeline } from '../presenters/game/useTimeline.js';
import { translateRealmContext } from '../../engine/world/realm-lens.js';
import HudCorner from './HudCorner.jsx';
import MmoSidebar from './MmoSidebar.jsx';
import StoryBar from './StoryBar.jsx';
import { TurnNotice } from '../views/game/TurnNotice.jsx';
import NarrativeDisplay from './NarrativeDisplay.jsx';
import DeathSaves from './DeathSaves.jsx';
import CombatBanner from './CombatBanner.jsx';
import { SocialDuel } from '../views/game/SocialDuel.jsx';
import ActionChoices from './ActionChoices.jsx';
const GamemasterComposer = lazy(() => import('../views/game/GamemasterComposer.jsx').then(m => ({ default: m.GamemasterComposer })));
import CommandInput from './CommandInput.jsx';
import MemoryRadar from './MemoryRadar.jsx';
import ContextMap from './ContextMap.jsx';
import { PreviouslyOnBanner } from './PreviouslyOnBanner.jsx';
import { SceneFramingCard } from './SceneFramingCard.jsx';
import { GameOverlays } from '../views/game/GameOverlays.jsx';

export default function GameScreen({ skillsEditMode = false, onToggleSkillsEdit = null }) {
  const { state, dispatch } = useGame();
  const panels = usePanels();
  const {
    setSubject, drawerOpen, drawerTab, openPanel, closeDrawer,
    setShowHints, setShowOracle, setShowContext, setShowHubBoard, shopPanel,
    setShopPanel,
  } = panels;
  const [stream] = useState(createNarrationStream);
  const [layout, setLayout] = useState('auto');
  const gridRef = useRef(null);
  const [editAction, setEditAction] = useState(null);
  const [restoreCommand, setRestoreCommand] = useState(null);
  const [lastActionText, setLastActionText] = useState('');
  const [bargainArmed, setBargainArmed] = useState(false);
  const bargainArmedRef = useRef(false);
  const [rollDetails, setRollDetails] = useState(null);
  const [turnNotice, setTurnNotice] = useState(null);
  const [duelDramaBoost, setDuelDramaBoost] = useState(false);
  const [viewingHistoricalPage, setViewingHistoricalPage] = useState(false);
  const viewingHistoricalPageRef = useRef(false);
  const [rawStaged, setRawStaged] = useState({ choice: null, skill: null, turn: -1 });
  const stagedChoice = (!viewingHistoricalPage && rawStaged.turn === state.turn) ? rawStaged.choice : null;
  const stagedSkill = (!viewingHistoricalPage && rawStaged.turn === state.turn) ? rawStaged.skill : null;
  const setStagedChoice = useCallback((next) => {
    const turn = state.turn;
    setRawStaged(prev => ({
      choice: typeof next === 'function' ? next(prev.turn === turn ? prev.choice : null) : next,
      skill: prev.turn === turn ? prev.skill : null,
      turn,
    }));
  }, [state.turn]);
  const setStagedSkill = useCallback((next) => {
    const turn = state.turn;
    setRawStaged(prev => ({
      choice: prev.turn === turn ? prev.choice : null,
      skill: typeof next === 'function' ? next(prev.turn === turn ? prev.skill : null) : next,
      turn,
    }));
  }, [state.turn]);
  const clearStaged = useCallback(() => setRawStaged({ choice: null, skill: null, turn: -1 }), []);
  const stagedChoiceRef = useRef(null);
  const stagedSkillRef = useRef(null);
  const [jumpToLatestSignal, setJumpToLatestSignal] = useState(0);
  const isGmMode = state.roleMode === 'gm';
  const [gmInput, setGmInput] = useState('');
  const [gmDraftSource, setGmDraftSource] = useState(null);
  const [autoDraft, setAutoDraft] = useState(true);
  const [writerBusy, setWriterBusy] = useState(false);
  const [writerStatus, setWriterStatus] = useState('Ready');
  const [writerIdea, setWriterIdea] = useState('');
  const [writerIdeaMode, setWriterIdeaMode] = useState('draft');
  const [lastPlayerCheck, setLastPlayerCheck] = useState(null);
  const [gmCoachNote, setGmCoachNote] = useState(null);
  const gmInputDirtyRef = useRef(false);
  const writerStreamRef = useRef(null);
  const writerGenRef = useRef(0);
  const lastGmRollRef = useRef(null);
  const gmRetryRef = useRef(null);
  const gmOpeningStartedRef = useRef(false);
  const runStoryWriterRef = useRef(null);
  const autoDraftRef = useRef(true);
  useEffect(() => { autoDraftRef.current = autoDraft; }, [autoDraft]);

  const initialNarrationDoneRef = useRef(false);
  const regeneratingRef = useRef(false);
  const streamRef = useRef(null);
  const activeDraftRef = useRef(null);
  const turnGenerationRef = useRef(0);
  const inFlightRef = useRef(false);
  const saveGenerationRef = useRef(0);
  const oracleRequestRef = useRef({ question: '', at: 0 });
  const saveErrorRef = useRef(false);
  const locationsDiscoveredRef = useRef(new Set());
  const prevDayRef = useRef(state.day || 1);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    if (import.meta.env.DEV) {
      window.__arcaneState = state;
      window.__arcaneCombat = state.combat;
    }
  }, [state]);

  useEffect(() => {
    viewingHistoricalPageRef.current = viewingHistoricalPage;
  }, [viewingHistoricalPage]);

  useEffect(() => {
    stagedChoiceRef.current = stagedChoice;
    stagedSkillRef.current = stagedSkill;
  }, [stagedChoice, stagedSkill]);

  const images = useImageOrchestrator({
    state,
    dispatch,
    stateRef,
    turnGenerationRef,
    saveGenerationRef,
  });

  const { checkAchievement, pushRoll, finalizeDraft, runDraftTurn } = useTurnRunner({
    dispatch, stream, setRestoreCommand, setBargainArmed, bargainArmedRef,
    setRollDetails, setTurnNotice, streamRef, activeDraftRef, turnGenerationRef,
    saveGenerationRef, inFlightRef, stateRef, images,
  });

  useSpellSync({ state, dispatch });

  const { stopStoryWriter, runStoryWriter, applyAiPlayerAction, runAiPlayer, handleGmSubmit, handleGmRollCheck } = useGamemaster({
    dispatch, stream, setTurnNotice, gmInput, setGmInput,
    setGmDraftSource, autoDraft, setWriterBusy, setWriterStatus, setWriterIdea,
    setWriterIdeaMode, setLastPlayerCheck, gmInputDirtyRef, writerStreamRef, writerGenRef,
    lastGmRollRef, gmRetryRef, runStoryWriterRef, streamRef, turnGenerationRef,
    inFlightRef, stateRef, pushRoll, setGmCoachNote,
  });

  useOpening({
    state, dispatch, setTurnNotice, gmOpeningStartedRef, runStoryWriterRef,
    autoDraftRef, initialNarrationDoneRef, streamRef, turnGenerationRef, inFlightRef,
    stateRef, finalizeDraft,
  });

  useSessionEffects({
    state, dispatch, stream, setBargainArmed, bargainArmedRef,
    setTurnNotice, regeneratingRef, streamRef, activeDraftRef, turnGenerationRef,
    inFlightRef, saveGenerationRef, saveErrorRef, locationsDiscoveredRef, prevDayRef,
    stateRef, images, checkAchievement,
  });

  useShortcuts({ ...panels, state, dispatch, bargainArmedRef, viewingHistoricalPageRef, stateRef, stagedChoiceRef, stagedSkillRef, setStagedChoice, clearStaged });

  const { handleStop, handleSpellCast, handleItemUse } = useTurnActions({
    dispatch, stream, setRestoreCommand, setTurnNotice, streamRef,
    activeDraftRef, turnGenerationRef, inFlightRef, stateRef, runDraftTurn,
  });

  const { handleCommand } = useCommandRouter({
    dispatch, setSubject, setLastActionText, setShowHints, bargainArmedRef,
    shopPanel, setShopPanel, setTurnNotice, oracleRequestRef, stateRef,
    openPanel, pushRoll, runDraftTurn, handleSpellCast,
  });

  useGameEvents({
    drawerOpen, drawerTab, setShowHints, setShowOracle, setShowContext,
    openPanel, closeDrawer, handleItemUse, handleCommand,
  });

  const { handleRegenerate, handleEditRegenerate, handleUndo, handleSave, handleLoad } = useTimeline({
    state, dispatch, stream, lastActionText, setLastActionText,
    setBargainArmed, bargainArmedRef, setTurnNotice, regeneratingRef, streamRef,
    activeDraftRef, turnGenerationRef, inFlightRef, saveGenerationRef, locationsDiscoveredRef,
    prevDayRef, stateRef, images, runDraftTurn, handleCommand,
  });

  useEffect(() => {
    // When the reader and controls share the phone's scroll container, bring
    // the new page back into view after choosing or travelling from the map.
    if (!state.loading && window.matchMedia('(max-width: 760px)').matches && gridRef.current) {
      gridRef.current.scrollTop = 0;
    }
  }, [state.turn, state.loading]);

  const showMap = layout === 'map' || (layout === 'auto' && !state.guidedMode);
  const realm = translateRealmContext(state);

  function jumpTo(section) {
    gridRef.current?.querySelector(section)?.scrollIntoView({ block: 'start' });
  }

  return (
    <>
      <div className="game-screen mmo-screen" data-realm={realm.realmId}>
        <HudCorner />
        <div ref={gridRef} className={`mmo-grid ${showMap ? 'with-map' : 'book-layout'} ${layout === 'focus' ? 'focus-layout' : ''}`}>
          <nav className="mobile-nav" aria-label="Adventure">
            <button type="button" onClick={() => jumpTo('.mmo-chat-pane')}>Story</button>
            <button type="button" onClick={() => jumpTo('.action-choices')}>Act</button>
            <button
              type="button"
              className="mobile-write-btn"
              onClick={() => {
                const el = document.querySelector('.command-input');
                if (el) {
                  el.scrollIntoView({ block: 'nearest' });
                  el.focus();
                }
              }}
            >
              Write
            </button>
            <button type="button" onClick={() => jumpTo('.mmo-sidebar')}>Hero</button>
            <button type="button" onClick={() => openPanel('chronicle')}>Journal</button>
            <button type="button" onClick={() => jumpTo('.mmo-map-pane')}>Map</button>
            <button type="button" onClick={() => dispatch('SET_MODAL', 'save')}>Save</button>
          </nav>
          <MmoSidebar openPanel={openPanel} artStatus={images.artStatus} onCancelArt={images.cancelArt} onRetryArt={images.repaintPortrait} />

          <main
            className="mmo-chat-pane"
            aria-label="Story chronicle"
            data-time={state.timeOfDay || 'morning'}
            data-weather={state.weather || 'clear'}
            data-region={state.worldGraph?.nodes?.[state.currentLocation]?.regionStyle || 'isekai_hub'}
            data-danger={(state.character?.hp || 0) <= (state.character?.maxHp || 1) * 0.3 ? 'critical' : 'normal'}
            data-dyslexia={state.readingPrefs?.dyslexiaFont ? 'true' : 'false'}
            style={{ lineHeight: state.readingPrefs?.lineHeight || undefined }}
          >
            <StoryBar
              layout={layout} setLayout={setLayout} showMap={showMap}
              onBoard={() => setShowHubBoard(true)}
              onOracle={() => setShowOracle(v => !v)}
              onPaint={images.paintCurrentScene}
              onJournal={() => openPanel('chronicle')}
            />

  <TurnNotice turnNotice={turnNotice}
          setTurnNotice={setTurnNotice}
          turnGenerationRef={turnGenerationRef}
          streamRef={streamRef}
          finalizeDraft={finalizeDraft}
          runDraftTurn={runDraftTurn}
          applyAiPlayerAction={applyAiPlayerAction}
          runAiPlayer={runAiPlayer}
          onRewriteProse={handleRegenerate} />

            <NarrativeDisplay
              onRegenerateAction={handleRegenerate}
              onEditAction={(text) => setEditAction({ text: text.replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim(), nonce: Date.now() })}
              stream={stream}
              onViewingHistoricalChange={setViewingHistoricalPage}
              jumpToLatestSignal={jumpToLatestSignal}
            />
            <PreviouslyOnBanner state={state} />
            <SceneFramingCard state={state} dispatch={dispatch} />

            <DeathSaves />
            {state.character.hp > 0 && <>
            <CombatBanner onAction={handleCommand} disabled={state.loading} />

  <SocialDuel state={state}
          dispatch={dispatch}
          duelDramaBoost={duelDramaBoost}
          setDuelDramaBoost={setDuelDramaBoost}
          handleCommand={handleCommand} />

            {!isGmMode && (
            <>
            <ActionChoices
              onChoose={handleCommand}
              disabled={state.loading}
              rollDetails={rollDetails}
              bargainArmed={bargainArmed}
              stagedChoice={stagedChoice}
              setStagedChoice={setStagedChoice}
              stagedSkill={stagedSkill}
              clearStaged={clearStaged}
              viewingHistoricalPage={viewingHistoricalPage}
              onJumpToLatest={() => setJumpToLatestSignal(s => s + 1)}
              onToggleBargain={(nextVal) => {
                setBargainArmed(prev => {
                  const val = typeof nextVal === 'boolean' ? nextVal : !prev;
                  bargainArmedRef.current = val;
                  return val;
                });
              }}
            />
            </>
            )}

            </>}
            {isGmMode ? (
  <Suspense fallback={null}>
  <GamemasterComposer state={state}
          gmInput={gmInput}
          setGmInput={setGmInput}
          gmDraftSource={gmDraftSource}
          setGmDraftSource={setGmDraftSource}
          autoDraft={autoDraft}
          setAutoDraft={setAutoDraft}
          writerBusy={writerBusy}
          writerStatus={writerStatus}
          setWriterStatus={setWriterStatus}
          writerIdea={writerIdea}
          setWriterIdea={setWriterIdea}
          writerIdeaMode={writerIdeaMode}
          lastPlayerCheck={lastPlayerCheck}
          gmInputDirtyRef={gmInputDirtyRef}
          stopStoryWriter={stopStoryWriter}
          runStoryWriter={runStoryWriter}
          handleGmSubmit={handleGmSubmit}
          handleGmRollCheck={handleGmRollCheck}
          handleStop={handleStop}
          gmCoachNote={gmCoachNote}
          onDismissCoachNote={() => setGmCoachNote(null)} />
  </Suspense>

            ) : (
            <>
            <MemoryRadar
              state={state}
              onToggleMute={(id) => dispatch('TOGGLE_MEMORY_RADAR_MUTE', id)}
            />
            <CommandInput
              onCommand={handleCommand}
              onUndo={handleUndo}
              canUndo={(state.undoStack?.length || 0) > 0 || (state.patchTimeline?.length || 0) > 0}
              onEditRegenerate={handleEditRegenerate}
              editAction={editAction}
              restoreCommand={restoreCommand}
              lastActionText={lastActionText}
              disabled={state.loading}
              onStop={handleStop}
              isLoading={state.loading}
              stagedChoice={stagedChoice}
              setStagedChoice={setStagedChoice}
              stagedSkill={stagedSkill}
              setStagedSkill={setStagedSkill}
              clearStaged={clearStaged}
              skillsEditMode={skillsEditMode}
              onToggleSkillsEdit={onToggleSkillsEdit}
            />
            </>
            )}
          </main>

          <aside className="mmo-map-pane" aria-label="Living World Atlas">
            <ContextMap onPaintWorldMap={images.paintWorldMap} />
          </aside>
        </div>
      </div>

      <GameOverlays
        state={state}
        dispatch={dispatch}
        panels={panels}
        images={images}
        handleCommand={handleCommand}
        handleSave={handleSave}
        handleLoad={handleLoad}
      />

    </>
  );
}
