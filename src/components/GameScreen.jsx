import { useState, useCallback, useEffect, useRef } from 'react';
import { useGame } from '../context/GameContext';
import NarrativeDisplay from './NarrativeDisplay';
import CommandInput from './CommandInput';
import StatusFooter from './StatusFooter';
import PanelDrawer from './PanelDrawer';
import ShopPanel from './ShopPanel';
import HudCorner from './HudCorner';
import ContextViewer from './ContextViewer';
import PlayerJournal from './PlayerJournal';
import TutorialOverlay from './TutorialOverlay';
import HintPanel from './HintPanel';
import OraclePanel from './OraclePanel';
import DiceTray from './DiceTray';
import DeathSaves from './DeathSaves';
import RestModal from './RestModal';
import { narrateWithRetry, narrateStreamWithRetry, generateItem, generateCodexEntries, Dice, Oracle, parseStateBlock, stripNarrativeArtifacts, getWildSurge, getFumbleResult, getBodyPartDamage, backgroundGmCheck, resolveHiddenQuery, generateSessionSummary } from '../services/ai';
import { inferCheck, parseDiceCommand, rollSkillCheck, rollSavingThrow, rollExpression, rollD20, describeCheck } from '../services/dice-engine';
import { generateLoot, generateCursedItem, identifyItem, itemIsActive, lootLabel, generateItem as generateRandomItem } from '../services/item-generator';
import { castSpell, canCastSpell, getSpell } from '../services/spellbook';
import { activeCurses, curseForCheck, resolveDawnCurses, resolveRestCurses, resolveKillCurses, canUnequipItem } from '../services/curses';
import { setAmbient } from '../services/ambient';
import { effectiveCharacter, effectiveStats, skillBonus, saveBonus, damageResistances } from '../services/equipment';
import { CONTENT_COUNTS, getContentLibrary, getRandomPlace } from '../services/content';
import { getLootRarityForDifficulty, checkRestSafety, getRandomEncounter, computePassivePerception, getWeatherEffects, ACHIEVEMENTS, checkHoliday, getCraftableRecipes, getSpellSlotsForLevel, getSpellsForClass, getRandomVoice, checkMoraleBreak, generateTrapForArea, generateIllustrationPrompt, SOCIAL_MOVES, DOWNTIME_ACTIVITIES } from '../services/systems';
import { CLASS_SKILLS, CLASS_SAVES, getStartingHP, RACE_SENSES, RACE_LANGUAGES, getProficiencyBonus } from '../services/character-systems';
import { initCombat, playerAttack, playerDefend, playerDodge, playerDisengage, playerDash, attemptFlee, executeMonsterTurn, nextTurn, checkCombatEnd, getCombatRewards, formatCombatStatus, isPlayerTurn } from '../services/combat';
import { generateShop, getBuyPrice, getSellPrice, canAfford } from '../services/economy';
import { detectAcquiredItems, detectUsedItems, detectNpcMentions, detectLocationChange } from '../services/narrative-parser';
import { detectFavorChange, checkRelationshipReactions, getRelationshipSummary } from '../services/relationships';
import { buildEncounter, getEnvironmentalClue, getEnvironmentalHazard, harvestMonster } from '../services/encounters';
import { generateHexMap, exploreHex, getPois } from '../services/hexcrawl';
import { advanceAllFactions, generateFaction, getFactionNews } from '../services/factions';
import { Store } from '../services/storage';
import { getStories } from '../data/gameData';

const SPELL_VERBS = ['cast', 'spell', 'fireball', 'bolt', 'hex', 'curse', 'bless', 'heal',
  'summon', 'enchant', 'teleport', 'arcane', 'divine', 'channel', 'invoke', 'conjure'];

