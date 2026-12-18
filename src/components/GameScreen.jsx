import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { useGame } from '../context/GameContext';
import StoryBar from './StoryBar';
import { createNarrationStream } from '../services/narration-stream';
import NarrativeDisplay from './NarrativeDisplay';
import CommandInput from './CommandInput';
import UnifiedDrawer from './UnifiedDrawer';
import ShopPanel from './ShopPanel';
import HudCorner from './HudCorner';
import ContextViewer from './ContextViewer';
import TutorialOverlay from './TutorialOverlay';
import HintPanel from './HintPanel';
import OraclePanel from './OraclePanel';
import DeathSaves from './DeathSaves';
import RestModal from './RestModal';
import MmoSidebar from './MmoSidebar';
import ContextMap from './ContextMap';
import ActionChoices from './ActionChoices';
import CombatBanner from './CombatBanner';
import {
  SaveLoadModal,
  HelpModal,
  MapModal,
  AchievementsModal,
  GalleryModal,
  PortraitModal,
} from './GameModals';
import { useImageOrchestrator } from '../hooks/useImageOrchestrator';
import {
  narrate,
  narrateStream,
  Oracle,
  stripNarrativeArtifacts,
} from '../services/ai';
import { parseDiceCommand, rollSkillCheck, rollSavingThrow, rollExpression, describeCheck } from '../services/dice-engine';
import { generateLoot, generateCursedItem, identifyItem, lootLabel, generateItem as generateRandomItem } from '../services/item-generator';
import { castSpell, canCastSpell } from '../services/spellbook';
import { activeCurses, canUnequipItem } from '../services/curses';
import { setAmbient, resolveAutoAmbient } from '../services/ambient';
import { effectiveCharacter, skillBonus, saveBonus } from '../services/equipment';
import { CONTENT_COUNTS, getContentLibrary, getRandomPlace } from '../services/content';
import { checkRestSafety, ACHIEVEMENTS, checkHoliday, getCraftableRecipes } from '../services/systems';
import { getSpellSlotsForLevel } from '../services/class-spells';
import { startingSpells } from '../engine/hero';
import { buildPurchasedItem, generateShop, getBuyPrice, getSellPrice, canAfford } from '../services/economy';
import { getSpeciesAttitudeMarketMultiplier, getZoneMarketMultiplier } from '../services/salvage-forge';
import { fallbackActionChoices } from '../services/action-choices';
import { buildActionSpec } from '../services/action-spec';
import { createSocialDuel, resolveSocialExchange, SOCIAL_MOVES, getPracticeAffordances } from '../services/social-duel';
import { createSeededRng } from '../services/prng';
import { applyStatePatch } from '../services/patch-undo';
import { Store } from '../services/storage';
import { getStories } from '../data/gameData';
import {
  prepareTurnDraft,
  commitTurnDraft,
  claimEligibleReward,
  buildLocalFallbackReply,
  buildSpellPreEvents,
} from '../engine/turn-engine';
import {
  buildDockClerkOpeningReply,
  resolveDockClerkGuidedTurn,
  createHaldenSocialDuel,
} from '../engine/dock-clerk-adventure';

const HubBoardModal = lazy(() => import('./HubBoardModal'));

const PANEL_ALIAS = {
  character: 'hero',
  spells: 'hero',
  inventory: 'pack',
  quests: 'chronicle',
  codex: 'chronicle',
  hero: 'hero',
  pack: 'pack',
  chronicle: 'chronicle',
  camp: 'camp',
};

