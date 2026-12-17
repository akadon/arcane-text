import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { useGame } from '../context/GameContext';
import { reducer } from '../context/reducer';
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
  narrateWithRetry,
  narrateStreamWithRetry,
  generateItem,
  Dice,
  Oracle,
  parseStateBlock,
  stripNarrativeArtifacts,
  getWildSurge,
  getFumbleResult,
} from '../services/ai';
import { inferCheck, parseDiceCommand, rollSkillCheck, rollSavingThrow, rollExpression, rollD20, describeCheck } from '../services/dice-engine';
import { generateLoot, generateCursedItem, identifyItem, lootLabel, generateItem as generateRandomItem } from '../services/item-generator';
import { castSpell, canCastSpell, getSpell } from '../services/spellbook';
import { activeCurses, curseForCheck, resolveDawnCurses, resolveKillCurses, canUnequipItem } from '../services/curses';
import { setAmbient, resolveAutoAmbient } from '../services/ambient';
import { effectiveCharacter, effectiveStats, skillBonus, saveBonus } from '../services/equipment';
import { CONTENT_COUNTS, getContentLibrary, getRandomPlace } from '../services/content';
import { getCachedModelLoaded, getModelLoaded, isAutoUnloadEnabled, preloadModel, supportsModelControl, unloadModel } from '../services/model-control';
import { checkRestSafety, computePassivePerception, ACHIEVEMENTS, checkHoliday, getCraftableRecipes, getSpellSlotsForLevel, getSpellsForClass, getRandomVoice } from '../services/systems';
import { CLASS_SKILLS, CLASS_SAVES, getStartingHP, RACE_SENSES, RACE_LANGUAGES, getProficiencyBonus } from '../services/character-systems';
import { buildPurchasedItem, generateShop, getBuyPrice, getSellPrice, canAfford } from '../services/economy';
import { getZoneMarketMultiplier } from '../services/salvage-forge';
import { detectAcquiredItems, detectUsedItems, detectNpcMentions, detectLocationChange, detectCharacterForm } from '../services/narrative-parser';
import { buildActionChoices, fallbackActionChoices } from '../services/action-choices';
import { buildChronicleMemory, extractEntityContext } from '../services/chronicle-memory';
import { rollDirectorEvent, advanceThreatStage, resolveWorldClockClimax } from '../engine/director';
import { detectFavorChange } from '../services/relationships';
import { scanProseSlop } from '../services/slop-guard';
import { evaluateCompanionGambit } from '../services/companions';
import { getBossVillainAction, getEnemyNextIntent, resolveStrainFallout } from '../services/tactical-open';
import { findTransformationStage } from '../services/transformations';
import { getPointcrawlRoutes, rollOverloadedHazardDie } from '../services/world-graph';
import { createSeededRng } from '../services/prng';
import { applyStatePatch } from '../services/patch-undo';
import { Store } from '../services/storage';
import { getStories } from '../data/gameData';

const HubBoardModal = lazy(() => import('./HubBoardModal'));