export default function GameScreen() {
  const { state, dispatch } = useGame();
  const [drawerOpen, setDrawerOpen] = useState(null);
  const [drawerTab, setDrawerTab] = useState('character');
  const initialNarrationDone = useRef(false);
  const lastActionRef = useRef('');
  const regeneratingRef = useRef(false);
  const [streamingText, setStreamingText] = useState('');
  const [editAction, setEditAction] = useState(null);
  const streamRef = useRef(null);
  const [showHints, setShowHints] = useState(false);
  const [showOracle, setShowOracle] = useState(false);
  const [rollDetails, setRollDetails] = useState(null); // DC transparency display
  const combatCountRef = useRef(0);
  const dialogueCountRef = useRef(0);
  const locationsDiscoveredRef = useRef(new Set());
  const encounterNpcRef = useRef(new Set());
  const [combatState, setCombatState] = useState(null);
  const [shopPanel, setShopPanel] = useState(null);
  const [showContext, setShowContext] = useState(false);
  const [showJournal, setShowJournal] = useState(false);
  const [hexMap, setHexMap] = useState(null);
  const [factionList, setFactionList] = useState([]);
  const combatRef = useRef(null);
  combatRef.current = combatState;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__arcaneCombat = combatState;
    window.__arcaneState = state;
  }, [combatState, state]);

  // Initialize spell slots on game start
  useEffect(() => {
    if (!state.gameStarted || !state.character.class) return;
    const slots = getSpellSlotsForLevel(state.character.class, state.level);
    const hasSlots = Object.values(slots).some(s => s.max > 0);
    if (!hasSlots) {
      // A non-caster (Warrior at level 1, for example) must not inherit the
      // wizard list or carry spells from an older, buggier save.
      if (state.knownSpells.length > 0) dispatch('CLEAR_KNOWN_SPELLS');
      if ((state.spellSlots?.level1?.max || 0) > 0) dispatch('SET_SPELL_SLOTS', slots);
      return;
    }
    const slotsChanged = Object.keys(slots).some(k => (state.spellSlots?.[k]?.max || 0) !== slots[k].max);
    if (slotsChanged) dispatch('SET_SPELL_SLOTS', slots);
    if (state.knownSpells.length > 0) return;
    const pool = [...new Set(getSpellsForClass(state.character.class, Math.min(3, state.level)))];
    const cantrips = pool.filter(name => (getSpell(name)?.level ?? 0) === 0);
    const leveled = pool.filter(name => (getSpell(name)?.level ?? 0) > 0);
    const picks = [...cantrips.slice(0, 3), ...leveled.slice(0, 3)];
    picks.forEach(name => {
      const data = getSpell(name);
      dispatch('ADD_KNOWN_SPELL', {
        name,
        level: data?.level ?? 0,
        school: data?.school || 'evocation',
        prepared: true,
      });
    });
  }, [state.gameStarted, state.character.class, state.level]);

  // Initialize D&D 5e core character fields on game start
  useEffect(() => {
    if (!state.gameStarted || state.skillProficiencies.length > 0) return;
    const { class: charClass, race } = state.character;

    // Skill proficiencies from class
    const classSkills = CLASS_SKILLS[charClass];
    if (classSkills) {
      classSkills.from.slice(0, classSkills.count).forEach(s => dispatch('ADD_SKILL_PROFICIENCY', s));
    }

    // Saving throw proficiencies from class
    const saves = CLASS_SAVES[charClass] || [];
    saves.forEach(s => dispatch('ADD_SAVE_PROFICIENCY', s));

    // Hit dice
    const conMod = Math.floor(((state.character.stats?.con || 10) - 10) / 2);
    const hp = getStartingHP(charClass, conMod);
    dispatch('SET_HIT_DICE', { current: 1, max: 1 });
    if (state.character.hp === 100) { // initial default, not yet set
      dispatch('UPDATE_CHARACTER', { hp, maxHp: hp });
    }

    // Race senses
    const senses = RACE_SENSES[race] || { darkvision: 0, special: null };
    dispatch('SET_SENSES', senses);

    // Languages
    const languages = RACE_LANGUAGES[race] || ['Common'];
    languages.forEach(l => dispatch('ADD_LANGUAGE', l));

    // Proficiency bonus
    dispatch('SET_PROFICIENCY_BONUS', getProficiencyBonus(state.level));

    // Armor Class (base + equipped gear)
    const dexMod = Math.floor(((state.character.stats?.dex || 10) - 10) / 2);
    const armorBonus = Object.values(state.equipment || {}).reduce((sum, item) =>
      sum + (item?.stats?.armor || 0) + (item?.acBonus || 0), 0);
    dispatch('SET_ARMOR_CLASS', 10 + dexMod + armorBonus);

    // Classes map
    dispatch('MULTICLASS', { className: charClass, level: state.level });
  }, [state.gameStarted]);

  // Initial narration — only for a brand-new game. A resumed save already has
  // its opening in history; replaying it would duplicate the scene and spend a
  // full prompt every reload.
  useEffect(() => {
    if (initialNarrationDone.current || !state.gameStarted || state.history.length > 0) return;
    initialNarrationDone.current = true;
    const startNarration = async () => {
      dispatch('SET_LOADING', true);
      try {
        const text = await narrateWithRetry(state, 'look around');
        const { prose, updates, truncated } = parseStateBlock(text);
        if (truncated) {
          dispatch('ADD_SYSTEM', { text: 'The opening scene was cut off before its state block finished. The story will continue, but a few details may be missing.' });
        }
        if (updates.some(u => u.type === 'DAY_BREAK')) {
          dispatch('ADD_DAY_BREAK_MARKER');
        }
        dispatch('ADD_NARRATION', { text: prose || text });
        applyStateUpdates(updates, state);
        parseNarrativeText(prose || text, state);
      } catch {
        dispatch('ADD_NARRATION', {
          text: `You awaken in a strange place. The air is thick with mystery and the scent of adventure. Before you lies a world waiting to be explored. What do you do?`,
        });
      } finally {
        dispatch('SET_LOADING', false);
      }
    };
    startNarration();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Ambient sound follows the saved setting. The engine waits for a user
  // gesture before the browser allows audio to resume.
  useEffect(() => {
    setAmbient(state.ambientSound || 'none');
  }, [state.ambientSound]);

  // Auto-save after every turn
  useEffect(() => {
    if (regeneratingRef.current) return;
    if (state.history.length > 0 && state.screen === 'game') {
      try {
        Store.save(state.username, 'auto', state);
      } catch (err) {
        console.warn('[autosave] failed:', err?.message || err);
      }
    }
  }, [state.history.length, state.screen, state.username]);

  // Track locations for explorer achievement
  useEffect(() => {
    if (state.currentLocation && state.currentLocation !== 'Unknown') {
      locationsDiscoveredRef.current.add(state.currentLocation);
      if (locationsDiscoveredRef.current.size >= 10) {
        checkAchievement('explorer');
      }
      if (locationsDiscoveredRef.current.size >= 5) {
        checkAchievement('wanderer');
      }
    }
  }, [state.currentLocation]);

  // Session recap on load
  useEffect(() => {
    if (!state.gameStarted || state.turn > 0 || state.sessionRecap) return;
    const generateRecap = async () => {
      try {
        const recap = await generateSessionSummary(state);
        if (recap) {
          dispatch('SET_SESSION_RECAP', recap);
          dispatch('ADD_SYSTEM', { text: `Previously: ${recap}` });
        }
      } catch { /* ignore */ }
    };
    generateRecap();
  }, [state.gameStarted]);

  // Initialize factions on game start
  useEffect(() => {
    if (!state.gameStarted || factionList.length > 0) return;
    const archetypes = ['kingdom', 'cult', 'thieves_guild', 'academic_order', 'druidic_circle', 'noble_house'];
    const factions = archetypes.map(a => generateFaction(a));
    setFactionList(factions);
  }, [state.gameStarted]);

  // Advance factions on day change
  useEffect(() => {
    if (state.day <= 1 || factionList.length === 0) return;
    const advanced = advanceAllFactions(factionList);
    setFactionList(advanced);
    const news = getFactionNews(advanced);
    for (const n of news.slice(0, 2)) {
      dispatch('ADD_SYSTEM', { text: `World news: ${n}` });
    }
  }, [state.day]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check holiday on day change
  useEffect(() => {
    const holiday = checkHoliday(state.calendar?.month, state.calendar?.day);
    if (holiday && state.calendar?.holiday !== holiday) {
      dispatch('SET_CALENDAR_HOLIDAY', holiday);
      dispatch('ADD_SYSTEM', { text: `Today is a holiday: ${holiday}` });
    }
  }, [state.day]);

  const checkAchievement = useCallback((id) => {
    const ach = ACHIEVEMENTS[id];
    if (!ach) return;
    dispatch('UNLOCK_ACHIEVEMENT', ach);
  }, [dispatch]);

  const openPanel = useCallback((tab) => {
    setDrawerTab(tab);
    setDrawerOpen('panel');
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(null), []);

  // Keyboard shortcuts
  useEffect(() => {
    const handle = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const tabMap = { 'i': 'inventory', 'c': 'character', 'q': 'quests', 'l': 'codex' };
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (showHints) { setShowHints(false); return; }
        if (showOracle) { setShowOracle(false); return; }
        if (showContext) { setShowContext(false); return; }
        if (showJournal) { setShowJournal(false); return; }
        if (drawerOpen) { closeDrawer(); }
        else { dispatch('SET_MODAL', null); }
      } else if (key === 'h' && e.ctrlKey) {
        e.preventDefault();
        setShowHints(h => !h);
      } else if (key === 'o' && e.ctrlKey) {
        e.preventDefault();
        setShowOracle(o => !o);
      } else if (tabMap[key]) {
        if (drawerOpen === 'panel' && drawerTab === tabMap[key]) {
          closeDrawer();
        } else {
          openPanel(tabMap[key]);
        }
        e.preventDefault();
      } else if (key === 'w') {
        setShowContext(w => !w);
        e.preventDefault();
      } else if (key === 'n') {
        setShowJournal(j => !j);
        e.preventDefault();
      } else if (key === 'b') {
        openPanel('spells');
        e.preventDefault();
      } else if (key === 'd') {
        dispatch('SET_MODAL', state.activeModal === 'dice' ? null : 'dice');
        e.preventDefault();
      } else if (key === 'm') {
        dispatch('SET_MODAL', state.activeModal === 'map' ? null : 'map');
        e.preventDefault();
      } else if (key === 'j') {
        dispatch('SET_MODAL', state.activeModal === 'journal' ? null : 'journal');
        e.preventDefault();
      } else if (key === 's' && e.ctrlKey) {
        e.preventDefault();
        dispatch('SET_MODAL', state.activeModal === 'save' ? null : 'save');
      } else if (key === 'a' && e.ctrlKey) {
        e.preventDefault();
        dispatch('SET_MODAL', state.activeModal === 'achievements' ? null : 'achievements');
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [state.activeModal, dispatch, drawerOpen, drawerTab, closeDrawer, openPanel, showHints, showOracle, showContext, showJournal]);

  const applyStateUpdates = useCallback((updates, currentState) => {
    for (const u of updates) {
      switch (u.type) {
        case 'QUEST_UPDATE':
          dispatch('ADD_QUEST', { title: u.title, status: u.status, objectives: u.detail ? [{ text: u.detail, done: u.status === 'completed' }] : [] });
          if (u.status === 'completed') checkAchievement('savior');
          break;
        case 'FLAG':
          dispatch('SET_FLAG', { key: u.key, value: u.value });
          if (u.key === 'act_transition') dispatch('SET_ACT', parseInt(u.value, 10) || 2);
          break;
        case 'SCENE_TYPE':
          dispatch('SET_SCENE_TYPE', u.value);
          break;
        case 'LOCATION':
          dispatch('SET_LOCATION', u.value);
          break;
        case 'NPC':
          dispatch('ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: u.description } });
          checkCodexMilestone();
          break;
        case 'ITEM':
          generateItem(currentState, u.description).then(item => {
            if (item) dispatch('ADD_ITEM', { ...item, identified: false });
          });
          break;
        case 'XP': {
          const actMult = currentState.act === 3 ? 2 : currentState.act === 2 ? 1.5 : 1;
          dispatch('ADD_XP', Math.floor(u.amount * actMult));
          break;
        }
        case 'PUZZLE':
          dispatch('ADD_PUZZLE_NODE', { id: u.value.toLowerCase().replace(/[^a-z0-9]+/g, '_'), description: u.value });
          break;
        case 'END_GAME':
          dispatch('SET_TOAST', 'Your adventure has reached its end. Save to preserve your legend.');
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
          break;
        case 'BEAT':
          dispatch('SET_FLAG', { key: `beat_${u.value.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, value: true });
          break;
        case 'REPUTATION':
          dispatch('SET_REPUTATION', { faction: u.faction, delta: u.delta });
          break;
        case 'COMPANION':
          dispatch('ADD_COMPANION', { name: u.name, bond: u.bond || 0, description: '' });
          dispatch('ADD_CODEX', { category: 'npcs', entry: { name: u.name, description: `Companion. Bond: ${u.bond || 0}` } });
          break;
        case 'WILD_MAGIC': {
          const surge = getWildSurge();
          dispatch('ADD_SYSTEM', { text: `Wild magic surge! ${surge}` });
          break;
        }
        case 'FUMBLE': {
          const fumble = getFumbleResult(u.roll || Dice.d20().result);
          dispatch('ADD_SYSTEM', { text: `Fumble! ${fumble}` });
          break;
        }
        case 'NEAR_DEATH': {
          dispatch('ADD_SYSTEM', { text: u.consequence || 'You narrowly escape death — but at a cost.' });
          dispatch('SET_TOAST', 'You were defeated. Your story continues...');
          setTimeout(() => dispatch('SET_TOAST', null), 5000);
          checkAchievement('survivor');
          break;
        }
        case 'DAY_BREAK': {
          dispatch('INCREMENT_DAY');
          dispatch('SET_TIME', 'morning');
          dispatch('CONSUME_RESOURCES');
          dispatch('TICK_CONDITIONS');
          dispatch('ADVANCE_CALENDAR', 1);
          // Rest heal
          if (currentState.character.hp < currentState.character.maxHp) {
            const healAmt = Math.floor(currentState.character.maxHp * 0.3);
            dispatch('UPDATE_CHARACTER', { hp: Math.min(currentState.character.maxHp, currentState.character.hp + healAmt) });
          }
          const dawn = resolveDawnCurses(currentState);
          (dawn.revealIds || []).forEach(id => dispatch('REVEAL_CURSE', id));
          if (dawn.goldLoss) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -dawn.goldLoss });
          if (dawn.hpLoss) dispatch('UPDATE_CHARACTER', { hp: Math.max(0, currentState.character.hp - dawn.hpLoss) });
          dawn.messages.forEach(message => dispatch('ADD_SYSTEM', { text: `Curse: ${message}` }));
          break;
        }
        case 'CRAFT':
          dispatch('ADD_CRAFTING_MATERIAL', { name: u.component, description: u.component });
          break;
        case 'TIME':
          dispatch('SET_TIME', u.value);
          break;
        case 'WEATHER':
          dispatch('SET_WEATHER', u.value);
          break;
        // New update types
        case 'DEATH_SAVES_START':
          dispatch('ADD_SYSTEM', { text: 'You are dying. Roll death saves (3 successes before 3 failures).' });
          dispatch('RESET_DEATH_SAVES');
          break;
        case 'DEATH_SAVES_RESULT':
          dispatch('ADD_DEATH_SAVE', { success: u.success > 0 });
          break;
        case 'STABLE':
          dispatch('STABILIZE_CHARACTER');
          dispatch('ADD_SYSTEM', { text: 'You have stabilized. You cling to life, but are barely conscious.' });
          break;
        case 'CONDITION':
          if (u.remove) {
            dispatch('REMOVE_CONDITION', u.name);
          } else {
            dispatch('ADD_CONDITION', { name: u.name, source: u.source || 'unknown', duration: u.duration || 1 });
          }
          break;
        case 'CONDITION_TICK':
          dispatch('TICK_CONDITIONS');
          break;
        case 'RESOURCE':
          dispatch('ADJUST_RESOURCE', { resource: u.name, delta: u.delta });
          break;
        case 'LOOT': {
          const loot = generateLoot({ level: currentState.level, rarity: u.rarity });
          const lootItems = loot.items;
          for (const item of lootItems) {
            dispatch('ADD_ITEM', item);
          }
          const gold = u.gold || loot.gold || 0;
          if (gold > 0) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: gold });
          dispatch('ADD_SYSTEM', { text: `Found: ${lootItems.map(i => lootLabel(i)).join(', ') || 'an item'}${gold ? ` + ${gold} gold` : ''}` });
          if (currentState.inventory.length >= 20) checkAchievement('collector');
          break;
        }
        case 'ROLL':
          setRollDetails(u);
          setTimeout(() => setRollDetails(null), 8000);
          break;
        case 'REST': {
          const { restType, interrupted } = u;
          let cursedRest = false;
          if (restType === 'long') {
            const restCurses = resolveRestCurses(currentState, {
              character: effectiveCharacter(currentState),
              proficiencyBonus: currentState.proficiencyBonus,
              saveProficiencies: currentState.saveProficiencies,
              bonus: saveBonus(currentState),
            });
            for (const result of restCurses) {
              if (result.reveal) dispatch('REVEAL_CURSE', result.curse.id);
              dispatch('ADD_SYSTEM', { text: `${result.curse.name}: ${describeCheck(result.save)}` });
              if (!result.save.success) {
                cursedRest = true;
                dispatch('ADD_CONDITION', { name: 'exhausted', duration: 1, source: result.curse.name });
              }
            }
            if (!interrupted && !cursedRest) {
              const fullHeal = currentState.character.maxHp - currentState.character.hp;
              if (fullHeal > 0) dispatch('UPDATE_CHARACTER', { hp: currentState.character.maxHp });
              dispatch('REMOVE_CONDITION', 'exhausted');
              dispatch('ADD_SYSTEM', { text: 'Long rest complete. You feel fully restored.' });
            } else if (cursedRest) {
              dispatch('ADD_SYSTEM', { text: 'Your sleep is plagued by nightmares. The long rest grants no benefit.' });
            } else {
              dispatch('ADD_SYSTEM', { text: 'Your rest was interrupted! You recover only partially.' });
              const partialHeal = Math.floor((currentState.character.maxHp - currentState.character.hp) * 0.3);
              if (partialHeal > 0) dispatch('UPDATE_CHARACTER', { hp: currentState.character.hp + partialHeal });
            }
          } else {
            dispatch('ADD_SYSTEM', { text: 'Short rest complete. You catch your breath.' });
            const shortHeal = Math.floor(currentState.character.maxHp * 0.15);
            dispatch('UPDATE_CHARACTER', { hp: Math.min(currentState.character.maxHp, currentState.character.hp + shortHeal) });
          }
          break;
        }
        case 'PROGRESS':
          dispatch('UPDATE_PROGRESS_TRACK', { id: u.id, progress: u.progress });
          if (u.progress >= u.max) {
            dispatch('COMPLETE_PROGRESS_TRACK', u.id);
            dispatch('ADD_SYSTEM', { text: `Progress complete: ${u.id.replace(/_/g, ' ')}` });
          }
          break;
        case 'TWIST':
          dispatch('ADD_SYSTEM', { text: `Unexpected turn: ${u.description}` });
          break;
        case 'ACHIEVEMENT':
          dispatch('UNLOCK_ACHIEVEMENT', { id: u.id, name: u.name, description: '' });
          break;
        case 'FACTION':
          dispatch('SET_FACTION_STANDING', { name: u.name, standing: u.delta || 0 });
          break;
        // New feature handlers
        case 'NPC_MEMORY':
          dispatch('NPC_MEMORY', { name: u.name, text: u.knowledge || '', knowledge: u.knowledge });
          if (u.relationship) dispatch('UPDATE_NPC_RELATIONSHIP', { name: u.name, delta: u.relationship });
          break;
        case 'NPC_VOICE':
          dispatch('SET_NPC_VOICE', { name: u.name, tone: u.tone, vocabulary: u.vocabulary, mannerisms: u.mannerisms });
          break;
        case 'SPELL_SLOT':
        case 'SPELL_PREPARE':
          // Spell slots and preparation are engine-owned. The narrator cannot
          // spend or change them through state updates.
          break;
        case 'READY_ACTION':
          dispatch('SET_READY_ACTION', { action: u.action, trigger: u.trigger });
          dispatch('ADD_SYSTEM', { text: `Readied: ${u.action} when ${u.trigger}` });
          break;
        case 'DOWNTIME':
          dispatch('ADD_DOWNTIME_ACTIVITY', { activity: u.activity, target: u.target || 5 });
          dispatch('UPDATE_DOWNTIME', { activity: u.activity, progress: u.progress || 0 });
          break;
        case 'DOWNTIME_COMPLETE':
          dispatch('COMPLETE_DOWNTIME', u.activity);
          dispatch('ADD_SYSTEM', { text: `Downtime complete: ${u.activity} — ${u.reward || 'Done!'}` });
          break;
        case 'MORALE':
          dispatch('SET_MORALE', { name: u.name, morale: u.morale, disposition: u.disposition });
          break;
        case 'SOCIAL_COMBAT_START':
          dispatch('START_SOCIAL_COMBAT', { opponent: u.opponent, stakes: u.stakes });
          dispatch('ADD_SYSTEM', { text: `Social combat: vs ${u.opponent}. Stakes: ${u.stakes}` });
          break;
        case 'SOCIAL_COMBAT':
          dispatch('UPDATE_SOCIAL_COMBAT', { delta: u.delta });
          break;
        case 'SOCIAL_COMBAT_END':
          dispatch('ADD_SYSTEM', { text: `Social combat ended: ${u.result}` });
          dispatch('END_SOCIAL_COMBAT');
          break;
        case 'LORE_FRAGMENT':
          dispatch('ADD_LORE_FRAGMENT', { id: u.id, theme: u.theme, pieces: u.pieces });
          break;
        case 'LORE_PIECE':
          dispatch('REVEAL_LORE_PIECE', u.id);
          dispatch('ADD_SYSTEM', { text: `Lore discovered: ${u.text?.slice(0, 80)}...` });
          break;
        case 'LORE_COMPLETE':
          dispatch('ADD_SYSTEM', { text: `Lore complete: ${u.id.replace(/_/g, ' ')}` });
          break;
        case 'TRAP':
          dispatch('ADD_TRAP', { id: u.id, name: u.name, type: u.trapType, dc: u.dc });
          break;
        case 'TRAP_DETECT':
          dispatch('DETECT_TRAP', u.id);
          dispatch('ADD_SYSTEM', { text: `Trap detected: ${u.id}` });
          break;
        case 'TRAP_DISARM':
          if (u.success) {
            dispatch('DISARM_TRAP', u.id);
            dispatch('ADD_SYSTEM', { text: 'Trap disarmed!' });
          } else {
            dispatch('ADD_SYSTEM', { text: 'Failed to disarm trap! It triggers!' });
          }
          break;
        case 'ARC_TENSION':
          dispatch('ADVANCE_TENSION', u.tension || 1);
          if (u.reason) dispatch('ADD_SYSTEM', { text: `Tension rises: ${u.reason}` });
          break;
        case 'ARC_MILESTONE':
          dispatch('ADD_MILESTONE', u.description);
          break;
        case 'PLAYER_CHOICE':
          dispatch('RECORD_CHOICE', { choice: u.choice, consequence: u.consequence });
          break;
        case 'CHOICE_CONSEQUENCE':
          dispatch('ADD_SYSTEM', { text: `Past choice echoes: ${u.description}` });
          dispatch('RESOLVE_CHOICE', u.turn);
          break;
        case 'RULE':
          dispatch('SET_RULE', { key: u.key, rule: u.rule });
          break;
        case 'COMPANION_REACT':
          dispatch('ADD_SYSTEM', { text: `${u.name}: "${u.reaction}"` });
          break;
        case 'LEGACY':
          dispatch('UPDATE_LEGACY_WORLD', { key: u.key, value: u.value });
          break;
        case 'GOAL_UPDATE':
          dispatch('UPDATE_GOAL_STATUS', { id: u.id, status: u.status, resolution: u.resolution || '' });
          if (u.status === 'completed') {
            dispatch('ADD_SYSTEM', { text: `Goal completed: ${u.resolution || u.id}` });
          } else if (u.status === 'sidetracked') {
            dispatch('ADD_SYSTEM', { text: `Goal sidetracked: ${u.resolution || 'The story went elsewhere'}` });
          }
          break;
        case 'SET_PROFICIENCY_BONUS':
          dispatch('SET_PROFICIENCY_BONUS', u.payload);
          break;
        case 'ADD_SKILL_PROFICIENCY':
          dispatch('ADD_SKILL_PROFICIENCY', u.payload);
          break;
        case 'SET_EXHAUSTION':
          dispatch('SET_EXHAUSTION', u.payload);
          break;
        case 'ADD_DAMAGE_RESISTANCE':
          dispatch('ADD_DAMAGE_RESISTANCE', u.payload);
          break;
        case 'ADD_DAMAGE_VULNERABILITY':
          dispatch('ADD_DAMAGE_VULNERABILITY', u.payload);
          break;
        case 'ADD_DAMAGE_IMMUNITY':
          dispatch('ADD_DAMAGE_IMMUNITY', u.payload);
          break;
        case 'CONCENTRATION_CHECK':
          dispatch('CONCENTRATION_CHECK', { dc: u.dc, damage: u.damage });
          break;
        case 'COVER':
          dispatch('COVER', u.value);
          break;
        case 'ADD_FEAT':
          dispatch('ADD_FEAT', u.payload);
          break;
        case 'ADD_LANGUAGE':
          dispatch('ADD_LANGUAGE', u.payload);
          break;
        case 'SET_ARMOR_CLASS':
          dispatch('SET_ARMOR_CLASS', u.payload);
          break;
        case 'SET_ARMOR_TYPE':
          dispatch('SET_ARMOR_TYPE', u.payload);
          break;
        case 'SET_SHIELD':
          dispatch('SET_SHIELD', u.payload);
          break;
        case 'SET_CONCENTRATING':
          dispatch('SET_CONCENTRATING', u.payload);
          break;
        case 'SPEND_HIT_DICE':
          dispatch('SPEND_HIT_DICE', u.payload);
          break;
        default:
          break;
      }
    }
  }, [dispatch, checkAchievement]);

  const checkCodexMilestone = useCallback(() => {
    const total = (state.codex?.npcs?.length || 0) + (state.codex?.locations?.length || 0) + (state.codex?.factions?.length || 0) + (state.codex?.terms?.length || 0);
    if (total >= 20) checkAchievement('lorekeeper');
  }, [state.codex, checkAchievement]);

  const detectSceneType = useCallback((text, cmd) => {
    const combatWords = ['attack', 'strike', 'fight', 'slash', 'stab', 'shoot', 'combat', 'battle', 'weapon', 'sword', 'bow', 'spell', 'fireball', 'bolt'];
    const dialogueWords = ['talk', 'speak', 'ask', 'tell', 'say', 'reply', 'respond', 'convince', 'persuade', 'discuss'];
    const downtimeWords = ['rest', 'sleep', 'camp', 'meditate', 'craft', 'repair', 'heal', 'recover', 'wait'];
    const combined = (cmd + ' ' + text).toLowerCase();
    if (combatWords.some(w => combined.includes(w))) return 'combat';
    if (dialogueWords.some(w => combined.includes(w))) return 'dialogue';
    if (downtimeWords.some(w => combined.includes(w))) return 'downtime';
    return 'exploration';
  }, []);

  const parseNarrativeText = useCallback((text, currentState) => {
    // Auto-sync inventory: detect items acquired through natural language
    const acquired = detectAcquiredItems(text, currentState.inventory);
    for (const found of acquired) {
      dispatch('ADD_ITEM', { ...found.item, identified: false });
      dispatch('ADD_SYSTEM', { text: `Acquired: ${lootLabel({ ...found.item, identified: false })}` });
    }

    // Detect used/consumed items
    const used = detectUsedItems(text, currentState.inventory);
    for (const itemName of used) {
      const idx = currentState.inventory.findIndex(i => i.name.toLowerCase() === itemName.toLowerCase());
      if (idx >= 0) {
        dispatch('REMOVE_ITEM', currentState.inventory[idx].id || idx);
      }
    }

    // Explicit [ITEM] tag support (existing)
    const itemMatch = text.match(/\[ITEM\]\s*(.+)/i);
    if (itemMatch) {
      generateItem(currentState, itemMatch[1]).then(item => {
        if (item) dispatch('ADD_ITEM', { ...item, identified: false });
      });
    }

    // Auto-detect NPC mentions
    const npcMentions = detectNpcMentions(text, currentState.codex?.npcs || []);
    for (const mention of npcMentions) {
      const existing = (currentState.codex?.npcs || []).find(n => n.name.toLowerCase() === mention.name.toLowerCase());
      if (!existing) {
        dispatch('ADD_CODEX', { category: 'npcs', entry: { name: mention.name, description: mention.context || `Met near ${currentState.currentLocation}` } });
      }
    }

    // Location detection
    const newLocation = detectLocationChange(text);
    if (newLocation && newLocation !== currentState.currentLocation && newLocation !== 'Unknown') {
      dispatch('SET_LOCATION', newLocation);
      const exists = (currentState.codex?.locations || []).find(l => l.name.toLowerCase() === newLocation.toLowerCase());
      if (!exists) {
        dispatch('ADD_CODEX', { category: 'locations', entry: { name: newLocation, description: `Discovered during your travels.` } });
      }
    }

    // Explicit tags
    const npcMatch = text.match(/\[NPC\]\s*(.+?):\s*(.+)/i);
    if (npcMatch) {
      dispatch('ADD_CODEX', { category: 'npcs', entry: { name: npcMatch[1].trim(), description: npcMatch[2].trim() } });
    }
    const locMatch = text.match(/\[LOCATION\]\s*(.+?):\s*(.+)/i);
    if (locMatch) {
      dispatch('ADD_CODEX', { category: 'locations', entry: { name: locMatch[1].trim(), description: locMatch[2].trim() } });
      dispatch('SET_LOCATION', locMatch[1].trim());
    }
    generateCodexEntries(currentState, text).then(entries => {
      entries.forEach(entry => {
        dispatch('ADD_CODEX', { category: entry.category, entry: { name: entry.name, description: entry.description } });
      });
    });
    if (text.length > 100) {
      const xpGain = Math.min(20, Math.floor(text.length / 50) + Math.floor(Math.random() * 5));
      dispatch('ADD_XP', xpGain);
    }
    checkCodexMilestone();
  }, [dispatch, checkCodexMilestone]);

  // Passive perception check on narration (#13)
  const checkPassivePerception = useCallback((text) => {
    const pp = computePassivePerception(effectiveStats(state)) + skillBonus(state, 'perception');
    // Look for "[PERCEPTION]" tags in text
    const percMatch = text.match(/\[PERCEPTION\]\s*(.+)/i);
    if (percMatch) {
      dispatch('ADD_SYSTEM', { text: `(Passive Perception ${pp}): ${percMatch[1]}` });
    }
  }, [state, dispatch]);

  // Core AI call
  const executeAction = useCallback((cmd, baseState, extra = {}) => {
    dispatch('SET_LOADING', true);
    setStreamingText('');

    // Push undo state before executing
    dispatch('PUSH_UNDO_STATE', { state: baseState });

    let resolveDone;
    const donePromise = new Promise(resolve => { resolveDone = resolve; });

    const stream = narrateStreamWithRetry(baseState, cmd, {
      check: extra.check,
      spellCast: extra.spellCast,
      onChunk(_chunk, fullText) {
        setStreamingText(stripNarrativeArtifacts(fullText));
      },
      onDone(fullText) {
        setStreamingText('');
        dispatch('SET_LOADING', false);

        if (!fullText.trim()) {
          dispatch('ADD_NARRATION', { text: '...' });
          resolveDone();
          return;
        }

        const { prose, updates, truncated } = parseStateBlock(fullText);

        if (truncated) {
          dispatch('ADD_SYSTEM', { text: 'The Game Master\'s reply was cut off before its state block finished. Some changes may be missing — try again if the story feels inconsistent.' });
        }

        if (!extra.skipStateUpdates && updates.some(u => u.type === 'DAY_BREAK')) {
          dispatch('ADD_DAY_BREAK_MARKER');
        }

        checkPassivePerception(prose || fullText);
        dispatch('ADD_NARRATION', { text: prose || fullText });
        if (!extra.skipStateUpdates) applyStateUpdates(updates, baseState);

        const sceneSet = updates.find(u => u.type === 'SCENE_TYPE');
        if (!sceneSet) {
          dispatch('SET_SCENE_TYPE', detectSceneType(prose || fullText, cmd));
        }

        // Weather effects check (#22)
        const weatherEffects = getWeatherEffects(baseState.weather);
        if (weatherEffects.visibility < -3) {
          dispatch('ADD_SYSTEM', { text: `Weather: ${weatherEffects.description}` });
        }

        // NPC Memory recording (#1) — detect NPC mentions in narration
        const codexNpcs = baseState.codex?.npcs || [];
        for (const npc of codexNpcs) {
          if ((prose || fullText).toLowerCase().includes(npc.name.toLowerCase())) {
            if (!encounterNpcRef.current.has(npc.name)) {
              encounterNpcRef.current.add(npc.name);
              dispatch('NPC_MEMORY', { name: npc.name, text: `First encounter at ${baseState.currentLocation}`, knowledge: `met at ${baseState.currentLocation}` });
              if (!baseState.npcVoices[npc.name]) {
                const voice = getRandomVoice(npc.name);
                dispatch('SET_NPC_VOICE', { name: npc.name, tone: voice.tone, vocabulary: voice.vocabulary, mannerisms: voice.mannerisms });
              }
            }
            dispatch('NPC_MEMORY', { name: npc.name, text: (prose || fullText).slice(0, 200), knowledge: '' });

            // Favorability tracking: detect if player action is friendly/hostile toward this NPC
            const favorDelta = detectFavorChange(cmd, npc.name);
            if (favorDelta !== 0) {
              dispatch('UPDATE_NPC_RELATIONSHIP', { name: npc.name, delta: favorDelta });
            }
          }
        }

        // Proactive NPC reactions based on relationship scores
        const reactions = checkRelationshipReactions(baseState.npcMemory, baseState.currentLocation);
        for (const reaction of reactions) {
          dispatch('ADD_SYSTEM', { text: reaction });
        }

        // Morale check in combat (#10)
        if ((sceneType === 'combat' || (sceneSet && sceneSet.value === 'combat')) && Object.keys(baseState.moraleState || {}).length > 0) {
          for (const [name, m] of Object.entries(baseState.moraleState)) {
            const breakCheck = checkMoraleBreak(m.morale, 1, Object.keys(baseState.moraleState).length);
            if (breakCheck.broken) {
              dispatch('ADD_SYSTEM', { text: breakCheck.description });
              dispatch('UPDATE_MORALE', { name, delta: -5 });
            }
          }
        }

        // Campaign arc tension tracking (#2)
        if (baseState.turn > 0 && baseState.turn % 10 === 0 && !updates.some(u => u.type === 'ARC_TENSION')) {
          const currentTension = baseState.campaignArc?.tension || 0;
          if (currentTension < 10) {
            dispatch('ADVANCE_TENSION', 1);
          }
        }

        // Passive perception trap detection (#12)
        const pp = computePassivePerception(effectiveStats(baseState)) + skillBonus(baseState, 'perception');
        const undetectedTraps = (baseState.activeTraps || []).filter(t => !t.detected);
        for (const trap of undetectedTraps) {
          if (pp >= trap.dc) {
            dispatch('DETECT_TRAP', trap.id);
            dispatch('ADD_SYSTEM', { text: `(Passive Perception ${pp}) You notice ${trap.name}! ${(trap.clues || ['Something is off...'])[0]}` });
          }
        }

        // Check ready action trigger (#7)
        if (baseState.readyAction) {
          const prose_lower = (prose || fullText).toLowerCase();
          const trigger_lower = baseState.readyAction.trigger.toLowerCase();
          if (prose_lower.includes(trigger_lower) && baseState.readyAction.expiresTurn >= baseState.turn) {
            dispatch('ADD_SYSTEM', { text: `Reaction triggered: ${baseState.readyAction.action}!` });
            dispatch('CLEAR_READY_ACTION');
          } else if (baseState.readyAction.expiresTurn < baseState.turn) {
            dispatch('ADD_SYSTEM', { text: `Ready action expired: ${baseState.readyAction.action}` });
            dispatch('CLEAR_READY_ACTION');
          }
        }

        parseNarrativeText(prose || fullText, baseState);

        // Random twist check (#17)
        if (Math.random() < 0.08) {
          const biome = baseState.currentLocation.toLowerCase().includes('forest') ? 'forest'
            : baseState.currentLocation.toLowerCase().includes('dungeon') || baseState.currentLocation.toLowerCase().includes('cave') ? 'dungeon'
            : baseState.currentLocation.toLowerCase().includes('town') || baseState.currentLocation.toLowerCase().includes('market') ? 'town'
            : 'forest';
          const encounter = getRandomEncounter(biome);
          dispatch('ADD_SYSTEM', { text: `Random encounter: ${encounter}` });
        }

        // Track for achievements
        const sceneType = sceneSet ? sceneSet.value : detectSceneType(prose || fullText, cmd);
        if (sceneType === 'combat') {
          combatCountRef.current++;
          if (combatCountRef.current === 1) checkAchievement('first_blood');
          if (combatCountRef.current >= 10) checkAchievement('beastmaster');
        }
        if (sceneType === 'dialogue') {
          dialogueCountRef.current++;
          if (dialogueCountRef.current >= 5) checkAchievement('diplomat');
        }

        // Level checks
        if (baseState.level >= 5) checkAchievement('champion');
        if (baseState.level >= 10) checkAchievement('legend');

        // Wealth check
        if ((baseState.resources?.gold || 0) >= 500) checkAchievement('wealthy');

        // Background AI GM: reads narrative, catches missed state changes.
        // Engine-owned transactions (spells, item charges, temple rites,
        // combat) already applied their mechanics; do not apply them twice.
        if (!extra.skipStateUpdates) backgroundGmCheck(prose || fullText, baseState, cmd).then(bgResult => {
          if (bgResult.updates && bgResult.updates.length > 0) {
            applyStateUpdates(bgResult.updates, baseState);
          }
          if (bgResult.hiddenQuery) {
            // Resolve hidden query in background — the resolution may inform future turns
            resolveHiddenQuery(bgResult.hiddenQuery, prose || fullText, baseState).then(resolution => {
              if (resolution) {
                dispatch('ADD_SYSTEM', { text: `(GM note: ${resolution})` });
              }
            }).catch(() => {});
          }
        }).catch(() => {});

        resolveDone();
      },
      onError(err) {
        setStreamingText('');
        dispatch('SET_LOADING', false);
        const msg = err.message || 'unknown error';
        if (msg.includes('stopped before any response')) {
          dispatch('ADD_SYSTEM', { text: 'Generation stopped.' });
        } else if (msg.includes('timed out') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
          dispatch('ADD_SYSTEM', { text: 'The Game Master cannot be reached. Check that the local model is running (G:\\start-model.bat), then try again.' });
        } else {
          dispatch('ADD_SYSTEM', { text: `Error: ${msg}` });
        }
        resolveDone();
      },
    });

    streamRef.current = stream;
    return donePromise;
  }, [dispatch, applyStateUpdates, detectSceneType, parseNarrativeText, checkPassivePerception, checkAchievement]);

  const handleStop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.abort();
      streamRef.current = null;
    }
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

  const finishCombatVictory = useCallback((updated) => {
    const rewards = getCombatRewards(updated);
    if (rewards.xp) dispatch('ADD_XP', rewards.xp);
    if (rewards.gold) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: rewards.gold });
    (rewards.items || []).forEach(item => dispatch('ADD_ITEM', item));
    dispatch('ADD_SYSTEM', { text: `Victory! +${rewards.xp || 0} XP, +${rewards.gold || 0} gold${rewards.items?.length ? `, loot: ${rewards.items.map(i => lootLabel(i)).join(', ')}` : ''}` });
    if (updated.playerHp < state.character.hp) dispatch('UPDATE_CHARACTER', { hp: updated.playerHp });
    const killCurses = resolveKillCurses(state, {
      character: effectiveCharacter(state),
      proficiencyBonus: state.proficiencyBonus,
      saveProficiencies: state.saveProficiencies,
      bonus: saveBonus(state),
    });
    for (const result of killCurses) {
      if (result.reveal) dispatch('REVEAL_CURSE', result.curse.id);
      if (result.save) {
        dispatch('ADD_SYSTEM', { text: `${result.curse.name}: ${describeCheck(result.save)}${result.damage ? ` — you take ${result.damage} ${result.damageType} damage.` : ''}` });
        if (result.damage > 0) dispatch('UPDATE_CHARACTER', { hp: Math.max(0, state.character.hp - result.damage) });
      }
    }
    setCombatState(null);
  }, [state, dispatch]);

  const applySpellOutcome = useCallback((result) => {
    const messages = [];
    let combatState = null;
    let combatEnded = false;
    if (result.healing) {
      const hp = Math.min(state.character.maxHp, state.character.hp + result.healing);
      dispatch('UPDATE_CHARACTER', { hp });
      messages.push(`Restored ${result.healing} HP (${hp}/${state.character.maxHp}).`);
    }
    if (result.damage && combatRef.current?.active) {
      const cbt = combatRef.current;
      const target = cbt.enemies.find(e => !e.defeated && e.hp > 0);
      if (target) {
        let damage = result.damage;
        if (result.attack) {
          const targetAc = target.ac || 10;
          const hit = result.attack.critical || (result.attack.total >= targetAc && !result.attack.fumble);
          if (!hit) {
            damage = 0;
            messages.push(`${target.name} evades the spell (attack ${result.attack.total} vs AC ${targetAc}).`);
          }
        }
        if (result.save) {
          const saveRoll = rollD20();
          const saved = saveRoll.total >= (result.saveDC || 10);
          if (saved) damage = result.data?.half ? Math.floor(damage / 2) : 0;
          messages.push(`${target.name} ${saved ? 'saves' : 'fails'} (d20 ${saveRoll.total} vs DC ${result.saveDC}).`);
        }
        if (damage > 0) {
          const newHp = Math.max(0, target.hp - damage);
          const updated = {
            ...cbt,
            enemies: cbt.enemies.map(e => e.id === target.id ? { ...e, hp: newHp, defeated: newHp <= 0 } : e),
            initiativeOrder: cbt.initiativeOrder.map(e => e.id === target.id ? { ...e, hp: newHp, isDown: newHp <= 0 } : e),
          };
          messages.push(`${target.name} takes ${damage} ${result.damageType} damage.`);
          const ended = checkCombatEnd(updated);
          if (ended === 'victory') {
            combatEnded = true;
            finishCombatVictory(updated);
          } else {
            combatState = updated;
            setCombatState(updated);
          }
        } else if (result.save && damage === 0) {
          messages.push(`${target.name} takes no damage.`);
        }
      }
    }
    const effect = result.effect;
    if (effect) {
      if (effect.kind === 'buff') {
        dispatch('ADD_BUFF', {
          id: `spell_${(result.data?.name || 'buff').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          name: result.data?.name || 'Spell buff',
          ac: effect.ac || 0,
          rounds: /minute|hour|8 hours/.test(effect.duration || '') ? 10 : 1,
          concentration: !!result.data?.concentration,
          resistance: effect.resistance,
          note: result.data?.description || '',
        });
        messages.push(`${result.data?.name || 'A spell'} is active${effect.ac ? ` (+${effect.ac} AC)` : ''}.`);
      } else if (effect.kind === 'temp_hp') {
        dispatch('ADD_BUFF', {
          id: `temphp_${(result.data?.name || 'spell').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          name: result.data?.name || 'Temporary hit points',
          ac: 0,
          rounds: /hour/.test(effect.duration || '') ? 10 : 5,
          note: `${effect.value || 0} temporary HP`,
        });
        messages.push(`${effect.value || 0} temporary hit points granted.`);
      } else if (effect.kind === 'condition') {
        dispatch('ADD_CONDITION', { name: effect.condition, duration: /minute/.test(effect.duration || '') ? 10 : 1, source: result.data?.name || 'spell' });
        messages.push(`${effect.condition} applied.`);
      } else if (effect.kind === 'cleanse') {
        (effect.conditions || []).forEach(c => dispatch('REMOVE_CONDITION', c));
        messages.push('Conditions cleansed.');
      } else if (effect.kind === 'stabilize') {
        dispatch('STABILIZE_CHARACTER');
        messages.push('The creature is stabilized.');
      } else if (effect.kind === 'bonus' || effect.kind === 'bonus_damage') {
        dispatch('ADD_BUFF', {
          id: `buff_${(result.data?.name || 'spell').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          name: result.data?.name || 'Spell effect',
          ac: 0,
          rounds: /minute|hour/.test(effect.duration || '') ? 10 : 1,
          concentration: !!result.data?.concentration,
          note: effect.dice ? `${effect.dice} ${effect.scope || 'bonus'}` : '',
        });
        messages.push(`${result.data?.name || 'A spell'} is active.`);
      } else if (effect.kind === 'utility') {
        messages.push(effect.text || '');
      } else if (effect.kind === 'light') {
        messages.push('Magical light blooms around you.');
      } else if (effect.kind === 'detect_magic') {
        messages.push('You sense the presence of magic nearby.');
      } else if (effect.kind === 'teleport') {
        messages.push('Space folds; you step through.');
      } else if (effect.kind === 'omen') {
        messages.push('An omen takes shape.');
      }
    }
    if (result.data?.concentration) dispatch('SET_CONCENTRATING', result.data.name);
    return { messages: messages.filter(Boolean), combatState, combatEnded };
  }, [state, dispatch, finishCombatVictory]);

  const advanceCombatAfterSpell = useCallback((combatState) => {
    if (!combatState?.active) return;
    nextTurn(combatState);
    const monsterResult = executeMonsterTurn(combatState);
    if (!monsterResult?.state) return;
    dispatch('ADD_SYSTEM', { text: monsterResult.narrative || 'The enemy acts.' });
    const ended = checkCombatEnd(monsterResult.state);
    if (ended === 'victory') {
      finishCombatVictory(monsterResult.state);
    } else if (ended === 'defeat') {
      dispatch('ADD_SYSTEM', { text: 'You have been defeated! Death saves begin...' });
      dispatch('RESET_DEATH_SAVES');
      dispatch('UPDATE_CHARACTER', { hp: 0 });
      setCombatState(null);
    } else {
      setCombatState(monsterResult.state);
    }
  }, [dispatch, finishCombatVictory]);

  const handleSpellCast = useCallback(async (spellName, rawCmd, castLevel = null) => {
    if (combatRef.current?.active && !isPlayerTurn(combatRef.current)) {
      dispatch('ADD_SYSTEM', { text: 'It is not your turn.' });
      return;
    }
    const cast = canCastSpell(state, spellName);
    if (!cast.ok) {
      dispatch('ADD_SYSTEM', { text: cast.reason });
      return;
    }
    const data = cast.data;
    let slotLevel = cast.slotLevel;
    if (castLevel && castLevel > (data.level || 0)) {
      const requested = state.spellSlots?.[`level${castLevel}`];
      if (!requested || requested.used >= requested.max) {
        dispatch('ADD_SYSTEM', { text: `No level ${castLevel} spell slots remaining.` });
        return;
      }
      slotLevel = castLevel;
    }

    if (data.effect?.kind === 'identify') {
      const target = [...state.inventory, ...Object.values(state.equipment || {})]
        .find(it => it && (it.identified === false || (it.curse && !it.curse.removed)));
      if (!target) {
        dispatch('ADD_SYSTEM', { text: 'There is nothing here that needs identifying.' });
        return;
      }
      dispatch('UPDATE_ITEM', identifyItem(target));
      if (slotLevel > 0) dispatch('USE_SPELL_SLOT', slotLevel);
      const warning = target.curse ? ` A warning: ${target.warning || target.curse.warning}` : '';
      dispatch('ADD_SYSTEM', { text: `Identify: ${target.name}.${warning}` });
      if (combatRef.current?.active) advanceCombatAfterSpell(combatRef.current);
      dispatch('ADD_ACTION', { text: `Cast Identify on ${target.name}` });
      await executeAction(`cast Identify on ${target.name}`, state, {
        spellCast: { summary: `Identify revealed the properties of ${target.name}.${warning}` },
        skipStateUpdates: true,
      });
      return;
    }

    if (data.effect?.kind === 'remove_curse') {
      const curse = activeCurses(state)[0];
      if (!curse) {
        dispatch('ADD_SYSTEM', { text: 'There is no curse to remove.' });
        return;
      }
      dispatch('REMOVE_CURSE', curse.id);
      if (slotLevel > 0) dispatch('USE_SPELL_SLOT', slotLevel);
      dispatch('ADD_SYSTEM', { text: `Remove Curse: ${curse.name} is broken.` });
      if (combatRef.current?.active) advanceCombatAfterSpell(combatRef.current);
      dispatch('ADD_ACTION', { text: 'Cast Remove Curse' });
      await executeAction('cast Remove Curse', state, {
        spellCast: { summary: `The curse ${curse.name} was broken.` },
        skipStateUpdates: true,
      });
      return;
    }

    dispatch('TICK_BUFFS');
    const result = castSpell({
      spellName: data.name,
      state,
      character: effectiveCharacter(state),
      className: state.character.class,
      level: state.level,
      proficiencyBonus: state.proficiencyBonus,
      slotLevel,
    });
    if (!result.ok) {
      dispatch('ADD_SYSTEM', { text: result.reason });
      return;
    }
    if (result.slotLevel > 0) dispatch('USE_SPELL_SLOT', result.slotLevel);
    const { messages: applied, combatState, combatEnded } = applySpellOutcome(result);
    const messages = [
      `Cast ${data.name}${result.slotLevel ? ` at level ${result.slotLevel}` : ''}.`,
      ...result.messages.filter(Boolean),
      ...applied,
    ];
    const rollTotal = result.attack?.total ?? result.damage ?? result.healing ?? result.saveDC ?? 0;
    dispatch('ADD_DICE_ROLL', {
      label: `Spell: ${data.name}`,
      kind: 'spell',
      total: rollTotal,
      natural: result.attack?.natural,
      modifier: result.attack ? result.attackBonus : undefined,
      dc: result.saveDC,
      success: result.attack ? undefined : undefined,
      detail: messages.join(' '),
      at: new Date().toISOString(),
    });
    dispatch('ADD_SYSTEM', { text: `🎲 ${messages.join(' ')}` });
    if (!combatEnded) advanceCombatAfterSpell(combatState || (combatRef.current?.active ? combatRef.current : null));
    dispatch('ADD_ACTION', { text: rawCmd || `cast ${data.name}` });
    await executeAction(rawCmd || `cast ${data.name}`, state, { spellCast: { summary: messages.join(' ') }, skipStateUpdates: true });
  }, [state, dispatch, executeAction, applySpellOutcome, advanceCombatAfterSpell]);

  const handleItemUse = useCallback(async (itemId) => {
    if (combatRef.current?.active && !isPlayerTurn(combatRef.current)) {
      dispatch('ADD_SYSTEM', { text: 'It is not your turn.' });
      return;
    }
    const item = [...state.inventory, ...Object.values(state.equipment || {})].find(it => it?.id === itemId);
    if (!item) return;
    if (item.requiresAttunement && !state.attunedItems.includes(item.id)) {
      dispatch('ADD_SYSTEM', { text: `${item.name} requires attunement. Attune to it from the Inventory first.` });
      return;
    }

    const spellEntry = item.spells?.[0];
    if (spellEntry) {
      if (item.charges && (item.charges.used || 0) >= item.charges.max) {
        dispatch('ADD_SYSTEM', { text: `${item.name} has no charges left; it recharges at dawn.` });
        return;
      }
      const fakeState = {
        ...state,
        knownSpells: [{ name: spellEntry.name, level: spellEntry.level || 1, prepared: true }],
        spellSlots: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`level${i + 1}`, { max: 9, used: 0 }])),
      };
      const result = castSpell({
        spellName: spellEntry.name,
        state: fakeState,
        character: effectiveCharacter(state),
        className: state.character.class,
        level: state.level,
        proficiencyBonus: state.proficiencyBonus,
      });
      if (!result.ok) {
        dispatch('ADD_SYSTEM', { text: result.reason });
        return;
      }
      if (item.charges) dispatch('USE_ITEM_CHARGE', { itemId: item.id, amount: 1 });
      if (item.type === 'consumable' || item.category === 'scroll') dispatch('REMOVE_ITEM', item.id);
      const specialMessages = [];
      if (result.effect?.kind === 'remove_curse') {
        const curse = activeCurses(state)[0];
        if (curse) {
          dispatch('REMOVE_CURSE', curse.id);
          specialMessages.push(`The curse ${curse.name} is broken.`);
        } else {
          specialMessages.push('There is no curse to remove.');
        }
      }
      if (result.effect?.kind === 'identify') {
        const target = [...state.inventory, ...Object.values(state.equipment || {})]
          .find(it => it && it.id !== item.id && (it.identified === false || (it.curse && !it.curse.removed)));
        if (target) {
          dispatch('UPDATE_ITEM', identifyItem(target));
          specialMessages.push(`Identify reveals ${target.name}.${target.curse ? ` Warning: ${target.warning || target.curse.warning}` : ''}`);
        } else {
          specialMessages.push('There is nothing to identify.');
        }
      }
      dispatch('TICK_BUFFS');
      const { messages: applied, combatState, combatEnded } = applySpellOutcome(result);
      const messages = [`${item.name} casts ${spellEntry.name}.`, ...result.messages.filter(Boolean), ...specialMessages, ...applied];
      dispatch('ADD_DICE_ROLL', {
        label: `Item: ${item.name}`,
        kind: 'item_spell',
        total: result.attack?.total ?? result.damage ?? result.healing ?? 0,
        dc: result.saveDC,
        detail: messages.join(' '),
        at: new Date().toISOString(),
      });
      dispatch('ADD_SYSTEM', { text: `🎲 ${messages.join(' ')}` });
      if (!combatEnded) advanceCombatAfterSpell(combatState || (combatRef.current?.active ? combatRef.current : null));
      dispatch('ADD_ACTION', { text: `Use ${item.name}` });
      await executeAction(`use ${item.name}`, state, { spellCast: { summary: messages.join(' ') }, skipStateUpdates: true });
      return;
    }

    const healEffect = item.effects?.find(e => e.kind === 'healing');
    if (healEffect || item.stats?.healing) {
      const healing = healEffect ? rollExpression(healEffect.dice).total : item.stats.healing;
      const hp = Math.min(state.character.maxHp, state.character.hp + healing);
      dispatch('UPDATE_CHARACTER', { hp });
      if (item.type === 'consumable' || item.category === 'potion') dispatch('REMOVE_ITEM', item.id);
      dispatch('ADD_SYSTEM', { text: `You use ${item.name}; restored ${healing} HP (${hp}/${state.character.maxHp}).` });
      if (combatRef.current?.active) advanceCombatAfterSpell(combatRef.current);
      dispatch('ADD_ACTION', { text: `Use ${item.name}` });
      await executeAction(`use ${item.name}`, state, { skipStateUpdates: true });
      return;
    }

    dispatch('ADD_SYSTEM', { text: `${item.name} has no usable effect right now.` });
  }, [state, dispatch, executeAction, applySpellOutcome, advanceCombatAfterSpell]);

  const findItem = useCallback((name) => {
    const needle = String(name || '').toLowerCase();
    return [...state.inventory, ...Object.values(state.equipment || {})]
      .find(it => it && (it.name?.toLowerCase() === needle || it.name?.toLowerCase().includes(needle)));
  }, [state]);

  const handleLootCommand = useCallback((cmd) => {
    const match = cmd.match(/^roll\s+(item|treasure|loot|curse|trinket)(?:\s+(common|uncommon|rare|very rare|legendary))?$/i);
    if (!match) return false;
    const kind = match[1].toLowerCase();
    const rarity = match[2]?.toLowerCase();
    if (kind === 'loot' || kind === 'treasure') {
      const loot = generateLoot({ level: state.level, rarity });
      loot.items.forEach(item => dispatch('ADD_ITEM', item));
      if (loot.gold) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: loot.gold });
      const text = `Loot: ${loot.items.map(i => lootLabel(i)).join(', ') || 'no items'}${loot.gold ? ` + ${loot.gold} gold` : ''}.`;
      pushRoll({ label: 'Treasure', kind: 'loot', total: loot.gold, detail: text }, 'Treasure');
      return true;
    }
    const item = kind === 'curse'
      ? generateCursedItem({ level: state.level, rarity, identified: false })
      : generateRandomItem({ level: state.level, rarity, type: kind === 'trinket' ? 'trinket' : undefined });
    dispatch('ADD_ITEM', { ...item, identified: false });
    const text = `Found an unidentified item${kind === 'curse' ? ' — cold to the touch' : ''}.`;
    pushRoll({ label: kind === 'curse' ? 'Cursed item' : 'Random item', kind: 'item', total: 0, detail: text, item: { ...item, identified: false } }, kind === 'curse' ? 'Cursed item' : 'Random item');
    return true;
  }, [state, dispatch, pushRoll]);

  const handleDiceCommand = useCallback((cmd) => {
    if (handleLootCommand(cmd)) return true;
    const parsed = parseDiceCommand(cmd);
    if (!parsed) return false;
    if (parsed.type === 'expression') {
      const roll = rollExpression(parsed.expression);
      pushRoll({ ...roll, label: `Roll ${roll.expression}`, kind: 'expression', detail: `${roll.expression} = ${roll.total}` }, `Roll ${roll.expression}`);
      return true;
    }
    if (parsed.type === 'skill') {
      const roll = rollSkillCheck({
        character: effectiveCharacter(state),
        skill: parsed.skill,
        dc: 15,
        mode: parsed.mode,
        bonus: skillBonus(state, parsed.skill),
        proficiencyBonus: state.proficiencyBonus,
        skillProficiencies: state.skillProficiencies,
        skillExpertise: state.skillExpertise,
      });
      pushRoll(roll, `${roll.label} check`);
      return true;
    }
    if (parsed.type === 'save') {
      const roll = rollSavingThrow({
        character: effectiveCharacter(state),
        ability: parsed.ability,
        dc: 15,
        mode: parsed.mode,
        bonus: saveBonus(state),
        proficiencyBonus: state.proficiencyBonus,
        saveProficiencies: state.saveProficiencies,
      });
      pushRoll(roll, roll.label);
      return true;
    }
    return false;
  }, [state, pushRoll, handleLootCommand]);

  const handleItemCommand = useCallback((cmd) => {
    let match = cmd.match(/^identify\s+(.+)$/i);
    if (match) {
      const item = findItem(match[1]);
      if (!item) {
        dispatch('ADD_SYSTEM', { text: `You don't have "${match[1]}".` });
      } else {
        dispatch('UPDATE_ITEM', identifyItem(item));
        dispatch('ADD_SYSTEM', { text: `${item.name}: ${item.description || item.rarity}${item.curse ? ` Warning: ${item.warning}` : ''}` });
      }
      return true;
    }
    match = cmd.match(/^attune\s+(.+)$/i);
    if (match) {
      const item = findItem(match[1]);
      if (!item) dispatch('ADD_SYSTEM', { text: `You don't have "${match[1]}".` });
      else if (!item.requiresAttunement) dispatch('ADD_SYSTEM', { text: `${item.name} does not require attunement.` });
      else if (state.attunedItems.includes(item.id)) dispatch('ADD_SYSTEM', { text: `${item.name} is already attuned.` });
      else if (state.attunedItems.length >= 3) dispatch('ADD_SYSTEM', { text: 'You are already attuned to three items. Unattune one first.' });
      else {
        dispatch('ATTUNE_ITEM', { itemId: item.id });
        dispatch('ADD_SYSTEM', { text: `You attune to ${item.name}.${item.curse ? ` ${item.warning}` : ''}` });
      }
      return true;
    }
    match = cmd.match(/^unattune\s+(.+)$/i);
    if (match) {
      const item = findItem(match[1]);
      if (!item) dispatch('ADD_SYSTEM', { text: `You don't have "${match[1]}".` });
      else if (!state.attunedItems.includes(item.id)) dispatch('ADD_SYSTEM', { text: `${item.name} is not attuned.` });
      else if (!canUnequipItem(state, item)) dispatch('ADD_SYSTEM', { text: `${item.name} will not release you. The curse must be broken first.` });
      else {
        dispatch('UNATTUNE_ITEM', { itemId: item.id });
        dispatch('ADD_SYSTEM', { text: `You end your attunement to ${item.name}.` });
      }
      return true;
    }
    return false;
  }, [state, dispatch, findItem]);

  const handleCommand = useCallback(async (cmd) => {
    cmd = cmd.replace(/^\//, '').trim();
    if (!cmd) return;
    lastActionRef.current = cmd;
    const cmdLower = cmd.toLowerCase();

    if (handleDiceCommand(cmd)) return;
    if (handleItemCommand(cmd)) return;
    if (cmdLower === 'content' || cmdLower.startsWith('content ')) {
      const parts = cmd.split(/\s+/);
      if (parts.length === 1) {
        dispatch('ADD_SYSTEM', { text: `📚 Content library: ${CONTENT_COUNTS.places} places, ${CONTENT_COUNTS.items} items, ${CONTENT_COUNTS.curses} curses, ${CONTENT_COUNTS.stories} stories.\nUsage: content [places|items|curses|stories] [search]. All entries are partial templates with placeholders for the AI to fill.` });
        return;
      }
      const category = (parts[1] || 'places').toLowerCase();
      const query = parts.slice(2).join(' ');
      if (!['places', 'items', 'curses', 'stories'].includes(category)) {
        dispatch('ADD_SYSTEM', { text: `Content library: ${CONTENT_COUNTS.places} places, ${CONTENT_COUNTS.items} items, ${CONTENT_COUNTS.curses} curses, ${CONTENT_COUNTS.stories} stories. Usage: content [places|items|curses|stories] [search].` });
        return;
      }
      const results = getContentLibrary(category, query);
      const sample = [...results].sort(() => Math.random() - 0.5).slice(0, query ? 6 : 4);
      const lines = sample.map(entry => {
        const name = entry.name || entry.title;
        const source = category === 'curses' && entry.aiPrompt ? entry.aiPrompt : (entry.description || entry.aiPrompt || '');
        const description = String(source).replace(/\s+/g, ' ').slice(0, 150);
        return `${name}${description ? ` — ${description}` : ''}`;
      });
      dispatch('ADD_SYSTEM', {
        text: `📚 Content library · ${category}: ${results.length}/${CONTENT_COUNTS[category]} ${query ? `matching "${query}"` : 'available'}${lines.length ? `\n${lines.join('\n')}` : ''}\nUse /place to visit a generated place.`,
      });
      return;
    }
    if (cmdLower === 'place' || cmdLower.startsWith('place ')) {
      const filter = cmd.slice(5).trim().toLowerCase();
      const place = getRandomPlace(filter ? { environment: filter } : {});
      dispatch('ADD_CODEX', { category: 'locations', entry: { name: place.name, description: place.description } });
      dispatch('SET_LOCATION', place.name);
      dispatch('ADD_SYSTEM', { text: `You travel to ${place.name}.` });
      dispatch('ADD_ACTION', { text: `travel to ${place.name}` });
      await executeAction(place.aiPrompt, state, { skipStateUpdates: true });
      return;
    }
    if (cmdLower === 'loot') { handleLootCommand('roll loot'); return; }
    if (cmdLower === 'remove curse') {
      const curse = activeCurses(state)[0];
      if (!curse) {
        dispatch('ADD_SYSTEM', { text: 'There is no curse to remove.' });
        return;
      }
      if (canCastSpell(state, 'Remove Curse').ok) {
        await handleSpellCast('Remove Curse', cmd);
        return;
      }
      const fee = 50;
      if ((state.resources?.gold || 0) < fee) {
        dispatch('ADD_SYSTEM', { text: `A temple can break ${curse.name} for ${fee} gold; you have ${state.resources?.gold || 0}.` });
        return;
      }
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -fee });
      dispatch('REMOVE_CURSE', curse.id);
      dispatch('ADD_SYSTEM', { text: `An acolyte performs the rite for ${fee} gold. ${curse.name} is broken.` });
      dispatch('TICK_BUFFS');
      dispatch('ADD_ACTION', { text: 'remove curse' });
      await executeAction('remove curse', state, {
        spellCast: { summary: `A temple rite for ${fee} gold broke the curse ${curse.name}.` },
        skipStateUpdates: true,
      });
      return;
    }

    // === INVENTORY GATING: Check if player has referenced items ===
    const useItemMatch = cmdLower.match(/^(?:use|drink|consume|apply|read|equip|wield|don|wear|throw|light|ignite)\s+(.+?)(?:\s+(?:on|at|to|from|in)\s+.+)?$/i);
    if (useItemMatch) {
      const itemName = useItemMatch[1].trim();
      const hasItem = state.inventory.some(i => i.name.toLowerCase() === itemName.toLowerCase()
        || i.name.toLowerCase().includes(itemName.toLowerCase())
        || itemName.toLowerCase().includes(i.name.toLowerCase().slice(0, 10)));
      if (!hasItem && state.inventory.length > 0 && itemName.length > 2) {
        dispatch('ADD_SYSTEM', { text: `You don't have "${itemName}". Check your inventory with /inspect or press I.` });
        return;
      }
    }

    // Spell casting (#6)
    const castMatch = cmdLower.match(/^cast\s+(.+?)(?:\s+at\s+level\s+(\d))?$/i);
    if (castMatch) {
      const spellName = castMatch[1].trim();
      const castLevel = castMatch[2] ? parseInt(castMatch[2], 10) : null;
      await handleSpellCast(spellName, cmd, castLevel);
      return;
    }

    // Prepare spells (#6)
    if (cmdLower.startsWith('prepare ')) {
      const spellName = cmdLower.replace('prepare ', '').trim();
      const knownSpell = state.knownSpells.find(s => s.name.toLowerCase() === spellName.toLowerCase());
      if (!knownSpell) {
        dispatch('ADD_SYSTEM', { text: `You don't know "${spellName}".` });
        return;
      }
      dispatch('PREPARE_SPELL', knownSpell.name);
      dispatch('ADD_SYSTEM', { text: `${knownSpell.name} is now ${knownSpell.prepared ? 'unprepared' : 'prepared'}.` });
      return;
    }

    // Ready action (#7)
    if (cmdLower.startsWith('ready ')) {
      const readyMatch = cmdLower.match(/^ready\s+(.+?)\s+when\s+(.+)$/i);
      if (!readyMatch) {
        dispatch('ADD_SYSTEM', { text: 'Usage: ready [action] when [trigger]. Example: ready shoot arrow when goblin enters room' });
        return;
      }
      dispatch('SET_READY_ACTION', { action: readyMatch[1].trim(), trigger: readyMatch[2].trim() });
      dispatch('ADD_SYSTEM', { text: `Readied: ${readyMatch[1].trim()} when ${readyMatch[2].trim()}` });
      return;
    }

    // Downtime activities (#9)
    if (cmdLower.startsWith('downtime ')) {
      const activityName = cmdLower.replace('downtime ', '').trim();
      const activity = DOWNTIME_ACTIVITIES.find(a => a.activity === activityName || a.label.toLowerCase() === activityName.toLowerCase());
      if (!activity) {
        dispatch('ADD_SYSTEM', { text: `Downtime options: ${DOWNTIME_ACTIVITIES.map(a => a.activity).join(', ')}` });
        return;
      }
      dispatch('ADD_DOWNTIME_ACTIVITY', { activity: activity.activity, target: activity.target, description: activity.description });
      dispatch('ADD_SYSTEM', { text: `Started: ${activity.label} (${activity.description}). Progress: 0/${activity.target}` });
      return;
    }

    // Social combat (#10)
    if (cmdLower.startsWith('persuade ') || cmdLower.startsWith('debate ') || cmdLower.startsWith('negotiate ')) {
      const scMatch = cmdLower.match(/^(?:persuade|debate|negotiate)\s+(.+?)(?:\s+about\s+(.+))?$/i);
      if (!scMatch) {
        dispatch('ADD_SYSTEM', { text: 'Usage: persuade [target] about [stakes]. Example: persuade Lord Blackwood about supporting our cause' });
        return;
      }
      const opponent = scMatch[1].trim();
      const stakes = scMatch[2] ? scMatch[2].trim() : 'the current matter';
      if (!state.socialCombat) {
        dispatch('START_SOCIAL_COMBAT', { opponent, stakes, target: 5 });
        dispatch('ADD_SYSTEM', { text: `Social combat: vs ${opponent} about "${stakes}". Choose your approach: charm, intimidate, reason, deceive, bargain, appeal, or provoke.` });
      } else {
        // Determine social move
        let move = 'charm';
        if (cmdLower.includes('intimidate')) move = 'intimidate';
        else if (cmdLower.includes('reason') || cmdLower.includes('logic')) move = 'reason';
        else if (cmdLower.includes('deceive') || cmdLower.includes('lie')) move = 'deceive';
        else if (cmdLower.includes('bargain') || cmdLower.includes('offer')) move = 'bargain';
        else if (cmdLower.includes('appeal')) move = 'appeal';
        else if (cmdLower.includes('provoke') || cmdLower.includes('goad')) move = 'provoke';
        const moveDef = SOCIAL_MOVES[move];
        const roll = Dice.d20();
        const statMod = Math.floor(((state.character.stats[moveDef.stat] || 10) - 10) / 2);
        const result = roll.result + statMod;
        const target = 10 + Math.floor(Math.random() * 6);
        const success = result >= target;
        dispatch('UPDATE_SOCIAL_COMBAT', { delta: success ? 1 : -1 });
        dispatch('ADD_SYSTEM', { text: `${moveDef.description}: d20(${roll.result}) + ${moveDef.stat.toUpperCase()}(${statMod >= 0 ? '+' : ''}${statMod}) = ${result} vs DC ${target} — ${success ? 'Success!' : 'Failure'}` });
      }
      dispatch('ADD_ACTION', { text: cmd });
      return;
    }

    // Search for traps (#12)
    if (cmdLower === 'search for traps' || cmdLower === 'check for traps' || cmdLower === 'look for traps') {
      const pp = computePassivePerception(effectiveStats(state)) + skillBonus(state, 'perception');
      const activeTraps = state.activeTraps.filter(t => !t.detected);
      if (activeTraps.length === 0) {
        // Maybe generate a trap
        if (Math.random() < 0.3 && state.sceneType === 'exploration') {
          const trap = generateTrapForArea(state.currentLocation, state.difficulty);
          dispatch('ADD_TRAP', { id: trap.id, name: trap.name, type: trap.type, dc: trap.dc });
          if (pp >= trap.dc) {
            dispatch('DETECT_TRAP', trap.id);
            dispatch('ADD_SYSTEM', { text: `Passive Perception ${pp}: You notice something — ${trap.name}! Clues: ${trap.clues[0]}.` });
          } else {
            dispatch('ADD_SYSTEM', { text: `Your passive perception (${pp}) didn't detect anything obvious, but something feels off...` });
          }
        } else {
          dispatch('ADD_SYSTEM', { text: 'You search carefully but find no traps.' });
        }
      } else {
        for (const trap of activeTraps) {
          if (pp >= trap.dc) {
            dispatch('DETECT_TRAP', trap.id);
            dispatch('ADD_SYSTEM', { text: `Passive Perception ${pp}: You spot ${trap.name}! Clues: ${(trap.clues || []).join(', ')}.` });
          } else {
            dispatch('ADD_SYSTEM', { text: `Your passive perception (${pp}) doesn't reveal all traps here.` });
          }
        }
      }
      return;
    }

    // Disarm trap (#12)
    if (cmdLower.startsWith('disarm ')) {
      const trapName = cmdLower.replace('disarm ', '').trim();
      const trap = state.activeTraps.find(t => t.name.toLowerCase().includes(trapName) && t.detected && !t.disarmed);
      if (!trap) {
        dispatch('ADD_SYSTEM', { text: `No detected, undisarmed trap matching "${trapName}".` });
        return;
      }
      const roll = Dice.d20();
      const dexMod = Math.floor(((state.character.stats.dex || 10) - 10) / 2);
      const result = roll.result + dexMod;
      if (result >= trap.dc) {
        dispatch('DISARM_TRAP', trap.id);
        dispatch('ADD_SYSTEM', { text: `Disarm check: d20(${roll.result}) + DEX(${dexMod >= 0 ? '+' : ''}${dexMod}) = ${result} vs DC ${trap.dc} — Trap disarmed!` });
      } else {
        dispatch('ADD_SYSTEM', { text: `Disarm check: d20(${roll.result}) + DEX(${dexMod >= 0 ? '+' : ''}${dexMod}) = ${result} vs DC ${trap.dc} — Failed! The trap triggers!` });
      }
      return;
    }

    // View lore fragments (#11)
    if (cmdLower === 'lore' || cmdLower === 'show lore') {
      const activeLore = state.loreFragments.filter(l => l.found > 0);
      if (activeLore.length === 0) {
        dispatch('ADD_SYSTEM', { text: 'No lore fragments discovered yet. Explore, research, and talk to NPCs to uncover the world\'s secrets.' });
      } else {
        dispatch('ADD_SYSTEM', { text: `Lore fragments: ${activeLore.map(l => `${l.theme} (${l.found}/${l.pieces})`).join(', ')}` });
      }
      return;
    }

    // NPC relationships summary
    if (cmdLower === 'relations' || cmdLower === 'relationships' || cmdLower === 'who knows me') {
      const summary = getRelationshipSummary(state.npcMemory);
      if (summary.length === 0) {
        dispatch('ADD_SYSTEM', { text: 'You haven\'t built any notable relationships yet. Talk to NPCs to form bonds — or rivalries.' });
      } else {
        const lines = summary.map(s => `${s.label.label}: ${s.name} (score: ${s.relationship})`);
        dispatch('ADD_SYSTEM', { text: `Relationships:\n${lines.join('\n')}` });
      }
      return;
    }

    // Mood/tone selection
    if (cmdLower.startsWith('mood ') || cmdLower.startsWith('tone ')) {
      const mood = cmdLower.replace(/^(mood|tone)\s+/, '').trim();
      const validMoods = ['epic', 'grim', 'lighthearted', 'tense', 'mysterious', 'heroic'];
      if (validMoods.includes(mood)) {
        dispatch('SET_MOOD', mood);
        dispatch('ADD_SYSTEM', { text: `Narrative mood set to: ${mood}` });
      } else {
        dispatch('ADD_SYSTEM', { text: `Available moods: ${validMoods.join(', ')}. Usage: mood [mood]` });
      }
      return;
    }

    // Currency name
    if (cmdLower.startsWith('currency ')) {
      const name = cmdLower.replace('currency ', '').trim();
      if (name.length > 0 && name.length < 20) {
        dispatch('SET_CURRENCY_NAME', name);
        dispatch('ADD_SYSTEM', { text: `Currency renamed to: ${name}` });
      } else {
        dispatch('ADD_SYSTEM', { text: 'Usage: currency [name]. Example: currency credits' });
      }
      return;
    }

    // Hexcrawl map exploration
    if (cmdLower === 'explore' || cmdLower === 'hex map' || cmdLower === 'world map') {
      if (!hexMap) {
        const map = generateHexMap(10, 8);
        setHexMap(map);
        dispatch('ADD_SYSTEM', { text: 'World map generated. Use "explore [direction]" to travel (north, south, east, west).' });
      } else {
        const pois = getPois(hexMap);
        const atHex = hexMap.hexes.find(h => h.poi?.name === 'Starting Camp' || h.explored);
        dispatch('ADD_SYSTEM', { text: `Hex map: ${hexMap.hexes.filter(h => h.explored).length} hexes explored. POIs: ${pois.map(p => `${p.icon} ${p.name}`).join(', ') || 'none'}. Current terrain: ${atHex?.terrain || 'unknown'}.` });
      }
      return;
    }

    if (cmdLower.startsWith('explore ') || cmdLower.startsWith('travel ') || cmdLower.startsWith('go ')) {
      if (!hexMap) {
        const map = generateHexMap(10, 8);
        setHexMap(map);
      }
      const dir = cmdLower.replace(/^(explore|travel|go)\s+/, '').trim();
      const dirMap = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0], northeast: [1, -1], northwest: [-1, -1], southeast: [1, 1], southwest: [-1, 1] };
      const delta = dirMap[dir] || dirMap.north;
      const current = hexMap?.hexes.find(h => h.poi?.name === 'Starting Camp') || hexMap?.hexes[hexMap.hexes.length / 2 | 0];
      if (!hexMap || !current) {
        dispatch('ADD_SYSTEM', { text: 'Type "explore" first to generate a world map.' });
        return;
      }
      const newQ = (current.q + delta[0] + hexMap.width) % hexMap.width;
      const newR = (current.r + delta[1] + hexMap.height) % hexMap.height;
      const updated = exploreHex(hexMap, newQ, newR, 2);
      setHexMap(updated);
      const newHex = updated.hexes.find(h => h.q === newQ && h.r === newR);
      const terrain = newHex?.terrain || 'plains';
      const clue = getEnvironmentalClue(terrain);
      const hazard = getEnvironmentalHazard(terrain);
      dispatch('ADD_SYSTEM', { text: `You travel ${dir} into ${terrain} terrain. ${clue}.${hazard ? ` Watch out: ${hazard}.` : ''}` });
      dispatch('SET_LOCATION', `${terrain.charAt(0).toUpperCase() + terrain.slice(1)} (${newQ},${newR})`);
      // Random encounter chance
      if (Math.random() < 0.3) {
        const encounter = buildEncounter(state.level, terrain, 1);
        const combat = initCombat(
          [{ name: state.character.name, type: 'player', hp: state.character.hp, maxHp: state.character.maxHp, ac: state.armorClass || 10, stats: effectiveStats(state), level: state.level, conditions: state.conditions || [], resistances: damageResistances(state) }],
          encounter.enemies,
          { location: `${terrain} hex (${newQ},${newR})`, weather: state.weather, lighting: state.timeOfDay === 'night' ? 'dark' : 'bright' }
        );
        setCombatState(combat);
        dispatch('ADD_SYSTEM', { text: `Encounter! ${encounter.enemies.map(e => e.name).join(', ')} appear from the ${terrain}!` });
      }
      return;
    }

    // Encounter builder
    if (cmdLower.startsWith('encounter ') || cmdLower.startsWith('build encounter ')) {
      const env = cmdLower.replace(/^(encounter|build encounter)\s+/, '').trim();
      const validEnvs = ['forest', 'dungeon', 'cave', 'mountain', 'swamp', 'desert', 'urban', 'coastal', 'ruins'];
      const biome = validEnvs.includes(env) ? env : 'forest';
      const encounter = buildEncounter(state.level, biome);
      const enemies = [{ name: state.character.name, type: 'player', hp: state.character.hp, maxHp: state.character.maxHp, ac: state.armorClass || 10, stats: effectiveStats(state), level: state.level, conditions: state.conditions || [], resistances: damageResistances(state) }];
      const combat = initCombat(enemies, encounter.enemies, { location: biome, weather: state.weather, lighting: 'bright' });
      setCombatState(combat);
      dispatch('ADD_SYSTEM', { text: `Encounter in ${biome}: ${encounter.enemies.map(e => `${e.name} (CR${e.cr})`).join(', ')}. Total CR: ${encounter.totalCr}. Clues: ${encounter.clues[0]}.${encounter.hazard ? ` Hazard: ${encounter.hazard}.` : ''}` });
      return;
    }

    // Harvest monster parts
    if (cmdLower.startsWith('harvest ') || cmdLower.startsWith('butcher ')) {
      const monsterName = cmdLower.replace(/^(harvest|butcher)\s+/, '').trim();
      const parts = harvestMonster(monsterName);
      if (parts.length === 0) {
        dispatch('ADD_SYSTEM', { text: `No usable parts found on the ${monsterName}.` });
      } else {
        parts.forEach(p => dispatch('ADD_CRAFTING_MATERIAL', { name: p.name, description: `${p.type} from ${monsterName} — usable for: ${p.uses.join(', ')}` }));
        dispatch('ADD_SYSTEM', { text: `Harvested from ${monsterName}: ${parts.map(p => p.name).join(', ')}` });
      }
      return;
    }

    // Faction status
    if (cmdLower === 'factions' || cmdLower === 'politics') {
      if (factionList.length === 0) {
        dispatch('ADD_SYSTEM', { text: 'No active factions in this region.' });
      } else {
        const lines = factionList.map(f => `${f.name} [${f.archetype.replace(/_/g, ' ')}] — Goal: ${f.currentGoal ? f.currentGoal.replace(/_/g, ' ') : 'no goal yet'}, Standing: ${f.standing > 0 ? '+' : ''}${f.standing}`);
        dispatch('ADD_SYSTEM', { text: `Factions:\n${lines.join('\n')}` });
      }
      return;
    }

    // Show known spells (#6)
    if (cmdLower === 'spells' || cmdLower === 'spellbook') {
      const known = state.knownSpells.map(s => `${s.name} Lv${s.level}${s.prepared ? ' [prepared]' : ''}`).join(', ');
      const slots = Object.entries(state.spellSlots).filter(([, s]) => s.max > 0).map(([k, s]) => `${k}: ${s.max - s.used}/${s.max}`).join(', ');
      dispatch('ADD_SYSTEM', { text: `Spells: ${known || 'none'}\nSlots: ${slots || 'none'}` });
      return;
    }

    // NPC voice query (#8)
    if (cmdLower.startsWith('voice of ') || cmdLower.startsWith('describe voice ')) {
      const npcName = cmdLower.replace(/^(voice of|describe voice)\s+/, '').trim();
      const voice = state.npcVoices[npcName];
      if (voice) {
        dispatch('ADD_SYSTEM', { text: `${npcName}: ${voice.tone} tone. Vocabulary: ${voice.vocabulary}. Mannerisms: ${voice.mannerisms}.` });
      } else {
        const randomVoice = getRandomVoice(npcName);
        dispatch('SET_NPC_VOICE', { name: npcName, tone: randomVoice.tone, vocabulary: randomVoice.vocabulary, mannerisms: randomVoice.mannerisms });
        dispatch('ADD_SYSTEM', { text: `${npcName} now has a ${randomVoice.tone} voice. ${randomVoice.mannerisms}.` });
      }
      return;
    }

    // Scene illustration (#15)
    if (cmdLower === 'illustrate' || cmdLower === 'imagine scene') {
      const prompt = generateIllustrationPrompt(
        state.history.slice(-3).map(h => h.text).join(' '),
        state.character,
        state.currentLocation,
        state.weather
      );
      dispatch('ADD_SCENE_ILLUSTRATION', { description: `Scene at ${state.currentLocation}`, prompt });
      dispatch('ADD_SYSTEM', { text: `Scene captured. Prompt: "${prompt.slice(0, 150)}..."` });
      return;
    }

    // Scene framing (#14)
    if (cmdLower.startsWith('frame ') || cmdLower.startsWith('scene ')) {
      const frameCmd = cmdLower.replace(/^(frame|scene)\s+/, '');
      dispatch('SET_SCENE_FRAME', frameCmd);
      dispatch('ADD_SYSTEM', { text: `Scene framed: "${frameCmd}"` });
      return;
    }

    // === COMBAT SYSTEM ===
    // Start combat only when no combat is active; otherwise `attack` falls
    // through to the player's combat action below.
    if (!combatRef.current?.active && (cmdLower === 'attack' || cmdLower === 'fight' || cmdLower === 'initiate combat')) {
      const enemies = [{ name: 'Hostile Creature', cr: Math.min(state.level, 15), hp: 20 + state.level * 5, maxHp: 20 + state.level * 5, ac: 12 + Math.floor(state.level / 3), attackBonus: 3 + Math.floor(state.level / 3), damage: `1d6+${Math.floor(state.level / 2)}`, damageType: 'slashing', abilities: [], lootTier: getLootRarityForDifficulty(state.difficulty), biome: 'any', defeated: false }];
      const combat = initCombat([{ name: state.character.name, type: 'player', hp: state.character.hp, maxHp: state.character.maxHp, ac: state.armorClass || 10, stats: effectiveStats(state), level: state.level, conditions: state.conditions || [], resistances: damageResistances(state) }], enemies, { location: state.currentLocation, weather: state.weather, lighting: state.timeOfDay === 'night' ? 'dark' : 'bright' });
      setCombatState(combat);
      dispatch('ADD_SYSTEM', { text: formatCombatStatus(combat) });
      return;
    }

    // Combat actions
    if (combatRef.current?.active && isPlayerTurn(combatRef.current)) {
      const cbt = combatRef.current;
      if (cmdLower === 'defend') {
        const res = playerDefend(cbt);
        if (res.state) setCombatState(res.state);
        dispatch('ADD_SYSTEM', { text: res.narrative || 'You take a defensive stance (+2 AC until your next turn).' });
        return;
      }
      if (cmdLower === 'dodge') {
        const res = playerDodge(cbt);
        if (res.state) setCombatState(res.state);
        dispatch('ADD_SYSTEM', { text: res.narrative || 'You focus on evasion (disadvantage on attacks against you).' });
        return;
      }
      if (cmdLower === 'disengage') {
        const res = playerDisengage(cbt);
        if (res.state) setCombatState(res.state);
        dispatch('ADD_SYSTEM', { text: res.narrative || 'You carefully disengage (no opportunity attacks).' });
        return;
      }
      if (cmdLower === 'dash') {
        const res = playerDash(cbt);
        if (res.state) setCombatState(res.state);
        dispatch('ADD_SYSTEM', { text: res.narrative || 'You dash across the battlefield.' });
        return;
      }
      if (cmdLower === 'flee' || cmdLower === 'run away') {
        const result = attemptFlee(cbt);
        if (result.success) {
          setCombatState(null);
          dispatch('ADD_SYSTEM', { text: 'You flee from combat!' });
        } else {
          if (result.state) setCombatState(result.state);
          dispatch('ADD_SYSTEM', { text: `Failed to flee! ${result.narrative || 'The enemy pursues!'}` });
        }
        return;
      }
      // Player attacks - default combat action
      const equippedWeapon = state.equipment?.mainhand;
      const weapon = equippedWeapon && itemIsActive(equippedWeapon, state)
        ? equippedWeapon
        : {
            ...(equippedWeapon || { name: 'fist', damageDie: '1d4', damageType: 'bludgeoning' }),
            attackBonus: 0,
            extraDamage: [],
            magic: false,
          };
      const target = cbt.enemies.find(e => !e.defeated && e.hp > 0);
      const result = playerAttack(cbt, weapon, target?.id, {});
      dispatch('ADD_ACTION', { text: `Attack with ${weapon.name} ${Dice.format(Dice.d20())}` });
      if (!result.state) {
        dispatch('ADD_SYSTEM', { text: result.narrative || 'The attack could not be resolved.' });
        return;
      }
      // After player attack, execute monster turn
      let updated = result.state;
      const monsterResult = executeMonsterTurn(updated);
      if (!monsterResult?.state) {
        setCombatState(updated);
        dispatch('ADD_SYSTEM', { text: result.narrative || '' });
        return;
      }
      updated = monsterResult.state;
      dispatch('ADD_SYSTEM', { text: `${result.narrative || ''}\n${monsterResult.narrative || ''}` });
      // Check combat end
      const endResult = checkCombatEnd(updated);
      if (endResult === 'victory') {
        finishCombatVictory(updated);
      } else if (endResult === 'defeat') {
        dispatch('ADD_SYSTEM', { text: 'You have been defeated! Death saves begin...' });
        dispatch('RESET_DEATH_SAVES');
        dispatch('UPDATE_CHARACTER', { hp: 0 });
        setCombatState(null);
      } else {
        if (updated.playerHp < state.character.hp) {
          dispatch('UPDATE_CHARACTER', { hp: updated.playerHp });
        }
        setCombatState(updated);
      }
      return;
    }

    // Any other command during combat waits for the player's turn.
    if (combatRef.current?.active) {
      dispatch('ADD_SYSTEM', { text: 'It is not your turn. Click Continue (Enemy Turn) first.' });
      return;
    }

    // === SHOP SYSTEM ===
    if (cmdLower === 'shop' || cmdLower === 'visit shop' || cmdLower === 'browse shop') {
      const shopType = state.currentLocation.toLowerCase().includes('town') || state.currentLocation.toLowerCase().includes('market') ? 'general_store' : 'tavern';
      const shop = generateShop(state.currentLocation, shopType);
      const chaMod = Math.floor(((state.character.stats?.cha || 10) - 10) / 2);
      setShopPanel({ shop, chaMod });
      dispatch('ADD_SYSTEM', { text: `Browsing ${shop.shopkeeper.name}'s ${shop.typeName}...` });
      return;
    }
    if (cmdLower.startsWith('buy ')) {
      if (!shopPanel) { dispatch('ADD_SYSTEM', { text: 'Type /shop first to browse a shop.' }); return; }
      const itemName = cmdLower.replace('buy ', '').trim();
      const item = shopPanel.shop.inventory.find(i => i.name.toLowerCase() === itemName.toLowerCase());
      if (!item) { dispatch('ADD_SYSTEM', { text: `${shopPanel.shop.shopkeeper.name} doesn't have "${itemName}".` }); return; }
      const price = getBuyPrice(item, shopPanel.shop, shopPanel.chaMod);
      if (!canAfford(state.resources?.gold || 0, price)) { dispatch('ADD_SYSTEM', { text: `You can't afford ${item.name} (${price.toFixed(2)} gp).` }); return; }
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -Math.ceil(price) });
      dispatch('ADD_ITEM', { ...item, id: item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now().toString(36) });
      dispatch('ADD_SYSTEM', { text: `Bought ${item.name} for ${Math.ceil(price)} gp.` });
      return;
    }
    if (cmdLower.startsWith('sell ')) {
      if (!shopPanel) { dispatch('ADD_SYSTEM', { text: 'Type /shop first to browse a shop.' }); return; }
      const itemName = cmdLower.replace('sell ', '').trim();
      const idx = state.inventory.findIndex(i => i.name.toLowerCase() === itemName.toLowerCase());
      if (idx < 0) { dispatch('ADD_SYSTEM', { text: `You don't have "${itemName}".` }); return; }
      const item = state.inventory[idx];
      if (item.identified === false) {
        dispatch('ADD_SYSTEM', { text: 'You do not know what this item is. Identify it before selling it.' });
        return;
      }
      const price = getSellPrice(item);
      dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: Math.floor(price) });
      dispatch('REMOVE_ITEM', item.id || idx);
      dispatch('ADD_SYSTEM', { text: `Sold ${item.name} for ${Math.floor(price)} gp.` });
      return;
    }

    // Goal setting
    if (cmdLower.startsWith('goal ') || cmdLower.startsWith('set goal ')) {
      const goalText = cmdLower.replace(/^(goal|set goal)\s+/, '').trim();
      if (!goalText) {
        dispatch('ADD_SYSTEM', { text: 'Usage: goal [description]. Example: goal rescue the blacksmith\'s daughter from the goblin camp' });
        return;
      }
      dispatch('SET_GOAL', { title: goalText.length > 80 ? goalText.slice(0, 77) + '...' : goalText, description: goalText });
      dispatch('ADD_SYSTEM', { text: `New goal: "${goalText.length > 80 ? goalText.slice(0, 77) + '...' : goalText}"` });
      return;
    }

    // List goals
    if (cmdLower === 'goals' || cmdLower === 'my goals' || cmdLower === 'show goals') {
      const goals = state.playerGoals || [];
      if (goals.length === 0) {
        dispatch('ADD_SYSTEM', { text: 'No goals set. Type "goal [description]" to set one.' });
      } else {
        const goalList = goals.map(g => {
          const statusIcon = g.status === 'completed' ? '✓' : g.status === 'failed' ? '✗' : g.status === 'sidetracked' ? '↪' : '○';
          return `${statusIcon} ${g.title} [${g.status}]${g.resolution ? ' — ' + g.resolution : ''}`;
        }).join('\n');
        dispatch('ADD_SYSTEM', { text: `Goals:\n${goalList}` });
      }
      return;
    }

    // Oracle question (#8)
    if (cmdLower.startsWith('oracle ') || cmdLower.startsWith('ask ')) {
      const question = cmd.replace(/^(oracle|ask)\s+/, '');
      const likelihoodMatch = question.match(/\b(certain|very likely|likely|even|unlikely|very unlikely|impossible)\b/i);
      const likelihood = likelihoodMatch ? likelihoodMatch[1].toLowerCase() : 'even';
      const cleanQuestion = question.replace(/\b(certain|very likely|likely|even|unlikely|very unlikely|impossible)\b/i, '').trim();
      const result = Oracle.ask(likelihood);
      dispatch('ADD_ORACLE_ENTRY', { question: cleanQuestion, answer: result.answer, roll: result.roll, twist: result.twist });
      dispatch('ADD_SYSTEM', { text: `Oracle: "${cleanQuestion}" — ${result.formatted} (d20: ${result.naturalRoll} + ${result.roll - result.naturalRoll}) [likelihood: ${likelihood}]` });
      return;
    }

    // Rest handling (#3)
    if (cmdLower === 'rest' || cmdLower === 'long rest' || cmdLower === 'make camp') {
      const restSafety = checkRestSafety(state.currentLocation, state.weather, state.timeOfDay);
      if (!restSafety.safe && Math.random() < restSafety.chance) {
        dispatch('ADD_SYSTEM', { text: 'Your rest may be dangerous here. Be prepared for trouble.' });
      }
    }

    // Crafting (#20)
    if (cmdLower.startsWith('craft ')) {
      const craftable = getCraftableRecipes(state.craftingMaterials);
      if (craftable.length === 0) {
        dispatch('ADD_SYSTEM', { text: 'You do not have the materials to craft anything. Gather components from monsters and the environment.' });
        return;
      }
      const recipeName = cmdLower.replace('craft ', '');
      const recipe = craftable.find(r => r.name.toLowerCase() === recipeName.toLowerCase());
      if (recipe) {
        for (const mat of recipe.requires) {
          const found = state.craftingMaterials.find(m => m.name.toLowerCase().includes(mat));
          if (found) dispatch('REMOVE_CRAFTING_MATERIAL', found.name);
        }
        const item = { ...recipe.produces, id: recipe.produces.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now().toString(36) };
        dispatch('ADD_ITEM', item);
        dispatch('ADD_SYSTEM', { text: `You crafted: ${recipe.produces.name}!` });
        checkAchievement('crafter');
      } else {
        dispatch('ADD_SYSTEM', { text: `You can craft: ${craftable.map(r => r.name).join(', ')}. Type "craft [name]" to make one.` });
      }
      return;
    }

    // Hint system (#7)
    if (cmdLower === 'hint' || cmdLower === 'help me') {
      setShowHints(true);
      return;
    }

    // Spell wild magic
    if (SPELL_VERBS.some(v => cmdLower.includes(v))) {
      const d20 = Dice.d20();
      if (d20.result === 1) {
        dispatch('ADD_SYSTEM', { text: `Wild magic surge! ${getWildSurge()}` });
      }
    }

    // Combat fumble
    if (['attack', 'strike', 'slash', 'stab', 'shoot', 'swing'].some(v => cmdLower.includes(v))) {
      const fumbleD20 = Dice.d20();
      if (fumbleD20.result === 1) {
        dispatch('ADD_SYSTEM', { text: `Fumble! ${getFumbleResult(Dice.d20().result)}` });
      }
    }

    // Critical hit against player — body part damage
    const critCheck = Dice.d20();
    if (critCheck.result === 20 && ['attack', 'fight', 'combat', 'defend', 'clash'].some(v => cmdLower.includes(v))) {
      dispatch('DAMAGE_CHARACTER', { amount: 5 + Math.floor(Math.random() * 10), bodyPart: getBodyPartDamage() });
    }

    dispatch('CLEAR_STATUSES');

    // The engine rolls the uncertain action before the narrator sees it.
    let check = null;
    if (!combatRef.current?.active) {
      const inferred = inferCheck(cmd, { difficulty: state.difficulty });
      if (inferred) {
        const checkCurse = curseForCheck(state, inferred.skill);
        if (checkCurse && !checkCurse.revealed) dispatch('REVEAL_CURSE', checkCurse.id);
        check = rollSkillCheck({
          character: effectiveCharacter(state),
          skill: inferred.skill,
          dc: inferred.dc,
          mode: checkCurse ? 'disadvantage' : 'normal',
          bonus: skillBonus(state, inferred.skill),
          proficiencyBonus: state.proficiencyBonus,
          skillProficiencies: state.skillProficiencies,
          skillExpertise: state.skillExpertise,
        });
        pushRoll(check, `${check.label} check`);
      }
    }

    const roll = Dice.consume() || Dice.d20();
    const rollStr = check ? `[d20: ${check.natural}]` : Dice.format(roll);
    dispatch('TICK_BUFFS');
    dispatch('ADD_ACTION', { text: rollStr ? `${cmd} ${rollStr}` : cmd });

    await executeAction(cmd, state, { check });
  }, [state, dispatch, executeAction, checkAchievement, pushRoll, handleDiceCommand, handleItemCommand, handleLootCommand, handleSpellCast, finishCombatVictory]);

  useEffect(() => {
    const onCommand = (event) => {
      const command = event.detail?.command || event.detail;
      if (typeof command === 'string' && command.trim()) handleCommand(command);
    };
    const onItemUse = (event) => {
      const itemId = event.detail?.itemId;
      if (itemId) handleItemUse(itemId);
    };
    const onPanel = (event) => {
      const tab = event.detail?.tab;
      if (tab) openPanel(tab);
    };
    const onToggle = (event) => {
      switch (event.detail?.what) {
        case 'hints': setShowHints(v => !v); break;
        case 'oracle': setShowOracle(v => !v); break;
        case 'context': setShowContext(v => !v); break;
        case 'journal': setShowJournal(v => !v); break;
        default: break;
      }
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
  }, [handleCommand, handleItemUse, openPanel]);

  // Regenerate
  const handleRegenerate = useCallback(async () => {
    const actionText = lastActionRef.current;
    if (!actionText || state.loading) return;

    const h = state.history;
    let lastActionIdx = -1;
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].type === 'action') { lastActionIdx = i; break; }
    }
    if (lastActionIdx < 0) return;

    regeneratingRef.current = true;
    const truncatedHistory = h.slice(0, lastActionIdx);
    const cleanState = { ...state, history: truncatedHistory, turn: Math.max(0, state.turn - 1), gameStarted: true };

    dispatch('RESTORE_STATE', cleanState);
    dispatch('ADD_ACTION', { text: actionText });

    await executeAction(actionText, cleanState);
    regeneratingRef.current = false;
  }, [state, dispatch, executeAction]);

  // Edit and regenerate
  const handleEditRegenerate = useCallback(async (newCmd) => {
    if (!newCmd.trim() || state.loading) return;
    lastActionRef.current = newCmd.trim();

    const h = state.history;
    let lastActionIdx = -1;
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].type === 'action') { lastActionIdx = i; break; }
    }
    if (lastActionIdx < 0) {
      await handleCommand(newCmd.trim());
      return;
    }

    regeneratingRef.current = true;
    const truncatedHistory = h.slice(0, lastActionIdx);
    const cleanState = { ...state, history: truncatedHistory, turn: Math.max(0, state.turn - 1), gameStarted: true };

    dispatch('RESTORE_STATE', cleanState);
    dispatch('ADD_ACTION', { text: newCmd.trim() });

    await executeAction(newCmd.trim(), cleanState);
    regeneratingRef.current = false;
  }, [state, dispatch, executeAction, handleCommand]);


  // Multi-turn undo (#11)
  const handleUndo = useCallback(() => {
    const stack = state.undoStack;
    if (stack.length === 0) return;
    dispatch('POP_UNDO_STATE');
    dispatch('SET_TOAST', 'Undid last turn');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  }, [state.undoStack, dispatch]);

  const canUndo = state.undoStack.length > 0;

  const handleNarrativeRegen = useCallback(() => {
    handleRegenerate();
  }, [handleRegenerate]);

  const handleNarrativeEdit = useCallback((actionText) => {
    const clean = actionText.replace(/\s*\[d20:\s*\d+\]\s*$/i, '').trim();
    setEditAction({ text: clean, nonce: Date.now() });
  }, []);

  const handleSave = (slot) => {
    Store.save(state.username, slot, state);
    dispatch('SET_TOAST', 'Saved!');
    setTimeout(() => dispatch('SET_TOAST', null), 2000);
  };

  const handleLoad = (slot) => {
    const data = Store.load(state.username, slot);
    if (data) {
      const restored = Store.restore(data, getStories());
      restored.gameStarted = true;
      dispatch('RESTORE_STATE', restored);
      dispatch('SET_MODAL', null);
      dispatch('SET_TOAST', 'Loaded!');
      setTimeout(() => dispatch('SET_TOAST', null), 2000);
    }
  };

  return (
    <>
      <div className="game-screen">
        <HudCorner />
        <NarrativeDisplay
          onRegenerateAction={handleNarrativeRegen}
          onEditAction={handleNarrativeEdit}
          streamingText={streamingText}
          rollDetails={rollDetails}
        />
        <StatusFooter onClick={() => openPanel('character')} />
        <CommandInput
          onCommand={handleCommand}
          onUndo={handleUndo}
          canUndo={canUndo}
          onEditRegenerate={handleEditRegenerate}
          editAction={editAction}
          lastActionText={lastActionRef.current}
          disabled={state.loading}
          onStop={handleStop}
          isLoading={state.loading}
        />
      </div>

      {/* Panel Drawer */}
      {drawerOpen === 'panel' && (
        <PanelDrawer
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          onClose={closeDrawer}
        />
      )}

      {/* Context Viewer (AI Workspace) */}
      {showContext && (
        <ContextViewer onClose={() => setShowContext(false)} />
      )}

      {/* Player Journal */}
      {showJournal && (
        <PlayerJournal onClose={() => setShowJournal(false)} />
      )}

      {/* Shop Panel */}
      {shopPanel && (
        <ShopPanel
          initialShop={shopPanel.shop}
          onClose={() => setShopPanel(null)}
        />
      )}

      {/* Combat Status */}
      {combatState?.active && (
        <div className="combat-overlay">
          <div className="combat-status-panel">
            <div className="combat-header">
              <span>Combat — Round {combatState.round}</span>
              <button className="combat-close-btn" onClick={() => setCombatState(null)} title="Flee combat">✕</button>
            </div>
            <div className="combat-initiative">
              {combatState.initiativeOrder.map((c, i) => (
                <div key={i} className={`combat-combatant ${i === combatState.turnIndex ? 'active-turn' : ''} ${c.type === 'enemy' && c.hp <= 0 ? 'defeated' : ''}`}>
                  <span className="combatant-name">{c.name}</span>
                  <span className="combatant-type">{c.type}</span>
                  <div className="combatant-hp-bar">
                    <div className="combatant-hp-fill" style={{ width: `${Math.max(0, (c.hp / c.maxHp) * 100)}%`, background: c.hp / c.maxHp > 0.5 ? 'var(--accent2)' : c.hp / c.maxHp > 0.25 ? 'var(--warn)' : 'var(--danger)' }} />
                  </div>
                  <span className="combatant-hp-text">{c.hp}/{c.maxHp}</span>
                </div>
              ))}
            </div>
            <div className="combat-log">
              {combatState.log.slice(-3).reverse().map((entry, i) => (
                <div key={i} className="combat-log-entry">{entry.narrative}</div>
              ))}
            </div>
            {isPlayerTurn(combatState) && (
              <div className="combat-actions">
                {[
                  ['attack', 'Attack'], ['defend', 'Defend'], ['dodge', 'Dodge'],
                  ['disengage', 'Disengage'], ['dash', 'Dash'], ['flee', 'Flee'],
                ].map(([action, label]) => (
                  <button key={action} className="btn-tiny combat-action-btn" onClick={() => handleCommand(action)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {!isPlayerTurn(combatState) && (
              <button className="btn-primary combat-next-btn" onClick={() => {
                const result = executeMonsterTurn(combatRef.current);
                if (import.meta.env.DEV) window.__lastMonsterResult = result;
                if (!result?.state) return;
                const updated = result.state;
                dispatch('ADD_SYSTEM', { text: result.narrative || 'The enemy acts.' });
                const endResult = checkCombatEnd(updated);
                if (endResult === 'victory') {
                  finishCombatVictory(updated);
                } else if (endResult === 'defeat') {
                  dispatch('ADD_SYSTEM', { text: 'Defeated!' });
                  dispatch('RESET_DEATH_SAVES');
                  setCombatState(null);
                } else {
                  if (updated.playerHp < state.character.hp) dispatch('UPDATE_CHARACTER', { hp: updated.playerHp });
                  setCombatState(updated);
                }
              }}>
                Continue (Enemy Turn)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hint Panel */}
      {showHints && (
        <HintPanel state={state} onClose={() => setShowHints(false)} />
      )}

      {/* Oracle Panel */}
      {showOracle && (
        <OraclePanel state={state} onClose={() => setShowOracle(false)} />
      )}

      {/* Roll Details Toast (#15) */}
      {rollDetails && (
        <div className="roll-details-toast">
          <span className="roll-check">{rollDetails.check}</span>
          <span className="roll-formula">d20({rollDetails.roll}) + {rollDetails.modifier} = {rollDetails.roll + rollDetails.modifier} vs DC {rollDetails.dc}</span>
          <span className={`roll-result ${rollDetails.result}`}>{rollDetails.result}</span>
        </div>
      )}

      {/* Modals */}
      {state.activeModal === 'save' && (
        <SaveLoadModal onSave={handleSave} onLoad={handleLoad} onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'help' && (
        <HelpModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'map' && (
        <MapModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'journal' && (
        <JournalModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'achievements' && (
        <AchievementsModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'dice' && (
        <DiceTray onClose={() => dispatch('SET_MODAL', null)} />
      )}
      {state.activeModal === 'rest' && (
        <RestModal onClose={() => dispatch('SET_MODAL', null)} />
      )}
      <DeathSaves />
      {!state.tutorialSeen && (
        <TutorialOverlay onClose={() => dispatch('SET_TUTORIAL_SEEN')} />
      )}

      {state.toast && <div className="toast">{state.toast}</div>}
    </>
  );
}

// --- SaveLoadModal ---
function SaveLoadModal({ onSave, onLoad, onClose }) {
  const { state } = useGame();
  const [, setRevision] = useState(0);
  const saves = Object.entries(Store.get(state.username)).filter(([k]) => k.startsWith('slot_'));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Save / Load</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="save-slots">
          {(() => {
            const allSlots = new Set([1, 2, 3, 4, 5, 6, 7, 8]);
            saves.forEach(([k]) => { const n = parseInt(k.replace('slot_', ''), 10); if (!isNaN(n)) allSlots.add(n); });
            return [...allSlots].sort((a, b) => a - b);
          })().map(slot => {
            const key = `slot_${slot}`;
            const data = saves.find(([k]) => k === key);
            return (
              <div key={slot} className="save-slot">
                <div className="save-slot-num">Slot {slot}</div>
                {data ? (
                  <div className="save-slot-info">
                    <span>{data[1].character?.name}</span>
                    <span>Turn {data[1].turn}, Lv {data[1].level}, Day {data[1].day || 1}</span>
                    <span className="save-date">{new Date(data[1].savedAt).toLocaleDateString()}</span>
                  </div>
                ) : (
                  <div className="save-slot-empty">Empty</div>
                )}
                <div className="save-slot-actions">
                  <button className="btn-tiny" onClick={() => { onSave(slot); setRevision(r => r + 1); }}>Save</button>
                  {data && <button className="btn-tiny" onClick={() => { if (window.confirm('Load this save? Current progress will be lost.')) onLoad(slot); }}>Load</button>}
                  {data && <button className="btn-tiny danger" onClick={() => { Store.delete(state.username, slot); onClose(); }}>Del</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// --- HelpModal ---
function HelpModal({ onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Help & Shortcuts</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="help-content">
          <p>Type commands to interact with the world. The AI Game Master narrates your story.</p>
          <p>Type <kbd>/</kbd> in the input for a command palette.</p>

          <h3>Special Commands</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>oracle [question]</kbd></td><td>Ask a yes/no question of fate</td></tr>
              <tr><td><kbd>frame [description]</kbd></td><td>Frame the next scene</td></tr>
              <tr><td><kbd>craft [name]</kbd></td><td>Craft an item from materials</td></tr>
              <tr><td><kbd>hint</kbd></td><td>Get hints when stuck</td></tr>
              <tr><td><kbd>rest / make camp</kbd></td><td>Rest and recover</td></tr>
              <tr><td><kbd>content [places|items|curses|stories]</kbd></td><td>Browse the partial content library</td></tr>
              <tr><td><kbd>place [environment]</kbd></td><td>Generate and visit a new place</td></tr>
            </tbody>
          </table>

          <h3>Panels</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>C</kbd></td><td>Character sheet</td></tr>
              <tr><td><kbd>I</kbd></td><td>Inventory</td></tr>
              <tr><td><kbd>B</kbd></td><td>Spellbook</td></tr>
              <tr><td><kbd>Q</kbd></td><td>Quest log</td></tr>
              <tr><td><kbd>L</kbd></td><td>Codex / Lore</td></tr>
            </tbody>
          </table>

          <h3>Modals</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>M</kbd></td><td>World Map</td></tr>
              <tr><td><kbd>D</kbd></td><td>Dice tray</td></tr>
              <tr><td><kbd>🏕</kbd></td><td>Rest & recovery</td></tr>
              <tr><td><kbd>J</kbd></td><td>Journal / History</td></tr>
              <tr><td><kbd>Ctrl+S</kbd></td><td>Save / Load</td></tr>
              <tr><td><kbd>Ctrl+A</kbd></td><td>Achievements</td></tr>
              <tr><td><kbd>Ctrl+H</kbd></td><td>Hints</td></tr>
              <tr><td><kbd>Ctrl+O</kbd></td><td>Oracle</td></tr>
              <tr><td><kbd>Esc</kbd></td><td>Close any panel</td></tr>
            </tbody>
          </table>

          <h3>Input</h3>
          <table className="help-table">
            <tbody>
              <tr><td><kbd>/</kbd></td><td>Command palette</td></tr>
              <tr><td><kbd>↑↓</kbd></td><td>Command history</td></tr>
              <tr><td><kbd>Ctrl+Z</kbd></td><td>Undo last turn</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- MapModal ---
function MapModal({ onClose }) {
  const { state } = useGame();
  const locations = state.codex?.locations || [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content map-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>World Map</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="map-container">
          <div className="map-current">
            <span className="map-you-are">You are at</span>
            <span className="map-current-loc">{state.currentLocation}</span>
          </div>
          <div className="map-grid">
            {locations.length === 0 && (
              <div className="map-empty">
                <p>No locations discovered yet.</p>
                <p className="map-hint">Explore the world to reveal locations on your map.</p>
              </div>
            )}
            {locations.map((loc, i) => (
              <div key={i} className={`map-node ${loc.name === state.currentLocation ? 'current' : ''}`}>
                <div className="map-node-dot" />
                <span className="map-node-name">{loc.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- JournalModal ---
function JournalModal({ onClose }) {
  const { state } = useGame();
  const history = state.history || [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content journal-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Journal</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="journal-container">
          <div className="journal-meta">
            <span>Turn {state.turn}</span>
            <span>Level {state.level}</span>
            <span>Day {state.day}</span>
            <span>{state.currentLocation}</span>
            <span>Gold {state.resources?.gold || 0}</span>
          </div>
          <div className="journal-entries">
            {history.length === 0 && <div className="journal-empty">Your journey is just beginning.</div>}
            {(() => {
              const days = [];
              let current = [];
              for (const entry of history) {
                if (entry.type === 'day_break' && current.length > 0) {
                  days.push(current);
                  current = [];
                }
                current.push(entry);
              }
              if (current.length > 0) days.push(current);

              return days.map((entries, di) => (
                <div key={di} className="journal-day-group">
                  <div className="journal-day-header">Day {di + 1} — {entries.length} entries</div>
                  {entries.map((entry, i) => (
                    <div key={i} className={`journal-entry journal-${entry.type}`}>
                      <span className="journal-turn">T{entry.turn}</span>
                      <span className="journal-text">
                        {entry.type === 'action' ? '> ' : ''}{entry.text.slice(0, 120)}{entry.text.length > 120 ? '...' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ));
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- AchievementsModal (#26) ---
function AchievementsModal({ onClose }) {
  const { state } = useGame();
  const unlocked = state.achievements || [];
  const allAch = Object.values(ACHIEVEMENTS);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Achievements ({unlocked.length}/{allAch.length})</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="achievements-list">
          {allAch.map(ach => {
            const earned = unlocked.find(u => u.id === ach.id);
            return (
              <div key={ach.id} className={`achievement-item ${earned ? 'earned' : 'locked'}`}>
                <span className="achievement-icon">{earned ? '★' : '☆'}</span>
                <div className="achievement-info">
                  <span className="achievement-name">{ach.name}</span>
                  <span className="achievement-desc">{ach.description}</span>
                </div>
                {earned && <span className="achievement-turn">T{earned.unlockedAt}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