export default function GameScreen() {
  const { state, dispatch } = useGame();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('hero');
  const [stream] = useState(createNarrationStream);
  const [layout, setLayout] = useState('auto');
  const gridRef = useRef(null);
  const [editAction, setEditAction] = useState(null);
  const [restoreCommand, setRestoreCommand] = useState(null);
  const [lastActionText, setLastActionText] = useState('');
  const [showHints, setShowHints] = useState(false);
  const [showOracle, setShowOracle] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [showHubBoard, setShowHubBoard] = useState(false);
  const [bargainArmed, setBargainArmed] = useState(false);
  const bargainArmedRef = useRef(false);
  const [rollDetails, setRollDetails] = useState(null);
  const [shopPanel, setShopPanel] = useState(null);
  const [turnNotice, setTurnNotice] = useState(null);
  const [duelDramaBoost, setDuelDramaBoost] = useState(false);
  const [viewingHistoricalPage, setViewingHistoricalPage] = useState(false);
  const viewingHistoricalPageRef = useRef(false);
  const [jumpToLatestSignal, setJumpToLatestSignal] = useState(0);

  const initialNarrationDone = useRef(false);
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

  const images = useImageOrchestrator({
    state,
    dispatch,
    stateRef,
    turnGenerationRef,
    saveGenerationRef,
  });

  const openPanel = useCallback((tab) => {
    setDrawerTab(PANEL_ALIAS[tab] || 'hero');
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const checkAchievement = useCallback((id) => {
    const ach = ACHIEVEMENTS[id];
    if (ach) {
      dispatch('UNLOCK_ACHIEVEMENT', ach);
      setTimeout(() => dispatch('SET_TOAST', null), 2400);
    }
  }, [dispatch]);

  const checkCodexMilestone = useCallback((codex) => {
    const c = codex || stateRef.current.codex || {};
    const total = (c.npcs?.length || 0) + (c.locations?.length || 0) + (c.factions?.length || 0) + (c.terms?.length || 0);
    if (total >= 20) checkAchievement('lorekeeper');
  }, [checkAchievement]);

  const pushRoll = useCallback((roll, label) => {
    const entry = {
      ...roll,
      label: label || roll.label || roll.kind || 'roll',
      at: new Date().toISOString(),
      detail: roll.detail || describeCheck(roll),
    };
    dispatch('ADD_DICE_ROLL', entry);
    dispatch('ADD_SYSTEM', { text: `🎲 ${entry.detail}` });
    setRollDetails({
      check: entry.label,
      roll: entry.natural ?? entry.total,
      modifier: entry.modifier ?? 0,
      dc: entry.dc,
      result: entry.success === true ? 'success' : entry.success === false ? 'failure' : '',
    });
    setTimeout(() => setRollDetails(null), 8000);
    return entry;
  }, [dispatch]);

  // Atomically commit a validated reply against its isolated turn draft (§2A)
  const finalizeDraft = useCallback((draft, rawReply, generation, { isOpening = false } = {}) => {
    const result = commitTurnDraft({ draft, rawReply, options: { isOpening } });
    activeDraftRef.current = null;
    inFlightRef.current = false;
    stream.publish('');
    setTurnNotice(null);
    bargainArmedRef.current = false;
    setBargainArmed(false);

    dispatch('COMMIT_TURN_STATE', { state: { ...result.committedState, loading: false } });
    if (result.rollDetails) {
      setRollDetails(result.rollDetails);
      setTimeout(() => setRollDetails(null), 8000);
    }
    if (result.formChanged && result.committedState.character?.form) {
      dispatch('SET_TOAST', `Form shifted: ${result.committedState.character.form} — repainting portrait`);
      setTimeout(() => dispatch('SET_TOAST', null), 4000);
    }
    for (const achId of (result.unlockedAchievements || [])) {
      checkAchievement(achId);
    }
    checkCodexMilestone(result.committedState.codex);

    if (!isOpening && !result.committedState.guidedMode) {
      try {
        images.autoIllustrate(
          result.cleanProse,
          result.committedState,
          generation,
          result.committedState.character?.form || '',
          {
            locationChanged: result.locationChanged,
            formChanged: result.formChanged,
            clockClimax: result.clockClimax,
            imageTags: result.imageTags,
            imageMode: result.imageMode,
            imageChanged: result.imageChanged,
            imageNegTags: result.imageNegTags,
          },
        );
      } catch { /* ignore */ }
    }
    return result;
  }, [checkAchievement, checkCodexMilestone, dispatch, images, stream]);

  // Run an isolated draft turn against Guided Mode or the hosted GM stream (§2A)
  const runDraftTurn = useCallback(async (draft) => {
    const generation = ++turnGenerationRef.current;
    inFlightRef.current = true;
    activeDraftRef.current = draft;
    setTurnNotice(null);
    stream.publish('');
    dispatch('SET_LOADING', true);

    // Offline-ready Guided Mode resolves cleanly without contacting the LLM
    if (draft.committedState?.guidedMode) {
      const guidedReply = resolveDockClerkGuidedTurn(draft);
      if (generation !== turnGenerationRef.current) return;
      finalizeDraft(draft, guidedReply, generation);
      return;
    }

    let resolveDone;
    const donePromise = new Promise(resolve => { resolveDone = resolve; });

    const request = narrateStream(draft.draftState, draft.command, {
      check: draft.check,
      spellCast: draft.spellCast,
      directorEvent: draft.directorEvent,
      actionSpec: draft.actionSpec,
      preResolvedPlayerHit: draft.preResolvedPlayerHit,
      resolvedEnemyTurn: draft.resolvedEnemyTurn,
      onChunk(_chunk, fullText) {
        if (generation !== turnGenerationRef.current) return;
        stream.publish(stripNarrativeArtifacts(fullText));
      },
      onDone(fullText) {
        if (generation !== turnGenerationRef.current) { resolveDone(); return; }
        streamRef.current = null;
        stream.publish('');
        if (!fullText || !fullText.trim()) {
          inFlightRef.current = false;
          activeDraftRef.current = null;
          dispatch('SET_LOADING', false);
          setTurnNotice({
            kind: 'error',
            text: 'The Game Master returned an empty reply — no state was changed.',
            draft,
          });
          resolveDone();
          return;
        }
        finalizeDraft(draft, fullText, generation);
        resolveDone();
      },
      onError(err) {
        if (generation !== turnGenerationRef.current) { resolveDone(); return; }
        streamRef.current = null;
        stream.publish('');
        inFlightRef.current = false;
        activeDraftRef.current = null;
        dispatch('SET_LOADING', false);
        const msg = err?.message || 'unknown error';
        if (msg.includes('stopped before any response') || msg.includes('stopped by the player')) {
          if (draft?.restoreCommand) {
            setRestoreCommand({ text: draft.restoreCommand, nonce: Date.now() });
          }
          setTurnNotice({
            kind: 'cancelled',
            text: 'Generation stopped — no gold, travel, spell slots, or items were spent.',
          });
        } else if (msg.includes('timed out') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
          setTurnNotice({
            kind: 'error',
            text: 'Connection interrupted. Retry with the same dice or choose a quick local outcome.',
            draft,
          });
        } else {
          setTurnNotice({
            kind: 'error',
            text: `Game Master error: ${msg} — your turn was not spent.`,
            draft,
          });
        }
        resolveDone();
      },
    });

    streamRef.current = request;
    return donePromise;
  }, [dispatch, finalizeDraft, stream]);

  // Reconcile legacy saves and level changes without refilling spent slots.
  useEffect(() => {
    if (!state.gameStarted || !state.character.class) return;
    const slots = getSpellSlotsForLevel(state.character.class, state.level);
    if (Object.keys(slots).some(k => (state.spellSlots?.[k]?.max || 0) !== slots[k].max)) {
      for (const [key, slot] of Object.entries(slots)) {
        slot.used = Math.min(slot.max, state.spellSlots?.[key]?.used || 0);
      }
      dispatch('SET_SPELL_SLOTS', slots);
    }
    if (slots.level1.max && !state.knownSpells.length) {
      startingSpells(state.character.class, state.level).forEach(spell => dispatch('ADD_KNOWN_SPELL', spell));
    }
  }, [dispatch, state.gameStarted, state.character.class, state.level, state.knownSpells.length, state.spellSlots]);

  // Opening narration for a fresh open-world arrival in Aurelia Crossing (or instant Guided Opening)
  useEffect(() => {
    if (initialNarrationDone.current || !state.gameStarted || state.history.length > 0) return;
    initialNarrationDone.current = true;
    const snapshot = stateRef.current;
    const openingGeneration = ++turnGenerationRef.current;
    const openingDraft = {
      draftId: `opening_${Date.now().toString(36)}`,
      campaignId: snapshot.campaignId || snapshot.story?.id || 'default',
      turnNumber: 0,
      rngSeed: snapshot.rngSeed || 1337,
      command: '',
      restoreCommand: '',
      actionSpec: null,
      check: null,
      spellCast: null,
      directorEvent: null,
      preResolvedPlayerHit: null,
      resolvedEnemyTurn: null,
      tookEnemyDamage: false,
      hazardTriggered: false,
      locationChanged: false,
      clockClimax: false,
      skipStateUpdates: false,
      committedState: snapshot,
      draftState: snapshot,
      preEvents: [],
    };

    if (snapshot.guidedMode) {
      const guidedOpening = buildDockClerkOpeningReply(snapshot.character);
      finalizeDraft(openingDraft, guidedOpening, openingGeneration, { isOpening: true });
      return;
    }

    inFlightRef.current = true;
    (async () => {
      dispatch('SET_LOADING', true);
      try {
        if (openingGeneration !== turnGenerationRef.current) return;
        const openingRequest = new AbortController();
        streamRef.current = openingRequest;
        const text = await narrate(
          snapshot,
          'Open the adventure in Aurelia Crossing (the lively isekai adventurer hub) with an immediate sensory scene, an intriguing chance hook or guild rumor, and three concrete forward choices.',
          { signal: openingRequest.signal },
        );
        if (openingGeneration !== turnGenerationRef.current) return;
        finalizeDraft(openingDraft, text, openingGeneration, { isOpening: true });
      } catch (error) {
        if (openingGeneration !== turnGenerationRef.current) return;
        openingDraft.draftState = { ...openingDraft.draftState, guidedMode: true };
        openingDraft.committedState = openingDraft.draftState;
        const offlineOpening = buildDockClerkOpeningReply(snapshot.character);
        finalizeDraft(openingDraft, offlineOpening, openingGeneration, { isOpening: true });
        setTurnNotice({
          kind: 'info',
          text: `${error.message || 'Narrator unavailable.'} The guided mystery is ready offline.`,
        });
      } finally {
        if (openingGeneration === turnGenerationRef.current) {
          streamRef.current = null;
          inFlightRef.current = false;
          dispatch('SET_LOADING', false);
        }
      }
    })();
  }, [dispatch, finalizeDraft, state.gameStarted, state.history.length]);

  useEffect(() => {
    const mode = state.ambientSound || 'none';
    if (mode === 'auto') {
      setAmbient(resolveAutoAmbient(state.locationEnvironment || 'town', state.weather || 'clear'));
    } else {
      setAmbient(mode);
    }
  }, [state.ambientSound, state.locationEnvironment, state.weather]);

  // Debounced autosave + unload flush (reads committed state ONLY — never in-flight drafts)
  useEffect(() => {
    if (regeneratingRef.current || state.loading || state.screen !== 'game' || state.history.length === 0) return;
    const timer = setTimeout(() => {
      try {
        Store.save(state.username, 'auto', state);
        saveErrorRef.current = false;
      } catch (err) {
        if (!saveErrorRef.current) {
          saveErrorRef.current = true;
          dispatch('SET_TOAST', `Autosave failed: ${err?.message || 'storage unavailable'}`);
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
        }
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [state, dispatch]);

  useEffect(() => {
    const flush = () => {
      const current = stateRef.current;
      if (current?.screen === 'game' && current.history?.length > 0 && !current.loading) {
        try { Store.save(current.username, 'auto', current); } catch { /* ignore */ }
      }
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, []);

  // Discovery achievements & holiday check
  useEffect(() => {
    for (const node of Object.values(state.worldGraph?.nodes || {})) {
      if (node?.name && node.status === 'charted') locationsDiscoveredRef.current.add(node.name);
    }
    for (const loc of (state.codex?.locations || [])) {
      const node = state.worldGraph?.nodes?.[loc?.name];
      if (loc?.name && (!node || node.status === 'charted')) locationsDiscoveredRef.current.add(loc.name);
    }
    if (state.currentLocation && state.currentLocation !== 'Unknown') {
      locationsDiscoveredRef.current.add(state.currentLocation);
      if (locationsDiscoveredRef.current.size >= 5) checkAchievement('wanderer');
      if (locationsDiscoveredRef.current.size >= 10) checkAchievement('explorer');
    }
  }, [state.currentLocation, state.worldGraph?.nodes, state.codex?.locations, checkAchievement]);

  useEffect(() => {
    const day = state.day || 1;
    if (day <= 1) {
      prevDayRef.current = day;
      return;
    }
    if (day > prevDayRef.current) {
      prevDayRef.current = day;
      if (state.flags?.factions_ticked_day !== day) {
        dispatch('ADVANCE_FACTIONS_DAY');
      }
    } else if (day < prevDayRef.current) {
      prevDayRef.current = day;
    }
    const holiday = checkHoliday(state.calendar?.month, state.calendar?.day);
    if (holiday && state.calendar?.holiday !== holiday) {
      dispatch('SET_CALENDAR_HOLIDAY', holiday);
      dispatch('ADD_SYSTEM', { text: `Festival day: ${holiday}` });
    }
  }, [dispatch, state.day, state.flags?.factions_ticked_day, state.calendar?.month, state.calendar?.day, state.calendar?.holiday]);

  useEffect(() => {
    const onStateRestored = (e) => {
      turnGenerationRef.current += 1;
      saveGenerationRef.current += 1;
      inFlightRef.current = false;
      activeDraftRef.current = null;
      setTurnNotice(null);
      stream.publish('');
      images.resetForLoad();
      if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
      locationsDiscoveredRef.current = new Set();
      prevDayRef.current = e.detail?.day || 1;
      bargainArmedRef.current = false;
      setBargainArmed(false);
    };
    window.addEventListener('arcane-state-restored', onStateRestored);
    return () => window.removeEventListener('arcane-state-restored', onStateRestored);
  }, [images, stream]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handle = (e) => {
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
        if (typing) e.target.blur();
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
          window.dispatchEvent(new CustomEvent('arcane-command', {
            detail: {
              command: chosen.command,
              actionId: chosen.id,
              actionSpec: chosen,
              bargain: bargainArmedRef.current,
            },
          }));
        }
        return;
      }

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
      if (e.key === '?') {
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
  }, [state.activeModal, dispatch, drawerOpen, drawerTab, closeDrawer, openPanel, showHints, showOracle, showContext, showHubBoard, shopPanel]);

  // Stop discards the active draft completely, keeps committed state untouched, and restores the command (§2A)
  const handleStop = useCallback(() => {
    if (!streamRef.current && !inFlightRef.current && !stateRef.current?.loading) return;
    const cancelledDraft = activeDraftRef.current;
    turnGenerationRef.current += 1;
    inFlightRef.current = false;
    activeDraftRef.current = null;
    if (streamRef.current) {
      streamRef.current.abort();
      streamRef.current = null;
    }
    stream.publish('');
    dispatch('SET_LOADING', false);
    if (cancelledDraft?.restoreCommand) {
      setRestoreCommand({ text: cancelledDraft.restoreCommand, nonce: Date.now() });
    }
    setTurnNotice({
      kind: 'cancelled',
      text: 'Generation stopped — no gold, travel, spell slots, or items were spent.',
    });
  }, [dispatch, stream]);

  const handleSpellCast = useCallback(async (spellName, rawCmd, castLevel = null) => {
    const current = stateRef.current;
    const built = buildSpellPreEvents(current, spellName, castLevel, { castSpell, canCastSpell });
    if (!built.ok) {
      setTurnNotice({ kind: 'info', text: built.reason });
      return;
    }
    const prepared = prepareTurnDraft({
      committedState: current,
      command: rawCmd || built.actionCommand,
      options: {
        preEvents: built.preEvents,
        actionDisplay: built.actionDisplay,
        restoreCommand: rawCmd || built.actionCommand,
        spellCast: built.spellCast,
        skipChecks: true,
        skipTravel: true,
        skipStateUpdates: built.skipStateUpdates,
      },
    });
    if (!prepared.ok) {
      setTurnNotice({ kind: 'info', text: prepared.reason || 'Unable to prepare spell turn.' });
      return;
    }
    await runDraftTurn(prepared.draft);
  }, [runDraftTurn]);

  const handleItemUse = useCallback(async (itemId) => {
    const current = stateRef.current;
    if (current.loading) {
      setTurnNotice({ kind: 'info', text: 'The Game Master is still writing. Wait a moment.' });
      return;
    }
    const item = [...current.inventory, ...Object.values(current.equipment || {})].find(it => it?.id === itemId);
    if (!item) return;
    if (item.requiresAttunement && !current.attunedItems.includes(item.id)) {
      setTurnNotice({ kind: 'info', text: `${item.name} requires attunement first.` });
      return;
    }
    const healEffect = item.effects?.find(e => e.kind === 'healing');
    if (healEffect || item.stats?.healing) {
      const wasDown = (current.character?.hp || 0) <= 0;
      const healing = healEffect
        ? rollExpression(healEffect.dice, createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 127)).total
        : item.stats.healing;
      const hp = Math.min(current.character.maxHp, Math.max(0, current.character.hp) + healing);
      const consumed = item.type === 'consumable' || item.category === 'potion';
      if (wasDown) {
        dispatch('UPDATE_CHARACTER', { hp });
        if (hp > 0) dispatch('REMOVE_CONDITION', 'unconscious');
        if (consumed) dispatch('REMOVE_ITEM', item.id);
        dispatch('ADD_SYSTEM', { text: `Used ${item.name} (+${healing} HP → ${hp}/${current.character.maxHp}).` });
        return;
      }
      const preEvents = [
        { type: 'UPDATE_CHARACTER', payload: { hp } },
        ...(consumed ? [{ type: 'REMOVE_ITEM', payload: item.id }] : []),
        { type: 'ADD_SYSTEM', payload: { text: `Used ${item.name} (+${healing} HP → ${hp}/${current.character.maxHp}).` } },
      ];
      const prepared = prepareTurnDraft({
        committedState: current,
        command: `use ${item.name}`,
        options: {
          preEvents,
          actionDisplay: `Use ${item.name}`,
          restoreCommand: `use ${item.name}`,
          skipChecks: true,
          skipTravel: true,
          skipStateUpdates: true,
        },
      });
      if (prepared.ok) await runDraftTurn(prepared.draft);
      return;
    }
    const prepared = prepareTurnDraft({
      committedState: current,
      command: `use ${item.name}`,
      options: { actionDisplay: `Use ${item.name}`, restoreCommand: `use ${item.name}` },
    });
    if (prepared.ok) await runDraftTurn(prepared.draft);
  }, [dispatch, runDraftTurn]);

  const handleCommand = useCallback(async (rawInput, cmdOptions = {}) => {
    const cmd = String(rawInput || '').replace(/^\//, '').trim();
    if (!cmd) return;
    const current = stateRef.current;
    if (current.loading) {
      setTurnNotice({ kind: 'info', text: 'The Game Master is still writing. Wait a moment.' });
      return;
    }
    setTurnNotice(null);
    if (/^(?:(?:open|show|check|inspect|view)(?: me)? (?:my |the )?)?(?:inventory|pack|equipment|gear)[.?]?$|^what am i carrying\??$/i.test(cmd)) {
      openPanel('pack');
      return;
    }
    setLastActionText(cmd);
    const cmdLower = cmd.toLowerCase();

    // Closed loot loophole (§2C): plain `loot` / `roll loot` claims ONLY eligible unclaimed rewards
    const lootMatch = cmd.match(/^roll\s+(item|treasure|loot|curse|trinket)(?:\s+(common|uncommon|rare|very rare|legendary))?$/i);
    if (lootMatch || cmdLower === 'loot') {
      const claim = claimEligibleReward(current);
      if (claim.ok) {
        dispatch('COMMIT_TURN_STATE', { state: claim.state });
        setTurnNotice({ kind: 'info', text: claim.summary });
      } else {
        setTurnNotice({ kind: 'info', text: claim.reason });
      }
      return;
    }

    // Explicit debug/sandbox item generator kept clearly separate from gameplay loot
    const sandboxMatch = cmd.match(/^sandbox\s+(item|treasure|loot|curse|trinket)(?:\s+(common|uncommon|rare|very rare|legendary))?$/i);
    if (sandboxMatch) {
      const kind = sandboxMatch[1].toLowerCase();
      const rarity = sandboxMatch[2]?.toLowerCase();
      const cmdRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 137 + (current.diceHistory?.length || 0) * 19 + cmd.length);
      if (kind === 'loot' || kind === 'treasure') {
        const loot = generateLoot({ level: current.level, rarity, random: cmdRand });
        loot.items.forEach(item => dispatch('ADD_ITEM', item));
        if (loot.gold) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
        pushRoll({ label: 'Sandbox Treasure', kind: 'loot', total: loot.gold, detail: `[Sandbox] ${loot.items.map(i => lootLabel(i)).join(', ') || 'none'}${loot.gold ? ` + ${loot.gold} gold` : ''}` }, 'Sandbox Treasure');
      } else {
        const item = kind === 'curse'
          ? generateCursedItem({ level: current.level, rarity, identified: false, random: cmdRand })
          : generateRandomItem({ level: current.level, rarity, random: cmdRand });
        dispatch('ADD_ITEM', { ...item, identified: false });
        pushRoll({ label: 'Sandbox Item', kind: 'item', total: 0, detail: '[Sandbox] Spawned an unidentified item.' }, 'Sandbox Item');
      }
      return;
    }

    // Practice Dice & Skills (never consumes a turn)
    const parsedDice = parseDiceCommand(cmd);
    if (parsedDice) {
      const diceRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 137 + (current.diceHistory?.length || 0) * 19 + cmd.length);
      if (parsedDice.type === 'expression') {
        const roll = rollExpression(parsedDice.expression, diceRand);
        pushRoll({ ...roll, label: `Roll ${roll.expression}`, kind: 'expression', detail: `${roll.expression} = ${roll.total}` }, `Roll ${roll.expression}`);
      } else if (parsedDice.type === 'skill') {
        const roll = rollSkillCheck({
          character: effectiveCharacter(current), skill: parsedDice.skill, dc: 15, mode: parsedDice.mode,
          bonus: skillBonus(current, parsedDice.skill), proficiencyBonus: current.proficiencyBonus,
          skillProficiencies: current.skillProficiencies, skillExpertise: current.skillExpertise,
          random: diceRand,
        });
        pushRoll(roll, `${roll.label} check (practice)`);
      } else if (parsedDice.type === 'save') {
        const roll = rollSavingThrow({
          character: effectiveCharacter(current), ability: parsedDice.ability, dc: 15, mode: parsedDice.mode,
          bonus: saveBonus(current), proficiencyBonus: current.proficiencyBonus, saveProficiencies: current.saveProficiencies,
          random: diceRand,
        });
        pushRoll(roll, `${roll.label} (practice)`);
      }
      return;
    }

    // Item management shortcuts (identify / attune / unattune)
    const findItem = (name) => {
      const needle = String(name || '').toLowerCase();
      return [...current.inventory, ...Object.values(current.equipment || {})].find(it => it?.name?.toLowerCase().includes(needle));
    };
    const idMatch = cmd.match(/^identify\s+(.+)$/i);
    if (idMatch) {
      const item = findItem(idMatch[1]);
      if (!item) dispatch('ADD_SYSTEM', { text: `You don't have "${idMatch[1]}".` });
      else {
        dispatch('UPDATE_ITEM', identifyItem(item));
        dispatch('ADD_SYSTEM', { text: `${item.name}: ${item.description || item.rarity}${item.curse ? ` Warning: ${item.warning}` : ''}` });
      }
      return;
    }
    const attuneMatch = cmd.match(/^(un)?attune\s+(.+)$/i);
    if (attuneMatch) {
      const un = Boolean(attuneMatch[1]);
      const item = findItem(attuneMatch[2]);
      if (!item) dispatch('ADD_SYSTEM', { text: `You don't have "${attuneMatch[2]}".` });
      else if (un) {
        if (!canUnequipItem(current, item)) dispatch('ADD_SYSTEM', { text: `${item.name} will not release you while cursed.` });
        else { dispatch('UNATTUNE_ITEM', { itemId: item.id }); dispatch('ADD_SYSTEM', { text: `Unattuned from ${item.name}.` }); }
      } else if (!item.requiresAttunement) dispatch('ADD_SYSTEM', { text: `${item.name} does not require attunement.` });
      else if (current.attunedItems.length >= 3) dispatch('ADD_SYSTEM', { text: 'Already attuned to 3 items.' });
      else { dispatch('ATTUNE_ITEM', { itemId: item.id }); dispatch('ADD_SYSTEM', { text: `Attuned to ${item.name}.` }); }
      return;
    }

    if (cmdLower === 'remove curse') {
      const curse = activeCurses(current)[0];
      if (!curse) { dispatch('ADD_SYSTEM', { text: 'There is no curse to remove.' }); return; }
      if (canCastSpell(current, 'Remove Curse').ok) { await handleSpellCast('Remove Curse', cmd); return; }
      if ((current.resources?.gold || 0) < 50) { dispatch('ADD_SYSTEM', { text: `A temple rite costs 50 gold (you have ${current.resources?.gold || 0}).` }); return; }
      const prepared = prepareTurnDraft({
        committedState: current,
        command: 'remove curse',
        options: {
          preEvents: [
            { type: 'ADJUST_RESOURCE', payload: { resource: 'gold', delta: -50 } },
            { type: 'REMOVE_CURSE', payload: curse.id },
            { type: 'ADD_SYSTEM', payload: { text: `Temple rite (50 gold): ${curse.name} is broken.` } },
          ],
          actionDisplay: 'remove curse',
          restoreCommand: 'remove curse',
          spellCast: { summary: `Broke curse ${curse.name}.` },
          skipChecks: true,
          skipTravel: true,
          skipStateUpdates: true,
        },
      });
      if (prepared.ok) await runDraftTurn(prepared.draft);
      return;
    }

    // Oracle with 2.5s identical-question repeat guard
    if (cmdLower.startsWith('oracle ') || cmdLower.startsWith('ask ')) {
      const question = cmd.replace(/^(oracle|ask)\s+/i, '');
      const lMatch = question.match(/\b(certain|very likely|likely|even|unlikely|very unlikely|impossible)\b/i);
      const likelihood = lMatch ? lMatch[1].toLowerCase() : 'even';
      const cleanQuestion = question.replace(/\b(certain|very likely|likely|even|unlikely|very unlikely|impossible)\b/i, '').trim();
      const now = Date.now();
      if (oracleRequestRef.current.question === cleanQuestion && now - oracleRequestRef.current.at < 2500) return;
      oracleRequestRef.current = { question: cleanQuestion, at: now };
      const oracleRand = createSeededRng((current.rngSeed || 1337) + (current.oracleHistory?.length || 0) * 37 + cleanQuestion.length);
      const res = Oracle.ask(likelihood, oracleRand);
      dispatch('ADD_ORACLE_ENTRY', { question: cleanQuestion, answer: res.answer, roll: res.roll, twist: res.twist });
      dispatch('ADD_SYSTEM', { text: `Oracle: "${cleanQuestion}" — ${res.formatted} (d20: ${res.naturalRoll}) [${likelihood}]` });
      return;
    }

    // Shop, Rest, Duel, Craft, Goals, Content, Place, Mood, Frame, Hint
    if (cmdLower === 'shop' || cmdLower.startsWith('shop ') || /^(visit|browse)\s+shop/i.test(cmdLower)) {
      const req = cmdLower.replace(/^(visit|browse)\s+/, '').replace(/^shop\s*/, '').trim();
      const aliases = { weapons: 'blacksmith', smith: 'blacksmith', blacksmith: 'blacksmith', armor: 'armorer', armorer: 'armorer', potions: 'apothecary', apothecary: 'apothecary', temple: 'temple', magic: 'magic_shop', tavern: 'tavern', general: 'general_store', tech: 'cyber_clinic', cyber: 'cyber_clinic', clinic: 'cyber_clinic' };
      const shopType = req ? (aliases[req] || 'general_store') : (current.locationEnvironment === 'scifi' ? 'cyber_clinic' : current.locationEnvironment === 'town' ? 'general_store' : 'tavern');
      const shopRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 43 + String(shopType || '').length);
      const shop = generateShop(current.currentLocation, shopType || 'general_store', shopRand);
      const zoneMult = getZoneMarketMultiplier(current.zoneStates?.[current.currentLocation]);
      const nodeAttitude = current.worldGraph?.nodes?.[current.currentLocation]?.speciesAttitude || '';
      const speciesMult = getSpeciesAttitudeMarketMultiplier(nodeAttitude, current.character);
      const totalMarketMult = zoneMult * speciesMult;
      if (totalMarketMult !== 1.0) {
        shop.regionalMultiplier = Math.round((shop.regionalMultiplier * totalMarketMult) * 100) / 100;
      }
      const chaMod = Math.floor(((current.character.stats?.cha || 10) - 10) / 2);
      setShopPanel({ shop, chaMod });
      dispatch('ADD_SYSTEM', { text: `Browsing ${shop.shopkeeper.name}'s ${shop.typeName}…` });
      return;
    }
    if (cmdLower.startsWith('buy ') && shopPanel) {
      const name = cmd.slice(4).trim();
      const item = (shopPanel.shop.items || []).find(i => i.name.toLowerCase() === name.toLowerCase());
      if (!item) { dispatch('ADD_SYSTEM', { text: `${shopPanel.shop.shopkeeper.name} doesn't stock "${name}".` }); return; }
      const price = getBuyPrice(item.key, shopPanel.shop, shopPanel.chaMod);
      if (price === null || !canAfford(current.resources?.gold || 0, price)) { dispatch('ADD_SYSTEM', { text: `Cannot afford ${item.name}.` }); return; }
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -Math.ceil(price) });
      dispatch('ADD_ITEM', buildPurchasedItem(item));
      dispatch('ADD_SYSTEM', { text: `Bought ${item.name} for ${Math.ceil(price)} gp.` });
      return;
    }
    if (cmdLower.startsWith('sell ') && shopPanel) {
      const name = cmd.slice(5).trim();
      const idx = current.inventory.findIndex(i => i.name.toLowerCase() === name.toLowerCase());
      if (idx < 0) { dispatch('ADD_SYSTEM', { text: `You don't have "${name}".` }); return; }
      const item = current.inventory[idx];
      if (item.identified === false) { dispatch('ADD_SYSTEM', { text: 'Identify this item before selling it.' }); return; }
      const price = Math.max(1, Math.floor(getSellPrice(item.key || '') ?? ((item.value || 10) * 0.5)));
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: price });
      if (item.id) dispatch('REMOVE_ITEM', item.id);
      dispatch('ADD_SYSTEM', { text: `Sold ${item.name} for ${price} gp.` });
      return;
    }
    if (/^(rest|long rest|make camp|sleep|camp until morning|sleep until morning|wait until morning|camp for the night|make camp for the night|spend the night|turn in for the night)$/.test(cmdLower)) {
      const safety = checkRestSafety(current.currentLocation, current.weather, current.timeOfDay);
      if (!safety.safe) dispatch('ADD_SYSTEM', { text: 'Camping here carries risk—watch the shadows.' });
      dispatch('SET_MODAL', 'rest');
      return;
    }
    if (cmdLower.startsWith('duel ')) {
      const opponent = cmd.slice(5).trim() || 'Rival Envoy';
      const duel = /halden/i.test(opponent)
        ? createHaldenSocialDuel(current.character)
        : createSocialDuel({
          opponent,
          practice: current.locationEnvironment === 'scifi' ? 'DirectorateAudit' : 'GuildHearing',
          playerStats: current.character?.stats,
          activeForm: current.character?.form,
        });
      dispatch('SET_SOCIAL_DUEL', duel);
      dispatch('ADD_SYSTEM', { text: `🎭 Social Duel opened against ${duel.opponent} (${duel.playerResolve} vs ${duel.npcResolve} Resolve).` });
      return;
    }
    if (cmdLower === 'hint' || cmdLower === 'help me') { setShowHints(true); return; }
    if (cmdLower.startsWith('mood ') || cmdLower.startsWith('tone ')) {
      const mood = cmdLower.replace(/^(mood|tone)\s+/, '').trim();
      if (['epic', 'grim', 'lighthearted', 'tense', 'mysterious', 'heroic'].includes(mood)) {
        dispatch('SET_MOOD', mood);
        dispatch('ADD_SYSTEM', { text: `Narrative mood: ${mood}` });
      }
      return;
    }
    if (cmdLower.startsWith('frame ')) { dispatch('SET_SCENE_FRAME', cmd.slice(6).trim()); dispatch('ADD_SYSTEM', { text: `Scene framed: "${cmd.slice(6).trim()}"` }); return; }
    if (cmdLower.startsWith('goal ')) { const g = cmd.slice(5).trim(); if (g) { dispatch('SET_GOAL', { title: g.slice(0, 80), description: g }); dispatch('ADD_SYSTEM', { text: `Goal set: "${g}"` }); } return; }
    if (cmdLower === 'vow progress' || cmdLower.startsWith('vow progress')) {
      const openVow = (current.vows || []).find(v => !v.completed);
      if (!openVow) { setTurnNotice({ kind: 'info', text: 'No active Vow to advance. Swear one with /vow <pledge>.' }); return; }
      dispatch('ADVANCE_VOW', { id: openVow.id, boxes: 2 });
      dispatch('ADD_SYSTEM', { text: `⚖ Vow advanced: "${openVow.title}" (${Math.min(openVow.max || 10, (openVow.progress || 0) + 2)}/${openVow.max || 10}).` });
      return;
    }
    if (cmdLower.startsWith('vow ')) {
      const pledge = cmd.slice(4).trim();
      if (pledge) {
        const vowId = `vow_${Date.now().toString(36)}`;
        dispatch('ADD_VOW', { id: vowId, title: pledge.slice(0, 90), progress: 0, max: 10 });
        dispatch('ADD_SYSTEM', { text: `⚖ Sworn Vow: "${pledge.slice(0, 90)}" (0/10).` });
      }
      return;
    }
    if (cmdLower.startsWith('craft ')) {
      const craftable = getCraftableRecipes(current.craftingMaterials);
      const recipe = craftable.find(r => r.name.toLowerCase() === cmdLower.slice(6).trim());
      if (recipe) {
        recipe.requires.forEach(mat => { const f = current.craftingMaterials.find(m => m.name.toLowerCase().includes(mat)); if (f) dispatch('REMOVE_CRAFTING_MATERIAL', f.name); });
        dispatch('ADD_ITEM', { ...recipe.produces, id: `craft_${Date.now().toString(36)}`, identified: true });
        dispatch('ADD_SYSTEM', { text: `Crafted ${recipe.produces.name}!` });
      } else {
        dispatch('ADD_SYSTEM', { text: craftable.length ? `Craftable: ${craftable.map(r => r.name).join(', ')}` : 'No craftable materials yet.' });
      }
      return;
    }
    if (cmdLower === 'content' || cmdLower.startsWith('content ')) {
      const parts = cmd.split(/\s+/);
      const cat = (parts[1] || 'places').toLowerCase();
      const results = getContentLibrary(cat, parts.slice(2).join(' '));
      dispatch('ADD_SYSTEM', { text: `Library (${cat}): ${results.length}/${CONTENT_COUNTS[cat] || 0} entries available.` });
      return;
    }
    if (cmdLower === 'place' || cmdLower.startsWith('place ')) {
      const placeRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 67 + cmd.length);
      const place = getRandomPlace(cmd.slice(5).trim() ? { environment: cmd.slice(5).trim().toLowerCase() } : {}, placeRand);
      const prepared = prepareTurnDraft({
        committedState: current,
        command: place.aiPrompt,
        options: {
          preEvents: [{ type: 'SET_LOCATION', payload: { name: place.name, environment: place.environment, summary: place.description } }],
          actionDisplay: `Travel to ${place.name}`,
          restoreCommand: cmd,
          locationChanged: true,
          skipTravel: true,
        },
      });
      if (prepared.ok) await runDraftTurn(prepared.draft);
      return;
    }

    const castMatch = cmdLower.match(/^cast\s+(.+?)(?:\s+at\s+level\s+(\d))?$/i);
    if (castMatch) {
      await handleSpellCast(castMatch[1].trim(), cmd, castMatch[2] ? parseInt(castMatch[2], 10) : null);
      return;
    }

    // All scene-advancing actions prepare an isolated turn draft first (§2A & §2B)
    const bargainNow = Boolean(cmdOptions?.bargain ?? bargainArmedRef.current);
    const prepared = prepareTurnDraft({
      committedState: current,
      command: cmd,
      options: {
        actionId: cmdOptions?.actionId,
        actionSpec: cmdOptions?.actionSpec,
        preEvents: cmdOptions?.preEvents || [],
        bargain: bargainNow,
        retryWhiteCheck: cmdOptions?.retryWhiteCheck,
        restoreCommand: cmd,
      },
    });
    if (!prepared.ok) {
      setTurnNotice({
        kind: 'info',
        text: prepared.reason || 'That suggestion no longer matches the current scene.',
      });
      return;
    }
    await runDraftTurn(prepared.draft);
  }, [dispatch, handleSpellCast, openPanel, pushRoll, runDraftTurn, shopPanel]);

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
  }, [handleCommand, handleItemUse, openPanel, closeDrawer, drawerOpen, drawerTab]);

  const buildRegenBaseState = useCallback((currentState, idx) => {
    const timeline = currentState.patchTimeline || [];
    const lastPatch = timeline[timeline.length - 1];
    if (lastPatch && lastPatch.turn === currentState.turn) {
      const reverted = applyStatePatch(currentState, lastPatch.inverse);
      return {
        ...reverted,
        patchTimeline: timeline.slice(0, -1),
        undoStack: (currentState.undoStack || []).filter(u => (u?.turn ?? 0) < currentState.turn),
        redoStack: [],
        gameStarted: true,
      };
    }
    if ((currentState.undoStack || []).length > 0) {
      const stack = [...currentState.undoStack];
      const snap = stack.pop();
      if ((snap?.turn ?? currentState.turn) < currentState.turn) {
        return {
          ...currentState,
          ...snap,
          undoStack: stack,
          patchTimeline: timeline.filter(p => (p.turn || 0) <= (snap.turn ?? 0)),
          redoStack: [],
          gameStarted: true,
        };
      }
    }
    return {
      ...currentState,
      history: (currentState.history || []).slice(0, idx),
      turn: Math.max(0, (currentState.turn || 0) - 1),
      patchTimeline: timeline.filter(p => (p.turn || 0) < (currentState.turn || 0)),
      redoStack: [],
      gameStarted: true,
    };
  }, []);

  const handleRegenerate = useCallback(async () => {
    if (!lastActionText || state.loading) return;
    const h = state.history;
    let idx = -1;
    for (let i = h.length - 1; i >= 0; i--) { if (h[i].type === 'action') { idx = i; break; } }
    if (idx < 0) return;
    regeneratingRef.current = true;
    const cleanState = buildRegenBaseState(state, idx);
    const prepared = prepareTurnDraft({
      committedState: cleanState,
      command: lastActionText,
      options: { skipDirector: true, restoreCommand: lastActionText },
    });
    try {
      if (prepared.ok) await runDraftTurn(prepared.draft);
    } finally {
      regeneratingRef.current = false;
    }
  }, [lastActionText, state, buildRegenBaseState, runDraftTurn]);

  const handleEditRegenerate = useCallback(async (newCmd) => {
    const trimmed = newCmd.trim();
    if (!trimmed || state.loading) return;
    setLastActionText(trimmed);
    const h = state.history;
    let idx = -1;
    for (let i = h.length - 1; i >= 0; i--) { if (h[i].type === 'action') { idx = i; break; } }
    if (idx < 0) { await handleCommand(trimmed); return; }
    regeneratingRef.current = true;
    const cleanState = buildRegenBaseState(state, idx);
    const prepared = prepareTurnDraft({
      committedState: cleanState,
      command: trimmed,
      options: { restoreCommand: trimmed },
    });
    try {
      if (prepared.ok) await runDraftTurn(prepared.draft);
    } finally {
      regeneratingRef.current = false;
    }
  }, [state, buildRegenBaseState, runDraftTurn, handleCommand]);

  const handleUndo = useCallback(() => {
    if ((state.undoStack?.length || 0) === 0 && (state.patchTimeline?.length || 0) === 0) return;
    dispatch('POP_UNDO_STATE');
    dispatch('SET_TOAST', 'Undid last turn');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [state.undoStack?.length, state.patchTimeline?.length, dispatch]);

  const handleSave = (slot) => {
    try { Store.save(state.username, slot, state); dispatch('SET_TOAST', 'Saved!'); }
    catch (err) { dispatch('SET_TOAST', `Save failed: ${err?.message || 'storage unavailable'}`); }
    setTimeout(() => dispatch('SET_TOAST', null), 2500);
  };

  const handleLoad = async (slot) => {
    const generation = saveGenerationRef.current;
    const data = await Store.loadAsync(state.username, slot);
    if (!data || generation !== saveGenerationRef.current || stateRef.current.activeModal !== 'save') return;
    turnGenerationRef.current += 1;
    saveGenerationRef.current += 1;
    inFlightRef.current = false;
    activeDraftRef.current = null;
    setTurnNotice(null);
    stream.publish('');
    images.resetForLoad();
    if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
    const restored = Store.restore(data, getStories());
    locationsDiscoveredRef.current = new Set();
    prevDayRef.current = restored.day || 1;
    bargainArmedRef.current = false;
    setBargainArmed(false);
    restored.gameStarted = true;
    restored.undoStack = [];
    dispatch('RESTORE_STATE', restored);
    dispatch('SET_MODAL', null);
    dispatch('SET_TOAST', 'Loaded!');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

  useEffect(() => {
    // When the reader and controls share the phone's scroll container, bring
    // the new page back into view after choosing or travelling from the map.
    if (!state.loading && window.matchMedia('(max-width: 760px)').matches && gridRef.current) {
      gridRef.current.scrollTop = 0;
    }
  }, [state.turn, state.loading]);

  const showMap = layout === 'map' || (layout === 'auto' && !state.guidedMode);

  function jumpTo(section) {
    gridRef.current?.querySelector(section)?.scrollIntoView({ block: 'start' });
  }

  return (
    <>
      <div className="game-screen mmo-screen">
        <HudCorner />
        <div ref={gridRef} className={`mmo-grid ${showMap ? 'with-map' : 'book-layout'} ${layout === 'focus' ? 'focus-layout' : ''}`}>
          <nav className="mobile-nav" aria-label="Adventure">
            <button onClick={() => jumpTo('.mmo-chat-pane')}>Story</button>
            <button onClick={() => jumpTo('.action-choices')}>Act</button>
            <button onClick={() => jumpTo('.mmo-sidebar')}>Hero</button>
            <button onClick={() => openPanel('chronicle')}>Journal</button>
            <button onClick={() => jumpTo('.mmo-map-pane')}>Map</button>
            <button onClick={() => dispatch('SET_MODAL', 'save')}>Save</button>
          </nav>
          <MmoSidebar openPanel={openPanel} artStatus={images.artStatus} onCancelArt={images.cancelArt} />

          <main
            className="mmo-chat-pane"
            aria-label="Story chronicle"
            data-time={state.timeOfDay || 'morning'}
            data-weather={state.weather || 'clear'}
            data-region={state.worldGraph?.nodes?.[state.currentLocation]?.regionStyle || 'isekai_hub'}
            data-danger={(state.character?.hp || 0) <= (state.character?.maxHp || 1) * 0.3 ? 'critical' : 'normal'}
          >
            <StoryBar
              layout={layout} setLayout={setLayout} showMap={showMap}
              onBoard={() => setShowHubBoard(true)}
              onOracle={() => setShowOracle(v => !v)}
              onPaint={images.paintCurrentScene}
              onJournal={() => openPanel('chronicle')}
            />

            {turnNotice && (
              <div className={`turn-notice-banner ${turnNotice.kind || 'info'}`} role="status" aria-live="polite">
                <span>{turnNotice.text}</span>
                <div className="turn-notice-actions">
                  {turnNotice.draft && (
                    <>
                      <button
                        type="button"
                        className="btn-tiny"
                        onClick={() => runDraftTurn(turnNotice.draft)}
                      >
                        Retry (Same Dice)
                      </button>
                      <button
                        type="button"
                        className="btn-tiny"
                        onClick={() => {
                          const fallbackReply = buildLocalFallbackReply(turnNotice.draft);
                          finalizeDraft(turnNotice.draft, fallbackReply, ++turnGenerationRef.current);
                        }}
                      >
                        Quick Local Outcome
                      </button>
                    </>
                  )}
                  <button type="button" className="btn-tiny" onClick={() => setTurnNotice(null)}>
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <NarrativeDisplay
              onRegenerateAction={handleRegenerate}
              onEditAction={(text) => setEditAction({ text: text.replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim(), nonce: Date.now() })}
              stream={stream}
              onViewingHistoricalChange={setViewingHistoricalPage}
              jumpToLatestSignal={jumpToLatestSignal}
            />

            <CombatBanner onAction={handleCommand} disabled={state.loading} />

            {state.socialDuel?.active && (
              <div className="social-duel-banner" role="region" aria-label="Social duel">
                <div className="social-duel-head">
                  <strong>🎭 Social Duel vs {state.socialDuel.opponent} · Exchange {state.socialDuel.exchange}/{state.socialDuel.maxExchanges}</strong>
                  <span>You {state.socialDuel.playerResolve}/{state.socialDuel.playerMaxResolve} · Rival {state.socialDuel.npcResolve}/{state.socialDuel.npcMaxResolve} · Drama Tokens {state.dramaTokens ?? 1}</span>
                </div>
                <div className="social-duel-moves">
                  {Object.values(SOCIAL_MOVES).map(mv => (
                    <button
                      key={mv.id}
                      type="button"
                      className="btn-tiny"
                      disabled={state.loading}
                      title={mv.desc}
                      onClick={() => {
                        const chaMod = Math.floor(((state.character?.stats?.cha || 10) - 10) / 2);
                        const dramaBonus = duelDramaBoost && (state.dramaTokens ?? 1) >= 2 ? 5 : 0;
                        if (dramaBonus > 0) {
                          dispatch('ADJUST_DRAMA_TOKENS', -2);
                          setDuelDramaBoost(false);
                        }
                        const duelRand = createSeededRng((state.rngSeed || 1337) + (state.turn || 0) * 163 + (state.socialDuel.exchange || 1) * 17);
                        const opponentName = state.socialDuel.opponent;
                        const nextDuel = resolveSocialExchange(state.socialDuel, mv.id, {
                          playerBonus: chaMod + (state.proficiencyBonus || 2) + dramaBonus,
                          random: duelRand,
                        });
                        dispatch('SET_SOCIAL_DUEL', nextDuel.active ? nextDuel : null);
                        const lastLog = nextDuel.log?.[nextDuel.log.length - 1];
                        if (lastLog?.notes) dispatch('ADD_SYSTEM', { text: `🎭 ${lastLog.notes}${dramaBonus > 0 ? ' (⚡ Drama +5 Inspired)' : ''}` });
                        if (nextDuel.outcome?.summary) {
                          dispatch('ADD_SYSTEM', { text: `🎭 Duel resolved: ${nextDuel.outcome.summary}` });
                          if (nextDuel.outcome.winner === 'player' && /halden/i.test(opponentName || '')) {
                            dispatch('SET_FLAG', { key: 'halden_duel_won', value: true });
                            dispatch('SET_FLAG', { key: 'manifest_access_granted', value: true });
                            dispatch('CLEAR_NPC_REFUSAL', { npc: 'Guard Halden', topic: 'manifest' });
                          }
                        }
                      }}
                    >
                      {mv.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`btn-tiny ${duelDramaBoost ? 'active' : ''}`}
                    disabled={state.loading || (state.dramaTokens ?? 1) < 2}
                    title="Spend 2 Drama Tokens for +5 Inspired bonus on your next Social Duel move"
                    onClick={() => setDuelDramaBoost(v => !v)}
                  >
                    ⚡ {duelDramaBoost ? 'Inspired Armed (+5)' : 'Drama +5 (2)'}
                  </button>
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={() => { setDuelDramaBoost(false); dispatch('SET_SOCIAL_DUEL', null); }}
                  >
                    Yield / Close
                  </button>
                </div>
                <div className="social-duel-affordances">
                  {getPracticeAffordances(state.socialDuel.practice, { has_evidence: Boolean(state.flags?.cylinder_clue_found) }).map(aff => (
                    <button
                      key={aff.label}
                      type="button"
                      className="btn-tiny"
                      disabled={state.loading}
                      onClick={() => handleCommand(aff.command)}
                      title={`Practice affordance (${state.socialDuel.practice})`}
                    >
                      ✦ {aff.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <ActionChoices
              onChoose={handleCommand}
              disabled={state.loading}
              rollDetails={rollDetails}
              bargainArmed={bargainArmed}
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
            />
          </main>

          <aside className="mmo-map-pane" aria-label="Living World Atlas">
            <ContextMap onPaintWorldMap={images.paintWorldMap} />
          </aside>
        </div>
      </div>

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
        <Suspense fallback={null}>
          <HubBoardModal
            onClose={() => setShowHubBoard(false)}
            onSelectContract={(contractCmd, preEvents) => {
              setShowHubBoard(false);
              if (contractCmd) handleCommand(contractCmd, { preEvents: preEvents || [] });
            }}
          />
        </Suspense>
      )}
      {shopPanel && <ShopPanel key={shopPanel.shop.id} initialShop={shopPanel.shop} onClose={() => setShopPanel(null)} />}
      {showHints && <HintPanel state={state} onClose={() => setShowHints(false)} />}
      {showOracle && <OraclePanel onClose={() => setShowOracle(false)} />}

      {state.activeModal === 'save' && <SaveLoadModal onSave={handleSave} onLoad={handleLoad} onClose={() => dispatch('SET_MODAL', null)} />}
      {state.activeModal === 'help' && <HelpModal onClose={() => dispatch('SET_MODAL', null)} />}
      {state.activeModal === 'map' && <MapModal onClose={() => dispatch('SET_MODAL', null)} />}
      {state.activeModal === 'achievements' && <AchievementsModal onClose={() => dispatch('SET_MODAL', null)} />}
      {state.activeModal === 'rest' && <RestModal onClose={() => dispatch('SET_MODAL', null)} />}
      {state.activeModal === 'gallery' && <GalleryModal onClose={() => dispatch('SET_MODAL', null)} onPaintScene={images.paintCurrentScene} />}
      {state.activeModal === 'portrait' && <PortraitModal onClose={() => dispatch('SET_MODAL', null)} onRepaint={images.repaintPortrait} />}

      <DeathSaves />
      {!state.tutorialSeen && <TutorialOverlay onClose={() => dispatch('SET_TUTORIAL_SEEN')} />}
      {state.toast && <div className="toast" role="status" aria-live="polite">{state.toast}</div>}
    </>
  );
}