const SPELL_VERBS = ['cast', 'spell', 'fireball', 'bolt', 'hex', 'curse', 'bless', 'heal', 'summon', 'enchant', 'teleport', 'arcane', 'divine', 'channel', 'invoke', 'conjure'];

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
  const [streamingText, setStreamingText] = useState('');
  const [editAction, setEditAction] = useState(null);
  const [lastActionText, setLastActionText] = useState('');
  const [modelWaking, setModelWaking] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showOracle, setShowOracle] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [showHubBoard, setShowHubBoard] = useState(false);
  const [bargainArmed, setBargainArmed] = useState(false);
  const bargainArmedRef = useRef(false);
  const [rollDetails, setRollDetails] = useState(null);
  const [shopPanel, setShopPanel] = useState(null);

  const initialNarrationDone = useRef(false);
  const regeneratingRef = useRef(false);
  const streamRef = useRef(null);
  const turnGenerationRef = useRef(0);
  const saveGenerationRef = useRef(0);
  const unloadTimerRef = useRef(null);
  const unloadAttemptsRef = useRef(0);
  const oracleRequestRef = useRef({ question: '', at: 0 });
  const saveErrorRef = useRef(false);
  const locationsDiscoveredRef = useRef(new Set());
  const encounterNpcRef = useRef(new Set());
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
    if (!supportsModelControl()) return;
    getModelLoaded();
  }, []);

  const clearIdleUnload = useCallback(() => {
    if (unloadTimerRef.current) {
      clearTimeout(unloadTimerRef.current);
      unloadTimerRef.current = null;
    }
  }, []);

  const armIdleUnload = useCallback((delay = 120000) => {
    if (!supportsModelControl() || !isAutoUnloadEnabled()) return;
    clearIdleUnload();
    unloadTimerRef.current = setTimeout(() => { unloadModel(); }, delay);
  }, [clearIdleUnload]);

  const scheduleModelUnload = useCallback((delay = 30000) => {
    if (!isAutoUnloadEnabled() || !supportsModelControl()) return;
    clearIdleUnload();
    unloadAttemptsRef.current = 0;
    const attempt = async () => {
      const result = await unloadModel();
      if (result.ok) {
        dispatch('SET_TOAST', 'Qwen unloaded — reading time');
        setTimeout(() => dispatch('SET_TOAST', null), 2500);
        return;
      }
      if (result.status === 'busy' && unloadAttemptsRef.current < 4) {
        unloadAttemptsRef.current += 1;
        unloadTimerRef.current = setTimeout(attempt, 3000);
      }
    };
    unloadTimerRef.current = setTimeout(attempt, delay);
  }, [clearIdleUnload, dispatch]);

  useEffect(() => () => clearIdleUnload(), [clearIdleUnload]);

  const warmModel = useCallback(async ({ announce = false } = {}) => {
    if (!supportsModelControl()) return true;
    let loaded = getCachedModelLoaded();
    if (loaded === null) loaded = await getModelLoaded();
    if (loaded !== false) {
      if (unloadTimerRef.current) armIdleUnload();
      return true;
    }
    clearIdleUnload();
    setModelWaking(true);
    if (announce) dispatch('SET_TOAST', 'Waking the local model…');
    try {
      const result = await preloadModel();
      if (result.ok || result.skipped) {
        if (announce) dispatch('SET_TOAST', null);
        armIdleUnload();
        return true;
      }
      if (announce) {
        dispatch('SET_TOAST', `Model wake: ${result.error || 'busy'}`);
        setTimeout(() => dispatch('SET_TOAST', null), 3000);
      }
      return false;
    } finally {
      setModelWaking(false);
    }
  }, [dispatch, armIdleUnload, clearIdleUnload]);

  const images = useImageOrchestrator({
    state,
    dispatch,
    stateRef,
    turnGenerationRef,
    saveGenerationRef,
    warmModel,
    clearIdleUnload,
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

  const detectSceneType = useCallback((text, cmd) => {
    const combined = `${cmd} ${text}`.toLowerCase();
    if (/\b(attack|strike|slash|stab|ambush|combat|clash|lunges)\b/.test(combined)) return 'combat';
    if (/\b(talk|speak|ask|tell|say|reply|convince|persuade|bargain)\b/.test(combined)) return 'dialogue';
    if (/\b(rest|sleep|camp|meditate|craft|heal|recover)\b/.test(combined)) return 'downtime';
    return 'exploration';
  }, []);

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

  const applyWorldClockTick = useCallback((currentState, clockId, delta = 1, emit = dispatch) => {
    const clock = (currentState.worldClocks || []).find(c => c.id === clockId);
    if (!clock) return false;
    const nextProgress = Math.min(clock.max, (clock.progress || 0) + delta);
    if (nextProgress >= clock.max) {
      const climax = resolveWorldClockClimax(clock);
      emit('REPLACE_WORLD_CLOCK', { id: clock.id, nextClock: climax.nextClock });
      if (climax.revealNode) emit('REVEAL_ATLAS_NODE', { name: climax.revealNode });
      if (climax.storyShift) emit('STORY_SHIFT', climax.storyShift);
      emit('ADD_SYSTEM', { text: `⏳ Clock Climax (${clock.name}): ${climax.climaxText}` });
      return true;
    }
    emit('ADVANCE_WORLD_CLOCK', { id: clockId, delta });
    return false;
  }, [dispatch]);

  const finishOpenCombatVictory = useCallback((currentState, emit = dispatch) => {
    const combat = currentState.combat;
    const totalCr = (combat?.enemies || []).reduce((sum, e) => sum + (e.cr || 1), 0);
    const xpGain = Math.max(25, totalCr * 35);
    const loot = generateLoot({
      level: currentState.level || 1,
      random: createSeededRng((currentState.rngSeed || 1337) + (currentState.turn || 0) * 109 + 3),
    });
    emit('ADD_XP', xpGain);
    emit('ADD_GUILD_POINTS', Math.max(2, totalCr * 2));
    if (loot.gold) emit('ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
    (loot.items || []).forEach(item => emit('ADD_ITEM', item));
    emit('RECORD_CAUSAL_EVENT', {
      subject: currentState.character?.name || 'Hero',
      verb: 'overcame',
      object: (combat?.enemies || []).map(e => e.name).join(', ') || 'hostiles',
      location: currentState.currentLocation || 'Aurelia Crossing',
      turn: currentState.turn || 0,
    });
    emit('ADD_SYSTEM', {
      text: `Encounter overcome! +${xpGain} XP${loot.gold ? `, +${loot.gold} gold` : ''}${loot.items?.length ? `, found ${loot.items.map(i => lootLabel(i)).join(', ')}` : ''}.`,
    });
    const killCurses = resolveKillCurses(currentState, {
      character: effectiveCharacter(currentState),
      proficiencyBonus: currentState.proficiencyBonus,
      saveProficiencies: currentState.saveProficiencies,
      bonus: saveBonus(currentState),
    });
    for (const res of killCurses) {
      if (res.reveal) emit('REVEAL_CURSE', res.curse.id);
      if (res.save) {
        emit('ADD_SYSTEM', { text: `${res.curse.name}: ${describeCheck(res.save)}${res.damage ? ` — ${res.damage} ${res.damageType} damage.` : ''}` });
        if (res.damage > 0) emit('UPDATE_CHARACTER', { hp: Math.max(0, (currentState.character?.hp || 0) - res.damage) });
      }
    }
    emit('END_COMBAT');
    checkAchievement('first_blood');
  }, [dispatch, checkAchievement]);

  const applyThreatProgression = useCallback((currentState, emit = dispatch) => {
    const next = advanceThreatStage(currentState.combat);
    if (!next) return null;
    emit('UPDATE_COMBAT', { threatStage: next.nextStage });
    emit('ADD_SYSTEM', { text: `${currentState.combat.threatTrait.name} (${next.nextStage}/${next.maxStage}): ${next.cue}` });
    let tags = null;
    if (next.form) {
      emit('UPDATE_CHARACTER_FORM', { form: next.form, description: next.appearance || '' });
      const stageMatch = findTransformationStage(next.form);
      if (stageMatch?.tree?.tags) {
        tags = stageMatch.tree.tags;
        emit('UPDATE_CHARACTER_FORM_TAGS', tags);
      }
      emit('SET_TOAST', `Form shifting: ${next.form} — repainting portrait`);
      setTimeout(() => dispatch('SET_TOAST', null), 4200);
    }
    return { nextStage: next.nextStage, form: next.form || '', tags };
  }, [dispatch]);

  const applyStateUpdates = useCallback((updates, currentState, narrativeText = '') => {
    let choicesApplied = false;
    let threatShift = null;
    let nextState = currentState;
    const emit = (type, payload) => {
      dispatch(type, payload);
      nextState = reducer(nextState, { type, payload });
    };
    for (const u of updates) {
      switch (u.type) {
        case 'CHOICES':
          emit('SET_ACTION_CHOICES', buildActionChoices(u.choices, nextState, narrativeText));
          choicesApplied = true;
          break;
        case 'QUEST_UPDATE':
          emit('ADD_QUEST', { title: u.title, status: u.status, objectives: u.detail ? [{ text: u.detail, done: u.status === 'completed' }] : [] });
          if (u.status === 'completed' && (nextState.quests?.completed?.length || 0) >= 5) checkAchievement('savior');
          break;
        case 'FLAG':
          emit('SET_FLAG', { key: u.key, value: u.value });
          if (u.key === 'act_transition') emit('SET_ACT', parseInt(u.value, 10) || 2);
          break;
        case 'SCENE_TYPE':
          emit('SET_SCENE_TYPE', u.value);
          break;
        case 'ACT':
          emit('SET_ACT', u.value);
          break;
        case 'LOCATION': {
          const locSummary = extractEntityContext(narrativeText, u.value, 'Charted during your journey.');
          emit('SET_LOCATION', { name: u.value, summary: locSummary });
          emit('RECORD_CAUSAL_EVENT', {
            subject: nextState.character?.name || 'Hero',
            verb: 'arrived_at',
            object: u.value,
            location: u.value,
            turn: (nextState.turn || 0) + 1,
          });
          if (!(nextState.codex?.locations || []).some(l => l.name?.toLowerCase() === String(u.value).toLowerCase())) {
            emit('ADD_CODEX', { category: 'locations', entry: { name: u.value, description: locSummary } });
          }
          break;
        }
        case 'RUMOR':
          emit('REVEAL_ATLAS_NODE', { name: u.name, summary: u.summary, environment: u.environment });
          emit('ADD_SYSTEM', { text: `Atlas rumor charted: ${u.name}${u.summary ? ` — ${u.summary}` : ''}` });
          break;
        case 'CLOCK_TICK':
          applyWorldClockTick(nextState, u.id, u.delta || 1, emit);
          break;
        case 'ENEMY_DAMAGE': {
          const combat = nextState.combat;
          if (combat?.active) {
            const target = (combat.enemies || []).find(e => !e.defeated && e.hp > 0);
            if (target) {
              const newHp = Math.max(0, target.hp - u.amount);
              const enemies = combat.enemies.map(e => e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e);
              if (enemies.every(e => e.defeated || e.hp <= 0)) {
                finishOpenCombatVictory({ ...nextState, combat: { ...combat, enemies } }, emit);
              } else {
                const nextRound = (combat.round || 1) + 1;
                const nextTarget = enemies.find(e => !e.defeated && e.hp > 0) || target;
                emit('UPDATE_COMBAT', {
                  enemies,
                  round: nextRound,
                  escalation: Math.min(6, (combat.escalation ?? 0) + 1),
                  nextIntent: getEnemyNextIntent(nextTarget, nextRound, combat.threatTrait),
                });
              }
            }
          }
          break;
        }
        case 'STRAIN': {
          const track = u.track || 'body';
          const delta = Number(u.delta) || 1;
          emit('ADJUST_STRAIN', { track, delta });
          const nextStrain = nextState.strain?.[track] || 0;
          const strainRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 89 + nextStrain);
          const fo = resolveStrainFallout(track, nextStrain, strainRand);
          if (fo) {
            emit('ADD_FALLOUT', fo);
            emit('ADJUST_STRAIN', { track, delta: -(fo.strainCleared || 3) });
            emit('ADD_SYSTEM', { text: `Strain Fallout (${fo.tier}): ${fo.name} — ${fo.note}` });
          }
          break;
        }
        case 'SPARK_DELTA':
          emit('ADJUST_SPARK', Number(u.delta) || 1);
          break;
        case 'DREAD_DELTA':
          emit('ADJUST_DREAD', Number(u.delta) || 1);
          break;
        case 'THREAT_STAGE':
          if (nextState.combat?.active) threatShift = applyThreatProgression(nextState, emit);
          break;
        case 'COMBAT_END':
          if (nextState.combat?.active) emit('END_COMBAT');
          break;
        case 'CHARACTER_FORM': {
          const previousForm = nextState.character?.form || '';
          const previousDesc = nextState.character?.formDescription || '';
          const nextForm = u.form !== undefined ? u.form : previousForm;
          const nextDesc = u.description || '';
          const formChanged = nextForm !== previousForm;
          if (formChanged || (nextDesc && nextDesc !== previousDesc)) {
            emit('UPDATE_CHARACTER_FORM', {
              form: nextForm,
              description: formChanged ? nextDesc : (nextDesc || previousDesc),
            });
            const stageMatch = findTransformationStage(nextForm);
            if (!nextForm || /^(human|baseline)$/i.test(String(nextForm).trim())) emit('UPDATE_CHARACTER_FORM_TAGS', []);
            else if (stageMatch?.tree?.tags) emit('UPDATE_CHARACTER_FORM_TAGS', stageMatch.tree.tags);
            if (formChanged) {
              emit('SET_TOAST', nextForm ? `Form changed: ${nextForm} — repainting portrait` : 'Returned to baseline form — repainting portrait');
              setTimeout(() => dispatch('SET_TOAST', null), 4000);
            }
          }
          break;
        }
        case 'NPC':
          emit('ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: u.description } });
          checkCodexMilestone(nextState.codex);
          break;
        case 'ITEM':
          generateItem(nextState, u.description).then(item => {
            if (item) dispatch('ADD_ITEM', { ...item, identified: false });
          });
          break;
        case 'XP':
          emit('ADD_XP', Math.max(1, Number(u.amount) || 0));
          break;
        case 'REPUTATION':
          emit('SET_REPUTATION', { faction: u.faction, delta: u.delta });
          break;
        case 'FACTION':
          emit('SET_FACTION_STANDING', { name: u.name, standing: u.delta || 0 });
          break;
        case 'COMPANION':
          emit('ADD_COMPANION', { name: u.name, bond: u.bond || 0, description: '' });
          emit('ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: `Companion (bond ${u.bond || 0})` } });
          break;
        case 'TIME':
          emit('SET_TIME', u.value);
          break;
        case 'WEATHER':
          emit('SET_WEATHER', u.value);
          break;
        case 'DAY_BREAK': {
          emit('INCREMENT_DAY');
          emit('SET_TIME', 'morning');
          emit('CONSUME_RESOURCES');
          emit('TICK_CONDITIONS');
          emit('ADVANCE_CALENDAR', 1);
          const dawn = resolveDawnCurses(nextState);
          (dawn.revealIds || []).forEach(id => emit('REVEAL_CURSE', id));
          if (dawn.goldLoss) emit('ADJUST_RESOURCE', { resource: 'gold', delta: -dawn.goldLoss });
          if (dawn.hpLoss) emit('UPDATE_CHARACTER', { hp: Math.max(0, (nextState.character?.hp || 0) - dawn.hpLoss) });
          dawn.messages.forEach(message => emit('ADD_SYSTEM', { text: `Curse: ${message}` }));
          break;
        }
        case 'CONDITION':
          if (u.remove) emit('REMOVE_CONDITION', u.name);
          else emit('ADD_CONDITION', { name: u.name, source: u.source || 'world', duration: u.duration || 2 });
          break;
        case 'RESOURCE':
          emit('ADJUST_RESOURCE', { resource: u.name, delta: u.delta });
          break;
        case 'LOOT': {
          const loot = generateLoot({
            level: nextState.level,
            rarity: u.rarity,
            random: createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 113 + (u.gold || 7)),
          });
          for (const item of loot.items) emit('ADD_ITEM', item);
          const gold = u.gold || loot.gold || 0;
          if (gold > 0) emit('ADJUST_RESOURCE', { resource: 'gold', delta: gold });
          emit('ADD_SYSTEM', { text: `Found: ${loot.items.map(i => lootLabel(i)).join(', ') || 'an unidentified item'}${gold ? ` + ${gold} gold` : ''}` });
          break;
        }
        case 'NPC_MEMORY':
          emit('NPC_MEMORY', { name: u.name, text: u.knowledge || '', knowledge: u.knowledge, location: nextState.currentLocation });
          if (u.relationship) emit('UPDATE_NPC_RELATIONSHIP', { name: u.name, delta: u.relationship });
          break;
        case 'PLAYER_CHOICE':
          emit('RECORD_CHOICE', { choice: u.choice, consequence: u.consequence });
          break;
        case 'ROLL':
          setRollDetails(u);
          setTimeout(() => setRollDetails(null), 8000);
          break;
        case 'REST':
          emit('SET_MODAL', 'rest');
          break;
        case 'TWIST':
          emit('ADD_SYSTEM', { text: `Twist: ${u.description}` });
          break;
        case 'ACHIEVEMENT':
          emit('UNLOCK_ACHIEVEMENT', { id: u.id, name: u.name, description: '' });
          setTimeout(() => dispatch('SET_TOAST', null), 2400);
          break;
        case 'CRAFT':
          emit('ADD_CRAFTING_MATERIAL', { name: u.component, description: u.component });
          break;
        case 'LORE_PIECE':
          emit('REVEAL_LORE_PIECE', { id: u.id, text: u.text });
          break;
        case 'LORE_FRAGMENT':
          if (u.id) emit('ADD_LORE_FRAGMENT', { id: u.id, theme: u.theme || 'general', text: u.text || '', pieces: u.pieces || 3 });
          break;
        case 'GOAL_UPDATE':
          if (u.id && u.status) emit('UPDATE_GOAL_STATUS', { id: u.id, status: u.status, resolution: u.resolution || '' });
          break;
        case 'RULE':
          if (u.key && u.rule) emit('SET_RULE', { key: u.key, rule: u.rule });
          break;
        case 'MORALE':
          if (u.name) emit('SET_MORALE', { name: u.name, morale: u.morale ?? 10, disposition: u.disposition || 'neutral' });
          break;
        case 'READY_ACTION':
          if (u.action) emit('SET_READY_ACTION', { action: u.action, trigger: u.trigger || '' });
          break;
        case 'ADD_FEAT':
          if (u.feat) emit('ADD_FEAT', u.feat);
          break;
        case 'ADD_SKILL_PROFICIENCY':
          if (u.skill) emit('ADD_SKILL_PROFICIENCY', u.skill);
          break;
        case 'SET_EXHAUSTION':
          if (Number.isFinite(Number(u.level))) emit('SET_EXHAUSTION', Number(u.level));
          break;
        case 'MOOD':
          if (u.value) emit('SET_MOOD', u.value);
          break;
        case 'GRUDGE':
          if (u.name) emit('RECORD_GRUDGE', u);
          break;
        default:
          break;
      }
    }
    if (!choicesApplied && narrativeText) {
      emit('SET_ACTION_CHOICES', fallbackActionChoices(nextState, narrativeText, nextState.actionChoices || []));
    }
    return { threatShift, nextState };
  }, [dispatch, checkAchievement, checkCodexMilestone, finishOpenCombatVictory, applyThreatProgression, applyWorldClockTick]);

  const parseNarrativeText = useCallback((text, currentState, options = {}) => {
    const acquired = detectAcquiredItems(text, currentState.inventory);
    for (const found of acquired) {
      dispatch('ADD_ITEM', { ...found.item, identified: false });
      dispatch('ADD_SYSTEM', { text: `Acquired: ${lootLabel({ ...found.item, identified: false })}` });
    }
    const used = detectUsedItems(text, currentState.inventory);
    for (const itemName of used) {
      const found = (currentState.inventory || []).find(i => i?.id && i.name?.toLowerCase() === itemName.toLowerCase());
      if (found) dispatch('REMOVE_ITEM', found.id);
    }
    const npcMentions = detectNpcMentions(text, currentState.codex?.npcs || []);
    for (const mention of npcMentions) {
      const existing = (currentState.codex?.npcs || []).find(n => n.name.toLowerCase() === mention.name.toLowerCase());
      if (!existing) {
        const desc = mention.context || extractEntityContext(text, mention.name) || `Met near ${currentState.currentLocation}`;
        dispatch('ADD_CODEX', { category: 'npcs', entry: { name: mention.name, description: desc } });
      }
    }
    if (!options.locationHandled) {
      const newLocation = detectLocationChange(text);
      if (newLocation && newLocation !== currentState.currentLocation && newLocation !== 'Unknown') {
        const locSummary = extractEntityContext(text, newLocation, 'Charted during your travels.');
        dispatch('SET_LOCATION', { name: newLocation, summary: locSummary });
        const exists = (currentState.codex?.locations || []).find(l => l.name.toLowerCase() === newLocation.toLowerCase());
        if (!exists) {
          dispatch('ADD_CODEX', { category: 'locations', entry: { name: newLocation, description: locSummary } });
        }
      }
    }
    const detectedForm = options.formHandled ? null : detectCharacterForm(text, currentState.character?.form);
    if (detectedForm && detectedForm !== currentState.character?.form) {
      dispatch('UPDATE_CHARACTER_FORM', { form: detectedForm, description: '' });
    }
    if (text.length > 100) {
      dispatch('ADD_XP', Math.min(18, Math.floor(text.length / 55) + 2));
    }
    checkCodexMilestone(currentState.codex);
  }, [dispatch, checkCodexMilestone]);

  // Initialize spell slots & core D&D fields on game start
  useEffect(() => {
    if (!state.gameStarted || !state.character.class) return;
    const slots = getSpellSlotsForLevel(state.character.class, state.level);
    const hasSlots = Object.values(slots).some(s => s.max > 0);
    if (!hasSlots) {
      if (state.knownSpells.length > 0) dispatch('CLEAR_KNOWN_SPELLS');
      if ((state.spellSlots?.level1?.max || 0) > 0) dispatch('SET_SPELL_SLOTS', slots);
      return;
    }
    if (Object.keys(slots).some(k => (state.spellSlots?.[k]?.max || 0) !== slots[k].max)) {
      dispatch('SET_SPELL_SLOTS', slots);
    }
    if (state.knownSpells.length === 0) {
      const pool = [...new Set(getSpellsForClass(state.character.class, Math.min(3, state.level)))];
      const picks = [...pool.filter(n => (getSpell(n)?.level ?? 0) === 0).slice(0, 3), ...pool.filter(n => (getSpell(n)?.level ?? 0) > 0).slice(0, 3)];
      picks.forEach(name => {
        const data = getSpell(name);
        dispatch('ADD_KNOWN_SPELL', { name, level: data?.level ?? 0, school: data?.school || 'evocation', prepared: true });
      });
    }
  }, [dispatch, state.gameStarted, state.character.class, state.level, state.knownSpells.length, state.spellSlots]);

  useEffect(() => {
    if (!state.gameStarted || state.skillProficiencies.length > 0) return;
    const { class: charClass, race, stats, hp: curHp } = state.character;
    const classSkills = CLASS_SKILLS[charClass];
    if (classSkills) classSkills.from.slice(0, classSkills.count).forEach(s => dispatch('ADD_SKILL_PROFICIENCY', s));
    (CLASS_SAVES[charClass] || []).forEach(s => dispatch('ADD_SAVE_PROFICIENCY', s));
    const conMod = Math.floor(((stats?.con || 10) - 10) / 2);
    dispatch('SET_HIT_DICE', { current: 1, max: 1 });
    if (curHp === 100) {
      const hp = getStartingHP(charClass, conMod);
      dispatch('UPDATE_CHARACTER', { hp, maxHp: hp });
    }
    dispatch('SET_SENSES', RACE_SENSES[race] || { darkvision: 0, special: null });
    (RACE_LANGUAGES[race] || ['Common']).forEach(l => dispatch('ADD_LANGUAGE', l));
    dispatch('SET_PROFICIENCY_BONUS', getProficiencyBonus(state.level));
    if (!state.armorClass) {
      const dexMod = Math.floor(((stats?.dex || 10) - 10) / 2);
      const armorBonus = Object.values(state.equipment || {}).reduce((sum, item) => sum + (item?.stats?.armor || 0) + (item?.acBonus || 0), 0);
      dispatch('SET_ARMOR_CLASS', 10 + dexMod + armorBonus);
    }
    if (!state.classes?.[charClass]) {
      dispatch('MULTICLASS', { className: charClass, level: state.level });
    }
  }, [dispatch, state.gameStarted, state.skillProficiencies.length, state.character, state.equipment, state.level, state.armorClass]);

  // Opening narration for a fresh open-world arrival in Aurelia Crossing
  useEffect(() => {
    if (initialNarrationDone.current || !state.gameStarted || state.history.length > 0) return;
    initialNarrationDone.current = true;
    const snapshot = stateRef.current;
    (async () => {
      dispatch('SET_LOADING', true);
      try {
        await warmModel({ announce: true });
        const text = await narrateWithRetry(
          snapshot,
          'Open the adventure in Aurelia Crossing (the lively isekai adventurer hub) with an immediate sensory scene, an intriguing chance hook or guild rumor, and three concrete forward choices.',
        );
        const { prose, updates, truncated } = parseStateBlock(text);
        if (truncated) dispatch('ADD_SYSTEM', { text: 'The opening scene was trimmed slightly; the chronicle continues smoothly.' });
        const cleanOpening = prose || stripNarrativeArtifacts(text) || 'Lanterns flicker across Aurelia Crossing as a fresh turn unfolds.';
        dispatch('ADD_NARRATION', { text: cleanOpening });
        const openingApplied = applyStateUpdates(updates, snapshot, cleanOpening);
        parseNarrativeText(cleanOpening, openingApplied?.nextState || snapshot, {
          formHandled: updates.some(u => u.type === 'CHARACTER_FORM'),
          locationHandled: updates.some(u => u.type === 'LOCATION'),
        });
      } catch {
        const fallback = 'Lanterns sway over Aurelia Crossing’s cobblestone plaza as adventurers crowd the Bronze Guild Board. A courier nearly collides with you, clutching a humming brass cylinder marked for Helios-9, while a fox-tailed scout warns of strange hexes in Whispering Timberline.';
        dispatch('ADD_NARRATION', { text: fallback });
        dispatch('SET_ACTION_CHOICES', fallbackActionChoices(snapshot, fallback, []));
      } finally {
        dispatch('SET_LOADING', false);
      }
    })();
  }, [applyStateUpdates, dispatch, parseNarrativeText, state.gameStarted, state.history.length, warmModel]);

  useEffect(() => {
    const mode = state.ambientSound || 'none';
    if (mode === 'auto') {
      setAmbient(resolveAutoAmbient(state.locationEnvironment || 'town', state.weather || 'clear'));
    } else {
      setAmbient(mode);
    }
  }, [state.ambientSound, state.locationEnvironment, state.weather]);

  // Debounced autosave + unload flush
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
      if (current?.screen === 'game' && current.history?.length > 0) {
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

  // Periodic chronicle memory refresh, day faction simulation, holidays, & discovery achievements
  useEffect(() => {
    for (const node of Object.values(state.worldGraph?.nodes || {})) {
      if (node?.name && node.status !== 'rumored') locationsDiscoveredRef.current.add(node.name);
    }
    for (const loc of (state.codex?.locations || [])) {
      if (loc?.name) locationsDiscoveredRef.current.add(loc.name);
    }
    if (state.currentLocation && state.currentLocation !== 'Unknown') {
      locationsDiscoveredRef.current.add(state.currentLocation);
      if (locationsDiscoveredRef.current.size >= 5) checkAchievement('wanderer');
      if (locationsDiscoveredRef.current.size >= 10) checkAchievement('explorer');
    }
  }, [state.currentLocation, state.worldGraph?.nodes, state.codex?.locations, checkAchievement]);

  useEffect(() => {
    if (!state.gameStarted || state.turn === 0 || state.turn % 5 !== 0) return;
    const snapshot = buildChronicleMemory(stateRef.current);
    if (snapshot && snapshot !== stateRef.current.sessionRecap) {
      dispatch('SET_SESSION_RECAP', snapshot);
    }
  }, [dispatch, state.gameStarted, state.turn]);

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
      images.resetForLoad();
      if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
      clearIdleUnload();
      locationsDiscoveredRef.current = new Set();
      encounterNpcRef.current = new Set();
      prevDayRef.current = e.detail?.day || 1;
      bargainArmedRef.current = false;
      setBargainArmed(false);
    };
    window.addEventListener('arcane-state-restored', onStateRestored);
    return () => window.removeEventListener('arcane-state-restored', onStateRestored);
  }, [clearIdleUnload, images]);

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
        if (anyOverlay) return;
        if (currentSnapshot?.loading) return;
        const activeChoices = currentSnapshot?.actionChoices?.length === 3 ? currentSnapshot.actionChoices : fallbackActionChoices(currentSnapshot);
        const chosen = activeChoices?.[Number(key) - 1];
        if (chosen?.command) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('arcane-command', { detail: { command: chosen.command, bargain: bargainArmedRef.current } }));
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
  }, [state.activeModal, dispatch, drawerOpen, drawerTab, closeDrawer, openPanel, showHints, showOracle, showContext, showHubBoard, shopPanel, stateRef]);

  const executeAction = useCallback(async (cmd, baseState, extra = {}) => {
    const generation = ++turnGenerationRef.current;
    const beforeSnapshot = extra.beforeSnapshot || baseState;
    let clockClimaxTriggered = Boolean(extra.clockClimax);
    images.pauseForTurn();
    clearIdleUnload();
    dispatch('SET_LOADING', true);
    setStreamingText('');

    if (images.isBusy()) {
      dispatch('SET_TOAST', 'Finishing scene painting — waking Game Master…');
      await images.waitForGpu();
      dispatch('SET_TOAST', null);
    }

    await warmModel({ announce: true });
    dispatch('PUSH_UNDO_STATE', { state: beforeSnapshot });

    if ((baseState.turn || 0) >= 2 && !baseState.unlockedSystems?.guild) {
      dispatch('UNLOCK_SYSTEM', 'guild');
    }

    // Pre-Turn Fate Director rolls deterministically BEFORE narration so surprises weave cleanly into prose!
    const directorRand = createSeededRng((baseState.rngSeed || 1337) + (baseState.turn || 0) * 131 + 17);
    const directorEvent = extra.skipDirector ? null : rollDirectorEvent(baseState, cmd, directorRand);
    const nextRngSeed = Math.max(1, Math.floor(directorRand() * 0x7fffffff));
    dispatch('SET_RNG_SEED', nextRngSeed);
    let workingState = {
      ...baseState,
      rngSeed: nextRngSeed,
      recentChoiceHistory: [
        ...(baseState.recentChoiceHistory || []),
        ...(cmd ? [{ label: cmd, command: cmd }] : []),
      ].slice(-12),
    };

    if (directorEvent?.dreadSpent > 0) {
      dispatch('ADJUST_DREAD', -directorEvent.dreadSpent);
      workingState = {
        ...workingState,
        fate: {
          ...(workingState.fate || { spark: 1, dread: 0 }),
          dread: Math.max(0, (workingState.fate?.dread || 0) - directorEvent.dreadSpent),
        },
      };
    }
    if (directorEvent?.revealNode) {
      dispatch('REVEAL_ATLAS_NODE', { name: directorEvent.revealNode });
    }
    if (directorEvent?.clockId) {
      if (applyWorldClockTick(baseState, directorEvent.clockId, 1)) clockClimaxTriggered = true;
    }
    if (directorEvent?.spawnCombat && !baseState.combat?.active) {
      const seedFoe = directorEvent.spawnCombat.enemies?.[0];
      const nextIntent = seedFoe ? getEnemyNextIntent(seedFoe, 1, directorEvent.spawnCombat.threatTrait) : null;
      const seededCombat = { ...directorEvent.spawnCombat, escalation: 0, ...(nextIntent ? { nextIntent } : {}) };
      dispatch('SET_COMBAT', seededCombat);
      dispatch('UNLOCK_SYSTEM', 'tactics');
      workingState = { ...workingState, combat: seededCombat, sceneType: 'combat' };
    }

    let resolveDone;
    const donePromise = new Promise(resolve => { resolveDone = resolve; });

    const stream = narrateStreamWithRetry(workingState, cmd, {
      check: extra.check,
      spellCast: extra.spellCast,
      directorEvent,
      onChunk(_chunk, fullText) {
        if (generation !== turnGenerationRef.current) return;
        setStreamingText(stripNarrativeArtifacts(fullText));
      },
      onDone(fullText) {
        setStreamingText('');
        if (generation !== turnGenerationRef.current) { resolveDone(); return; }
        dispatch('SET_LOADING', false);

        if (!fullText.trim()) {
          dispatch('ADD_NARRATION', { text: '...' });
          images.resumeAfterTurn();
          resolveDone();
          return;
        }

        const { prose, updates, truncated } = parseStateBlock(fullText);
        if (truncated) dispatch('ADD_SYSTEM', { text: 'The reply ran long; the chronicle continues smoothly.' });
        if (!extra.skipStateUpdates && updates.some(u => u.type === 'DAY_BREAK')) dispatch('ADD_DAY_BREAK_MARKER');

        const stripped = prose || stripNarrativeArtifacts(fullText) || 'The moment holds in quiet suspense.';
        const pp = computePassivePerception(effectiveStats(workingState)) + skillBonus(workingState, 'perception');
        const percMatch = stripped.match(/\[PERCEPTION\]\s*(.+)/i);
        const passiveAside = percMatch ? { skill: `Passive Perception (${pp})`, text: percMatch[1] } : null;
        if (percMatch) dispatch('ADD_SYSTEM', { text: `(Passive Perception ${pp}): ${percMatch[1]}` });

        const cleanProse = stripped.replace(/\[PERCEPTION\]\s*.+/gi, '').trim() || stripped;
        dispatch('ADD_NARRATION', { text: cleanProse, passiveAside });

        const slopReport = scanProseSlop(cleanProse);
        dispatch('UPDATE_SLOP_STATS', {
          turnsScanned: (workingState.slopStats?.turnsScanned || 0) + 1,
          totalHits: (workingState.slopStats?.totalHits || 0) + slopReport.hitCount,
          lastIssues: slopReport.issues,
        });

        const appliedResult = !extra.skipStateUpdates ? applyStateUpdates(updates, workingState, cleanProse) : null;
        const postUpdateState = appliedResult?.nextState || workingState;
        if (extra.skipStateUpdates) dispatch('SET_ACTION_CHOICES', fallbackActionChoices(postUpdateState, cleanProse, postUpdateState.actionChoices || []));

        // If a failed check happened during an active creative threat encounter and the GM
        // didn't explicitly emit THREAT_STAGE, let the creative threat occasionally advance!
        const threatHandled = updates.some(u => u.type === 'THREAT_STAGE' || u.type === 'COMBAT_END');
        let threatShift = appliedResult?.threatShift || null;
        if (!threatHandled && postUpdateState.combat?.active && postUpdateState.combat?.threatTrait && extra.check?.success === false) {
          threatShift = applyThreatProgression(postUpdateState);
        }

        // Advance active combat telemetry (Escalation Die, Enemy Intent, Boss Villain Actions, Companion Gambit)
        if (postUpdateState.combat?.active && !updates.some(u => u.type === 'COMBAT_END' || u.type === 'ENEMY_DAMAGE')) {
          const nextRound = (postUpdateState.combat.round || 1) + 1;
          const activeFoe = (postUpdateState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
          const nextIntent = activeFoe ? getEnemyNextIntent(activeFoe, nextRound, postUpdateState.combat.threatTrait) : null;
          dispatch('UPDATE_COMBAT', {
            round: nextRound,
            escalation: Math.min(6, (postUpdateState.combat.escalation ?? 0) + 1),
            ...(nextIntent ? { nextIntent } : {}),
          });
          const bossLine = activeFoe ? getBossVillainAction(nextRound, activeFoe) : null;
          if (bossLine) dispatch('ADD_SYSTEM', { text: `⚠ Boss Action: ${bossLine}` });
          if ((postUpdateState.companions || []).length > 0) {
            const g = evaluateCompanionGambit(postUpdateState.companions[0], postUpdateState);
            if (g?.rule) dispatch('ADD_SYSTEM', { text: `⚔ Gambit (${g.companion}): ${g.rule.action}` });
          }
        }

        const formUpdate = updates.find(u => u.type === 'CHARACTER_FORM');
        const imageTagsUpdate = updates.find(u => u.type === 'IMAGE_TAGS');
        const currentForm = formUpdate?.form || threatShift?.form || detectCharacterForm(cleanProse, workingState.character?.form) || postUpdateState.character?.form;
        const formChanged = Boolean(threatShift?.form) || Boolean(currentForm && currentForm !== (workingState.character?.form || ''));
        const locationChanged = Boolean(extra.locationChanged || updates.some(u => u.type === 'LOCATION'));
        const formUpdateStage = formUpdate?.form ? findTransformationStage(formUpdate.form) : null;
        const illustrateState = (threatShift?.tags || formUpdateStage?.tree?.tags || (currentForm && currentForm !== postUpdateState.character?.form))
          ? {
            ...postUpdateState,
            character: {
              ...(postUpdateState.character || {}),
              form: currentForm || postUpdateState.character?.form || '',
              formTags: threatShift?.tags || formUpdateStage?.tree?.tags || postUpdateState.character?.formTags || [],
            },
          }
          : postUpdateState;
        try {
          images.autoIllustrate(cleanProse, illustrateState, generation, currentForm, {
            locationChanged,
            formChanged,
            clockClimax: clockClimaxTriggered,
            imageTags: imageTagsUpdate?.value || '',
          });
        } catch { /* ignore */ }
        try { scheduleModelUnload(); } catch { /* ignore */ }

        const sceneSet = updates.find(u => u.type === 'SCENE_TYPE');
        const nextSceneType = sceneSet ? sceneSet.value : (postUpdateState.combat?.active ? 'combat' : detectSceneType(cleanProse, cmd));
        if (!sceneSet) dispatch('SET_SCENE_TYPE', nextSceneType);

        const npcsThisTurn = [...(postUpdateState.codex?.npcs || [])];
        for (const npc of npcsThisTurn) {
          if (npc.name && cleanProse.toLowerCase().includes(npc.name.toLowerCase())) {
            if (!encounterNpcRef.current.has(npc.name)) {
              encounterNpcRef.current.add(npc.name);
              dispatch('NPC_MEMORY', { name: npc.name, text: `Met at ${postUpdateState.currentLocation}`, knowledge: `met at ${postUpdateState.currentLocation}`, location: postUpdateState.currentLocation });
              if (!postUpdateState.npcVoices?.[npc.name]) {
                const voice = getRandomVoice(npc.name);
                dispatch('SET_NPC_VOICE', { name: npc.name, tone: voice.tone, vocabulary: voice.vocabulary, mannerisms: voice.mannerisms });
              }
            }
            const favorDelta = detectFavorChange(cmd, npc.name);
            if (favorDelta !== 0) dispatch('UPDATE_NPC_RELATIONSHIP', { name: npc.name, delta: favorDelta });
            if (favorDelta < 0) dispatch('RECORD_GRUDGE', { name: npc.name, delta: favorDelta, scar: cmd.slice(0, 48) });
          }
        }

        parseNarrativeText(cleanProse, postUpdateState, {
          formHandled: Boolean(formUpdate || threatShift?.form),
          locationHandled: updates.some(u => u.type === 'LOCATION'),
        });

        dispatch('COMMIT_TURN_PATCH', { beforeState: beforeSnapshot, label: (cmd || 'Turn').slice(0, 48) });

        if (postUpdateState.level >= 5) checkAchievement('champion');
        if (postUpdateState.level >= 10) checkAchievement('legend');
        if ((postUpdateState.resources?.gold || 0) >= 500) checkAchievement('wealthy');

        images.resumeAfterTurn();
        resolveDone();
      },
      onError(err) {
        setStreamingText('');
        if (generation !== turnGenerationRef.current) { resolveDone(); return; }
        dispatch('SET_LOADING', false);
        const msg = err.message || 'unknown error';
        if (msg.includes('stopped before any response')) {
          dispatch('ADD_SYSTEM', { text: 'Generation stopped.' });
        } else if (msg.includes('timed out') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
          dispatch('ADD_SYSTEM', { text: 'Game Master unreachable. Start local Qwen with "npm run qwen", then try again.' });
        } else {
          dispatch('ADD_SYSTEM', { text: `Error: ${msg}` });
        }
        scheduleModelUnload();
        images.resumeAfterTurn();
        resolveDone();
      },
    });

    streamRef.current = stream;
    return donePromise;
  }, [applyStateUpdates, applyThreatProgression, applyWorldClockTick, checkAchievement, clearIdleUnload, detectSceneType, dispatch, images, parseNarrativeText, scheduleModelUnload, warmModel]);

  const handleStop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.abort();
      streamRef.current = null;
    }
    scheduleModelUnload();
    images.resumeAfterTurn();
  }, [images, scheduleModelUnload]);

  const handleSpellCast = useCallback(async (spellName, rawCmd, castLevel = null) => {
    const current = stateRef.current;
    const cast = canCastSpell(current, spellName);
    if (!cast.ok) { dispatch('ADD_SYSTEM', { text: cast.reason }); return; }
    const data = cast.data;
    let slotLevel = cast.slotLevel;
    if (castLevel && castLevel > (data.level || 0)) {
      const req = current.spellSlots?.[`level${castLevel}`];
      if (!req || req.used >= req.max) { dispatch('ADD_SYSTEM', { text: `No level ${castLevel} spell slots left.` }); return; }
      slotLevel = castLevel;
    }

    if (data.effect?.kind === 'identify') {
      const target = [...current.inventory, ...Object.values(current.equipment || {})]
        .find(it => it && (it.identified === false || (it.curse && !it.curse.removed)));
      if (!target) { dispatch('ADD_SYSTEM', { text: 'Nothing here needs identifying.' }); return; }
      const updatedTarget = identifyItem(target);
      dispatch('UPDATE_ITEM', updatedTarget);
      if (slotLevel > 0) dispatch('USE_SPELL_SLOT', slotLevel);
      const slotKey = slotLevel > 0 ? `level${slotLevel}` : null;
      const postIdentifyState = {
        ...current,
        inventory: (current.inventory || []).map(i => (i.id === updatedTarget.id ? updatedTarget : i)),
        ...(slotKey && current.spellSlots?.[slotKey] ? {
          spellSlots: {
            ...current.spellSlots,
            [slotKey]: { ...current.spellSlots[slotKey], used: current.spellSlots[slotKey].used + 1 },
          },
        } : {}),
      };
      dispatch('ADD_SYSTEM', { text: `Identify: ${target.name}.${target.curse ? ` Warning: ${target.warning || target.curse.warning}` : ''}` });
      dispatch('ADD_ACTION', { text: `Cast Identify on ${target.name}` });
      await executeAction(`cast Identify on ${target.name}`, postIdentifyState, { spellCast: { summary: `Identify revealed ${target.name}.` }, skipStateUpdates: true, beforeSnapshot: current });
      return;
    }

    if (data.effect?.kind === 'remove_curse') {
      const curse = activeCurses(current)[0];
      if (!curse) { dispatch('ADD_SYSTEM', { text: 'There is no curse to remove.' }); return; }
      dispatch('REMOVE_CURSE', curse.id);
      if (slotLevel > 0) dispatch('USE_SPELL_SLOT', slotLevel);
      const slotKey = slotLevel > 0 ? `level${slotLevel}` : null;
      const postCurseState = {
        ...current,
        curses: (current.curses || []).filter(c => c.id !== curse.id),
        ...(slotKey && current.spellSlots?.[slotKey] ? {
          spellSlots: {
            ...current.spellSlots,
            [slotKey]: { ...current.spellSlots[slotKey], used: current.spellSlots[slotKey].used + 1 },
          },
        } : {}),
      };
      dispatch('ADD_SYSTEM', { text: `Remove Curse: ${curse.name} is broken.` });
      dispatch('ADD_ACTION', { text: 'Cast Remove Curse' });
      await executeAction('cast Remove Curse', postCurseState, { spellCast: { summary: `Broke curse ${curse.name}.` }, skipStateUpdates: true, beforeSnapshot: current });
      return;
    }

    dispatch('TICK_BUFFS');
    const result = castSpell({
      spellName: data.name,
      state: current,
      character: effectiveCharacter(current),
      className: current.character.class,
      level: current.level,
      proficiencyBonus: current.proficiencyBonus,
      slotLevel,
    });
    if (!result.ok) { dispatch('ADD_SYSTEM', { text: result.reason }); return; }
    let postSpellState = current;
    if (result.slotLevel > 0) {
      dispatch('USE_SPELL_SLOT', result.slotLevel);
      const slotKey = `level${result.slotLevel}`;
      const slotObj = postSpellState.spellSlots?.[slotKey];
      if (slotObj) {
        postSpellState = {
          ...postSpellState,
          spellSlots: { ...postSpellState.spellSlots, [slotKey]: { ...slotObj, used: slotObj.used + 1 } },
        };
      }
    }
    if (result.healing) {
      const hp = Math.min(postSpellState.character.maxHp, postSpellState.character.hp + result.healing);
      dispatch('UPDATE_CHARACTER', { hp });
      postSpellState = { ...postSpellState, character: { ...postSpellState.character, hp } };
    }
    if (result.damage && postSpellState.combat?.active) {
      applyStateUpdates([{ type: 'ENEMY_DAMAGE', amount: result.damage }], postSpellState);
      const target = (postSpellState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
      if (target) {
        const newHp = Math.max(0, target.hp - result.damage);
        const enemies = postSpellState.combat.enemies.map(e => (e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e));
        const allDown = enemies.every(e => e.defeated || e.hp <= 0);
        postSpellState = allDown
          ? { ...postSpellState, combat: null, sceneType: postSpellState.sceneType === 'combat' ? 'exploration' : postSpellState.sceneType }
          : { ...postSpellState, combat: { ...postSpellState.combat, enemies } };
      }
    }
    const summary = [`Cast ${data.name}${result.slotLevel ? ` (Lv${result.slotLevel})` : ''}.`, ...result.messages.filter(Boolean)].join(' ');
    dispatch('ADD_SYSTEM', { text: `🎲 ${summary}` });
    dispatch('ADD_ACTION', { text: rawCmd || `cast ${data.name}` });
    await executeAction(rawCmd || `cast ${data.name}`, postSpellState, {
      spellCast: { summary },
      skipStateUpdates: true,
      beforeSnapshot: current,
    });
  }, [applyStateUpdates, dispatch, executeAction]);

  const handleItemUse = useCallback(async (itemId) => {
    const current = stateRef.current;
    if (current.loading) {
      dispatch('ADD_SYSTEM', { text: 'The Game Master is still writing. Wait a moment.' });
      return;
    }
    const item = [...current.inventory, ...Object.values(current.equipment || {})].find(it => it?.id === itemId);
    if (!item) return;
    if (item.requiresAttunement && !current.attunedItems.includes(item.id)) {
      dispatch('ADD_SYSTEM', { text: `${item.name} requires attunement first.` });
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
      dispatch('UPDATE_CHARACTER', { hp });
      if (wasDown && hp > 0) dispatch('REMOVE_CONDITION', 'unconscious');
      if (consumed) dispatch('REMOVE_ITEM', item.id);
      const postUseState = {
        ...current,
        character: { ...current.character, hp },
        ...(consumed ? { inventory: (current.inventory || []).filter(i => i.id !== item.id) } : {}),
      };
      dispatch('ADD_SYSTEM', { text: `Used ${item.name} (+${healing} HP → ${hp}/${current.character.maxHp}).` });
      if (wasDown) return;
      dispatch('ADD_ACTION', { text: `Use ${item.name}` });
      await executeAction(`use ${item.name}`, postUseState, { skipStateUpdates: true, beforeSnapshot: current });
      return;
    }
    dispatch('ADD_ACTION', { text: `Use ${item.name}` });
    await executeAction(`use ${item.name}`, current);
  }, [dispatch, executeAction]);

  const handleCommand = useCallback(async (rawInput, cmdOptions = {}) => {
    const cmd = String(rawInput || '').replace(/^\//, '').trim();
    if (!cmd) return;
    const current = stateRef.current;
    const preCommandState = current;
    if (current.loading) {
      dispatch('ADD_SYSTEM', { text: 'The Game Master is still writing. Wait a moment.' });
      return;
    }
    setLastActionText(cmd);
    const cmdLower = cmd.toLowerCase();

    // Dice & loot commands
    const lootMatch = cmd.match(/^roll\s+(item|treasure|loot|curse|trinket)(?:\s+(common|uncommon|rare|very rare|legendary))?$/i);
    if (lootMatch || cmdLower === 'loot') {
      const kind = lootMatch ? lootMatch[1].toLowerCase() : 'loot';
      const rarity = lootMatch?.[2]?.toLowerCase();
      const cmdRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 137 + (current.diceHistory?.length || 0) * 19 + cmd.length);
      if (kind === 'loot' || kind === 'treasure') {
        const loot = generateLoot({ level: current.level, rarity, random: cmdRand });
        loot.items.forEach(item => dispatch('ADD_ITEM', item));
        if (loot.gold) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
        pushRoll({ label: 'Treasure', kind: 'loot', total: loot.gold, detail: `Loot: ${loot.items.map(i => lootLabel(i)).join(', ') || 'none'}${loot.gold ? ` + ${loot.gold} gold` : ''}` }, 'Treasure');
      } else {
        const item = kind === 'curse'
          ? generateCursedItem({ level: current.level, rarity, identified: false, random: cmdRand })
          : generateRandomItem({ level: current.level, rarity, random: cmdRand });
        dispatch('ADD_ITEM', { ...item, identified: false });
        pushRoll({ label: 'Found item', kind: 'item', total: 0, detail: 'Found an unidentified item.' }, 'Found item');
      }
      return;
    }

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
        pushRoll(roll, `${roll.label} check`);
      } else if (parsedDice.type === 'save') {
        const roll = rollSavingThrow({
          character: effectiveCharacter(current), ability: parsedDice.ability, dc: 15, mode: parsedDice.mode,
          bonus: saveBonus(current), proficiencyBonus: current.proficiencyBonus, saveProficiencies: current.saveProficiencies,
          random: diceRand,
        });
        pushRoll(roll, roll.label);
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
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -50 });
      dispatch('REMOVE_CURSE', curse.id);
      const postTempleState = {
        ...current,
        resources: { ...(current.resources || {}), gold: Math.max(0, (current.resources?.gold || 0) - 50) },
        curses: (current.curses || []).filter(c => c.id !== curse.id),
      };
      dispatch('ADD_SYSTEM', { text: `Temple rite (50 gold): ${curse.name} is broken.` });
      dispatch('ADD_ACTION', { text: 'remove curse' });
      await executeAction('remove curse', postTempleState, { spellCast: { summary: `Broke curse ${curse.name}.` }, skipStateUpdates: true, beforeSnapshot: current });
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

    // Shop, Rest, Craft, Goals, Content, Place, Mood, Frame, Hint
    if (cmdLower === 'shop' || cmdLower.startsWith('shop ') || /^(visit|browse)\s+shop/i.test(cmdLower)) {
      const req = cmdLower.replace(/^(visit|browse)\s+/, '').replace(/^shop\s*/, '').trim();
      const aliases = { weapons: 'blacksmith', smith: 'blacksmith', blacksmith: 'blacksmith', armor: 'armorer', armorer: 'armorer', potions: 'apothecary', apothecary: 'apothecary', temple: 'temple', magic: 'magic_shop', tavern: 'tavern', general: 'general_store', tech: 'cyber_clinic', cyber: 'cyber_clinic', clinic: 'cyber_clinic' };
      const shopType = req ? (aliases[req] || 'general_store') : (current.locationEnvironment === 'scifi' ? 'cyber_clinic' : current.locationEnvironment === 'town' ? 'general_store' : 'tavern');
      const shopRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 43 + String(shopType || '').length);
      const shop = generateShop(current.currentLocation, shopType || 'general_store', shopRand);
      const zoneMult = getZoneMarketMultiplier(current.zoneStates?.[current.currentLocation]);
      if (zoneMult !== 1.0) {
        shop.regionalMultiplier = Math.round((shop.regionalMultiplier * zoneMult) * 100) / 100;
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
    if (cmdLower === 'rest' || cmdLower === 'long rest' || cmdLower === 'make camp') {
      const safety = checkRestSafety(current.currentLocation, current.weather, current.timeOfDay);
      if (!safety.safe) dispatch('ADD_SYSTEM', { text: 'Camping here carries risk—watch the shadows.' });
      dispatch('SET_MODAL', 'rest');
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
      dispatch('SET_LOCATION', { name: place.name, environment: place.environment, summary: place.description });
      dispatch('ADD_ACTION', { text: `Travel to ${place.name}` });
      await executeAction(place.aiPrompt, { ...current, currentLocation: place.name, locationEnvironment: place.environment }, { beforeSnapshot: current, locationChanged: true });
      return;
    }

    const castMatch = cmdLower.match(/^cast\s+(.+?)(?:\s+at\s+level\s+(\d))?$/i);
    if (castMatch) {
      await handleSpellCast(castMatch[1].trim(), cmd, castMatch[2] ? parseInt(castMatch[2], 10) : null);
      return;
    }

    // Atlas direct travel recognition (Pointcrawl chartered route fees, Guild rank discount, & seeded hazard die)
    let turnState = current;
    let locationChanged = false;
    const travelMatch = cmd.match(/^(?:travel|head|go|journey)\s+to\s+(.+)$/i);
    if (travelMatch) {
      const rawDest = travelMatch[1].trim();
      const isBackcountry = /\s+via the backcountry trail$/i.test(rawDest);
      const destNeedle = rawDest.replace(/\s+via the backcountry trail$/i, '').trim().toLowerCase();
      const graphNodes = Object.values(current.worldGraph?.nodes || {});
      const exactNode = graphNodes.find(n => n.name.toLowerCase() === destNeedle);
      const partialMatches = (!exactNode && destNeedle.length >= 5)
        ? graphNodes.filter(n => n.name.toLowerCase().includes(destNeedle))
        : [];
      const matchedNode = exactNode || (partialMatches.length === 1 ? partialMatches[0] : null);
      if (matchedNode && matchedNode.name !== current.currentLocation) {
        locationChanged = true;
        const routes = getPointcrawlRoutes(current.worldGraph, current.currentLocation, matchedNode.name);
        const chartered = routes[0];
        const trail = routes[1] || chartered;
        let effectiveCost = 0;
        let routeUsed = trail;
        if (!isBackcountry && chartered) {
          const hasCharter = (current.safehouse?.upgrades || []).includes('guild_charter');
          const rankMult = ['Iron', 'Silver', 'Gold', 'Mithril', 'Adamantite'].includes(current.guildRank) ? 0.5 : 1;
          const rawCost = hasCharter ? 0 : Math.ceil((chartered.goldCost || 0) * rankMult);
          if (rawCost > 0 && (current.resources?.gold || 0) >= rawCost) {
            effectiveCost = rawCost;
            routeUsed = chartered;
            dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -effectiveCost });
          } else if (rawCost === 0) {
            routeUsed = chartered;
          } else {
            dispatch('ADD_SYSTEM', { text: `Chartered route costs ${rawCost} gp — taking the free backcountry trail instead.` });
          }
        }
        dispatch('SET_LOCATION', { name: matchedNode.name, environment: matchedNode.environment, summary: matchedNode.summary });
        dispatch('RECORD_CAUSAL_EVENT', {
          subject: current.character?.name || 'Hero',
          verb: 'traveled_to',
          object: matchedNode.name,
          location: matchedNode.name,
          turn: (current.turn || 0) + 1,
        });
        const travelRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 53 + matchedNode.name.length);
        const hazard = routeUsed?.risk === 'low' && travelRand() > 0.3
          ? { kind: 'clear', text: `Safe road (${effectiveCost > 0 ? `${effectiveCost} gp charter` : 'chartered'}): ${routeUsed.note}` }
          : rollOverloadedHazardDie(travelRand);
        dispatch('ADD_SYSTEM', { text: hazard.text });
        let nextGold = (current.resources?.gold || 0) - effectiveCost;
        let nextRations = current.resources?.rations || 0;
        let nextWeather = current.weather || 'clear';
        if (hazard.kind === 'supply') {
          dispatch('ADJUST_RESOURCE', { resource: 'rations', delta: -1 });
          nextRations = Math.max(0, nextRations - 1);
        } else if (hazard.kind === 'weather') {
          const shiftList = ['storm', 'fog', 'rain'];
          nextWeather = shiftList[Math.floor(travelRand() * shiftList.length)];
          dispatch('SET_WEATHER', nextWeather);
        }
        turnState = {
          ...current,
          currentLocation: matchedNode.name,
          locationEnvironment: matchedNode.environment,
          weather: nextWeather,
          resources: { ...(current.resources || {}), gold: Math.max(0, nextGold), rations: nextRations },
        };
      }
    }

    const turnRand = createSeededRng((turnState.rngSeed || 1337) + (turnState.turn || 0) * 71 + cmd.length);
    if (SPELL_VERBS.some(v => cmdLower.includes(v)) && (Math.floor(turnRand() * 20) + 1) === 1) {
      dispatch('ADD_SYSTEM', { text: `Wild magic surge! ${getWildSurge(turnRand)}` });
    }
    if (/\b(attack|strike|slash|stab|shoot|swing)\b/.test(cmdLower) && (Math.floor(turnRand() * 20) + 1) === 1) {
      dispatch('ADD_SYSTEM', { text: `Fumble! ${getFumbleResult(Math.floor(turnRand() * 20) + 1)}` });
    }

    const bargainArmedNow = Boolean(cmdOptions?.bargain ?? bargainArmedRef.current);
    const sparkEmpowered = Boolean(turnState.flags?.spark_empowers_next);
    let bargainClockClimax = false;
    if (bargainArmedNow) {
      bargainArmedRef.current = false;
      setBargainArmed(false);
      const nextMindStrain = Math.min(6, (turnState.strain?.mind || 0) + 1);
      dispatch('ADJUST_STRAIN', { track: 'mind', delta: 1 });
      const bargainStrainRand = createSeededRng((turnState.rngSeed || 1337) + (turnState.turn || 0) * 97 + nextMindStrain);
      const bargainFo = resolveStrainFallout('mind', nextMindStrain, bargainStrainRand);
      let mindAfter = nextMindStrain;
      if (bargainFo) {
        dispatch('ADD_FALLOUT', bargainFo);
        dispatch('ADJUST_STRAIN', { track: 'mind', delta: -(bargainFo.strainCleared || 3) });
        mindAfter = Math.max(0, nextMindStrain - (bargainFo.strainCleared || 3));
        dispatch('ADD_SYSTEM', { text: `Strain Fallout (${bargainFo.tier}): ${bargainFo.name} — ${bargainFo.note}` });
      }
      if (turnState.worldClocks?.[0]?.id) {
        bargainClockClimax = applyWorldClockTick(turnState, turnState.worldClocks[0].id, 1);
      }
      turnState = {
        ...turnState,
        strain: { ...(turnState.strain || {}), mind: mindAfter },
        ...(bargainFo ? { fallout: [...(turnState.fallout || []), bargainFo] } : {}),
      };
      dispatch('ADD_SYSTEM', { text: "Devil's Bargain sealed (+Roll Advantage, +1 Strain & World Clock tick)." });
    }

    dispatch('CLEAR_STATUSES');
    let check = null;
    const retryCheck = cmdOptions?.retryWhiteCheck;
    const retryMatched = retryCheck && (!retryCheck.location || retryCheck.location === (turnState.currentLocation || 'hub'));
    let inferred = inferCheck(cmd, { difficulty: turnState.difficulty });
    if (retryCheck?.skill && (!inferred || inferred.skill !== retryCheck.skill)) {
      inferred = {
        skill: retryCheck.skill,
        label: retryCheck.label || retryCheck.skill,
        dc: Number(retryCheck.dc) || inferred?.dc || 15,
      };
    }
    if (inferred) {
      const checkCurse = curseForCheck(turnState, inferred.skill);
      if (checkCurse && !checkCurse.revealed) dispatch('REVEAL_CURSE', checkCurse.id);
      const rollMode = bargainArmedNow
        ? (checkCurse ? 'normal' : 'advantage')
        : (checkCurse ? 'disadvantage' : 'normal');
      check = rollSkillCheck({
        character: effectiveCharacter(turnState),
        skill: inferred.skill,
        dc: inferred.dc,
        mode: rollMode,
        bonus: skillBonus(turnState, inferred.skill) + (sparkEmpowered ? 2 : 0),
        proficiencyBonus: turnState.proficiencyBonus,
        skillProficiencies: turnState.skillProficiencies,
        skillExpertise: turnState.skillExpertise,
        random: turnRand,
      });
      pushRoll(check, `${check.label} check`);
    } else if (turnState.combat?.active) {
      // Open creative combat: still roll an attack/improv check if player strikes
      if (/\b(strike|attack|hit|slash|stab|shoot)\b/.test(cmdLower)) {
        const strMod = Math.floor(((effectiveStats(turnState).str || 10) - 10) / 2);
        const escBonus = Math.min(6, turnState.combat.escalation || 0);
        const totalMod = strMod + (turnState.proficiencyBonus || 2) + escBonus + (sparkEmpowered ? 2 : 0);
        const atk = rollD20({ mode: bargainArmedNow ? 'advantage' : 'normal', modifier: totalMod, random: turnRand });
        const enemyAc = (turnState.combat.enemies || []).find(e => !e.defeated)?.ac || 12;
        check = { label: 'Attack', skill: 'attack', natural: atk.natural, modifier: totalMod, total: atk.total, dc: enemyAc, success: atk.total >= enemyAc };
        pushRoll(check, 'Attack');
      }
    }

    if (check) {
      if (sparkEmpowered) {
        dispatch('SET_FLAG', { key: 'spark_empowers_next', value: false });
      }
      if (check.natural === 20 || (check.success && (check.total - check.dc) >= 5)) {
        dispatch('ADJUST_SPARK', 1);
        dispatch('ADD_SYSTEM', { text: '✦ Fate Spark +1 (heroic margin)!' });
      } else if (check.natural === 1 || (!check.success && (check.dc - check.total) >= 5)) {
        dispatch('ADJUST_DREAD', 1);
        dispatch('ADD_SYSTEM', { text: '💀 Director Dread +1 (severe setback).' });
      }
      if (check.skill && check.skill !== 'attack') {
        const whiteId = (retryMatched && retryCheck?.id) ? retryCheck.id : `${turnState.currentLocation || 'hub'}::${check.skill}`;
        const existingWhite = turnState.whiteChecks?.[whiteId];
        if (!check.success) {
          dispatch('SET_WHITE_CHECK', {
            id: whiteId,
            location: turnState.currentLocation || 'Aurelia Crossing',
            label: check.label || check.skill,
            skill: check.skill,
            dc: check.dc,
            status: 'failed',
            cleared: false,
          });
        } else if (existingWhite && !existingWhite.cleared) {
          dispatch('SET_WHITE_CHECK', {
            ...existingWhite,
            status: 'cleared',
            cleared: true,
          });
        }
      }
      if (!check.success && turnState.combat?.active) {
        const nextBodyStrain = Math.min(6, (turnState.strain?.body || 0) + 1);
        dispatch('ADJUST_STRAIN', { track: 'body', delta: 1 });
        const combatStrainRand = createSeededRng((turnState.rngSeed || 1337) + (turnState.turn || 0) * 103 + nextBodyStrain);
        const fo = resolveStrainFallout('body', nextBodyStrain, combatStrainRand);
        if (fo) {
          dispatch('ADD_FALLOUT', fo);
          dispatch('ADJUST_STRAIN', { track: 'body', delta: -(fo.strainCleared || 3) });
          dispatch('ADD_SYSTEM', { text: `Strain Fallout (${fo.tier}): ${fo.name} — ${fo.note}` });
        }
      }
    }

    const roll = Dice.consume() || Dice.d20(turnRand);
    const rollStr = check ? `[d20: ${check.natural}]` : Dice.format(roll);
    dispatch('TICK_BUFFS');
    dispatch('ADD_ACTION', { text: rollStr ? `${cmd} ${rollStr}` : cmd });
    await executeAction(cmd, turnState, { check, locationChanged, clockClimax: bargainClockClimax, beforeSnapshot: preCommandState });
  }, [applyWorldClockTick, dispatch, executeAction, handleSpellCast, pushRoll, shopPanel]);

  useEffect(() => {
    const onCommand = (e) => {
      const c = e.detail?.command || e.detail;
      if (typeof c === 'string' && c.trim()) {
        const opts = {};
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
    dispatch('RESTORE_STATE', cleanState);
    dispatch('ADD_ACTION', { text: lastActionText });
    try { await executeAction(lastActionText, cleanState, { skipDirector: true, beforeSnapshot: cleanState }); }
    finally { regeneratingRef.current = false; }
  }, [lastActionText, state, buildRegenBaseState, dispatch, executeAction]);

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
    dispatch('RESTORE_STATE', cleanState);
    dispatch('ADD_ACTION', { text: trimmed });
    try { await executeAction(trimmed, cleanState, { beforeSnapshot: cleanState }); }
    finally { regeneratingRef.current = false; }
  }, [state, buildRegenBaseState, dispatch, executeAction, handleCommand]);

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

  const handleLoad = (slot) => {
    const data = Store.load(state.username, slot);
    if (!data) return;
    turnGenerationRef.current += 1;
    saveGenerationRef.current += 1;
    images.resetForLoad();
    if (streamRef.current) { streamRef.current.abort(); streamRef.current = null; }
    clearIdleUnload();
    const restored = Store.restore(data, getStories());
    locationsDiscoveredRef.current = new Set();
    encounterNpcRef.current = new Set();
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

  const activeLead = state.quests?.active?.[0]?.title
    || state.playerGoals?.find(g => g.status === 'active')?.title
    || state.worldClocks?.[0]?.name
    || '';

  return (
    <>
      <div className="game-screen mmo-screen">
        <HudCorner />
        <div className="mmo-grid">
          <MmoSidebar openPanel={openPanel} />

          <main
            className="mmo-chat-pane"
            aria-label="Story chronicle"
            data-time={state.timeOfDay || 'morning'}
            data-weather={state.weather || 'clear'}
            data-region={state.worldGraph?.nodes?.[state.currentLocation]?.regionStyle || 'isekai_hub'}
            data-danger={(state.character?.hp || 0) <= (state.character?.maxHp || 1) * 0.3 ? 'critical' : 'normal'}
          >
            <div className="mmo-story-bar">
              <div className="mmo-story-bar-left">
                <span className="mmo-story-pill act">{state.currentLocation || 'Aurelia Crossing'}</span>
                <span className="mmo-story-pill">Day {state.day || 1} · Turn {state.turn || 0}</span>
                {activeLead && (
                  <button
                    className="mmo-story-quest"
                    onClick={() => openPanel('chronicle')}
                    title="Open Chronicle (Q)"
                  >
                    ✦ {activeLead}
                  </button>
                )}
              </div>
              <div className="mmo-story-bar-actions">
                <button
                  className="mmo-story-btn"
                  onClick={() => setShowHubBoard(true)}
                  title="Local Guild Board / Terminal / Ledger"
                >
                  {(state.locationEnvironment === 'scifi' || /helios/i.test(state.currentLocation || '')) ? '🖥 Terminal' : /vespera/i.test(state.currentLocation || '') ? '⚓ Ledger' : '📜 Board'}
                </button>
                <button
                  className="mmo-story-btn"
                  onClick={images.paintCurrentScene}
                  disabled={state.loading || (state.history?.length || 0) === 0}
                  title="Render scene illustration with Nova Furry XL (ComfyUI)"
                >
                  🎨 Paint
                </button>
                {(state.sceneIllustrations?.length || 0) > 0 && (
                  <button
                    className="mmo-story-btn gallery"
                    onClick={() => dispatch('SET_MODAL', 'gallery')}
                    title="Chronicle Art Gallery"
                  >
                    🖼 Art ({state.sceneIllustrations.length})
                  </button>
                )}
                <button
                  className="mmo-story-btn"
                  onClick={() => setShowOracle(v => !v)}
                  title="Oracle of Fate (Ctrl+O)"
                >
                  🔮 Oracle
                </button>
              </div>
            </div>

            <NarrativeDisplay
              onRegenerateAction={handleRegenerate}
              onEditAction={(text) => setEditAction({ text: text.replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim(), nonce: Date.now() })}
              streamingText={streamingText}
            />

            <CombatBanner onAction={handleCommand} disabled={state.loading} />

            <ActionChoices
              onChoose={handleCommand}
              disabled={state.loading}
              rollDetails={rollDetails}
              onIntent={() => warmModel()}
              modelWaking={modelWaking}
              bargainArmed={bargainArmed}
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
              lastActionText={lastActionText}
              disabled={state.loading}
              onStop={handleStop}
              isLoading={state.loading}
              onIntent={() => warmModel()}
              modelWaking={modelWaking}
            />
          </main>

          <aside className="mmo-map-pane" aria-label="Living World Atlas">
            <ContextMap />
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
            onSelectContract={(contractCmd) => {
              setShowHubBoard(false);
              if (contractCmd) handleCommand(contractCmd);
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
