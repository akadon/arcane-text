import { parseStateBlock, stripNarrativeArtifacts } from '../../ai/index';
import {
  isPlaceFragment, detectAcquiredItems, detectDirectHandoffItems, isMysteryItemName, detectUsedItems, detectNpcMentions, detectLocationChange,
  detectAcquiredGold, detectCharacterForm,
} from '../extraction/narrative-parser';
import { reconcileTurnExtraction } from '../extraction/reconciler.js';
import { transactDatoms } from '../memory/datalog-store.js';
import { composeJournalEntry } from '../world/living-systems.js';
import { scoreRlvrRollout } from './rlvr-oracle.js';
import { applyEvent } from './events.js';
import { computePassivePerception, getRandomVoice } from '../world/systems';
import { effectiveStats, skillBonus } from '../rules/equipment';
import { scanProseSlop } from '../../ai/narrator/slop-guard';
import { resolveDelta } from './resolve-delta.js';
import { getEnemyNextIntent, getBossVillainAction } from '../rules/tactical-open';
import { createSeededRng } from '../rules/prng';
import { executeCompanionGambit } from '../world/companions';
import { settleCombatVictoryDraft } from './rewards.js';
import { lootLabel } from '../world/item-generator';
import { extractEntityContext } from '../memory/chronicle-memory';
import { applyFormAndAnatomyEvents } from './transformation.js';
import { followIdentity } from '../world/hero-continuity.js';
import { snapshotHeroIdentity } from '../world/society/witness-identity.js';
import { detectFavorChange } from '../world/relationships';
import { detectSocialTone, getReputationProfile } from '../world/reputation.js';
import { buildCompactStateSheet } from '../memory/vector-store.js';
import { buildStructuredRecap } from './recap.js';

function detectSceneType(text, cmd) {
  const combined = `${cmd} ${text}`.toLowerCase();
  if (/\b(attack|strike|slash|stab|ambush|combat|clash|lunges)\b/.test(combined)) return 'combat';
  if (/\b(talk|speak|ask|tell|say|reply|convince|persuade|bargain)\b/.test(combined)) return 'dialogue';
  if (/\b(rest|sleep|camp|meditate|craft|heal|recover)\b/.test(combined)) return 'downtime';
  return 'exploration';
}

/**
 * Phase 2: Validate the GM reply against the draft and produce ONE final committed state.
 * Enforces all §2A–§2D and §5 invariants atomically.
 */
export function commitTurnDraft({ draft, rawReply, options = {} } = {}) {
  const events = [...(draft.preEvents || [])];
  let staged = draft.draftState;
  const { prose, updates: parsedUpdates, truncated } = parseStateBlock(rawReply);
  const updates = parsedUpdates.filter(u =>
    !(u.type === 'LOCATION' && isPlaceFragment(u.value)) &&
    !(u.type === 'RUMOR' && isPlaceFragment(u.name)));

  if (truncated) {
    staged = applyEvent(staged, events, 'ADD_SYSTEM', { text: 'The reply ran long; the chronicle continues smoothly.' });
  }

  const stripped = prose || stripNarrativeArtifacts(rawReply) || 'The moment holds in quiet suspense.';
  const pp = computePassivePerception(effectiveStats(staged)) + skillBonus(staged, 'perception');
  const percMatch = stripped.match(/\[PERCEPTION\]\s*(.+)/i);
  const passiveAside = percMatch ? { skill: `Passive Perception (${pp})`, text: percMatch[1] } : null;
  if (percMatch) staged = applyEvent(staged, events, 'ADD_SYSTEM', { text: `(Passive Perception ${pp}): ${percMatch[1]}` });

  const sceneBlocksUpdate = updates.find(u => u.type === 'SCENE_BLOCKS');
  const cleanProse = stripped.replace(/\[PERCEPTION\]\s*.+/gi, '').trim() || stripped;

  // Snapshot scene metadata on the narration entry so historical paged views never drift
  const locUpdate = updates.find(u => u.type === 'LOCATION')?.value || staged.currentLocation || 'Aurelia Crossing';
  const weatherUpdate = updates.find(u => u.type === 'WEATHER')?.value || staged.weather || 'clear';
  const timeUpdate = updates.find(u => u.type === 'TIME')?.value || staged.timeOfDay || 'morning';
  const imageTagsUpdate = updates.find(u => u.type === 'IMAGE_TAGS');
  const imageMetaUpdate = updates.find(u => u.type === 'IMAGE_META');
  staged = applyEvent(staged, events, 'ADD_NARRATION', {
    text: cleanProse,
    passiveAside,
    sceneBlocks: sceneBlocksUpdate?.value || null,
    imageTags: imageTagsUpdate?.value || '',
    imageMode: imageMetaUpdate?.mode || '',
    imageNegTags: imageMetaUpdate?.negTags || '',
    sceneMeta: {
      location: locUpdate,
      day: staged.day || 1,
      timeOfDay: timeUpdate,
      weather: weatherUpdate,
      turn: staged.turn || 0,
    },
  });

  const slopReport = scanProseSlop(cleanProse);
  staged = applyEvent(staged, events, 'UPDATE_SLOP_STATS', {
    turnsScanned: (staged.slopStats?.turnsScanned || 0) + 1,
    totalHits: (staged.slopStats?.totalHits || 0) + slopReport.hitCount,
    lastIssues: slopReport.issues,
  });

  const resolution = resolveDelta({ nextState: staged, events, draft, options, updates, cleanProse });
  let { nextState, formChanged, locationChanged, clockClimax } = resolution;
  const { declaredItems, smallTalk, changeAllowed, threatShift, unlockedAchievements } = resolution;

  // Advance combat telemetry (Escalation Die, next telegraphed Intent, Boss Villain Actions, Companion Gambit)
  if (nextState.combat?.active && !updates.some(u => u.type === 'COMBAT_END')) {
    const nextRound = (nextState.combat.round || 1) + 1;
    const activeFoe = (nextState.combat.enemies || []).find(e => !e.defeated && e.hp > 0);
    const nextIntent = activeFoe ? getEnemyNextIntent(activeFoe, nextRound, nextState.combat.threatTrait) : null;
    nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', {
      round: nextRound,
      escalation: Math.min(6, (nextState.combat.escalation ?? 0) + 1),
      ...(nextIntent ? { nextIntent } : {}),
    });
    const bossLine = activeFoe ? getBossVillainAction(nextRound, activeFoe) : null;
    if (bossLine) nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚠ Boss Action: ${bossLine}` });
    if ((nextState.companions || []).length > 0 && nextState.combat?.active) {
      const compRand = createSeededRng((nextState.rngSeed || 1337) + (nextState.turn || 0) * 179 + 5);
      const act = executeCompanionGambit(nextState.companions[0], nextState, compRand);
      if (act) {
        if (act.kind === 'heal' && act.heal > 0) {
          const newHp = Math.min(nextState.character?.maxHp || 10, (nextState.character?.hp || 0) + act.heal);
          nextState = applyEvent(nextState, events, 'UPDATE_CHARACTER', { hp: newHp });
        } else if (act.kind === 'relieve_strain' && act.track) {
          nextState = applyEvent(nextState, events, 'ADJUST_STRAIN', { track: act.track, delta: act.delta || -1 });
        } else if (act.kind === 'guard_strike') {
          nextState = applyEvent(nextState, events, 'ADD_BUFF', { id: `comp_guard_${nextState.turn}`, name: `${act.companion}'s Guard`, ac: act.acBonus || 2, rounds: 1 });
        }
        if (act.damage > 0 && act.targetId) {
          const enemies = (nextState.combat.enemies || []).map(e => {
            if (e.id !== act.targetId) return e;
            const nhp = Math.max(0, e.hp - act.damage);
            return { ...e, hp: nhp, defeated: nhp <= 0, ...(act.stripGuard ? { guarding: false } : {}) };
          });
          nextState = applyEvent(nextState, events, 'UPDATE_COMBAT', { enemies });
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚔ Gambit: ${act.summary}` });
          if (enemies.every(e => e.defeated || e.hp <= 0)) {
            nextState = settleCombatVictoryDraft(nextState, events, { random: compRand });
            unlockedAchievements.push('first_blood');
          }
        } else {
          nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `⚔ Gambit: ${act.summary}` });
        }
      }
    }
  }

  // Scene type fallback
  const sceneSet = updates.find(u => u.type === 'SCENE_TYPE');
  if (!sceneSet) {
    const nextSceneType = nextState.combat?.active ? 'combat' : detectSceneType(cleanProse, draft.command);
    nextState = applyEvent(nextState, events, 'SET_SCENE_TYPE', nextSceneType === 'combat' && nextState.combatStyle === 'story' ? 'exploration' : nextSceneType);
  }

  // Narrative prose fallback scanning (items, NPCs, locations, deduplicated non-quoted gold, strict form detection)
  // Scripted scenes declare their rewards. A clue in the prose is not an inventory item.
  const scripted = Boolean(nextState.guidedMode);
  const acquired = scripted
    ? []
    : smallTalk
      ? detectDirectHandoffItems(cleanProse, nextState.inventory)
      : detectAcquiredItems(cleanProse, nextState.inventory, declaredItems);
  for (const found of acquired) {
    const identified = !isMysteryItemName(found.name);
    const itemToAdd = { ...found.item, identified };
    nextState = applyEvent(nextState, events, 'ADD_ITEM', itemToAdd);
    nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `Acquired: ${lootLabel(itemToAdd)}` });
  }
  const used = scripted ? [] : detectUsedItems(cleanProse, nextState.inventory);
  for (const itemName of used) {
    const found = (nextState.inventory || []).find(i => i?.id && i.name?.toLowerCase() === itemName.toLowerCase());
    if (found) nextState = applyEvent(nextState, events, 'REMOVE_ITEM', found.id);
  }
  const npcMentions = detectNpcMentions(cleanProse, nextState.codex?.npcs || []);
  for (const mention of npcMentions) {
    if (mention.name.toLowerCase() === nextState.character?.name?.toLowerCase()) continue;
    const existing = (nextState.codex?.npcs || []).find(n => n.name.toLowerCase() === mention.name.toLowerCase());
    if (!existing) {
      const desc = mention.context || extractEntityContext(cleanProse, mention.name) || `Met near ${nextState.currentLocation}`;
      nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'npcs', entry: { name: mention.name, description: desc } });
    }
  }
  if (!scripted && !updates.some(u => u.type === 'LOCATION')) {
    const newLocation = detectLocationChange(cleanProse);
    if (newLocation && newLocation !== nextState.currentLocation && newLocation !== 'Unknown') {
      locationChanged = true;
      const locSummary = extractEntityContext(cleanProse, newLocation, 'Charted during your travels.');
      nextState = applyEvent(nextState, events, 'SET_LOCATION', { name: newLocation, summary: locSummary });
      const exists = (nextState.codex?.locations || []).find(l => l.name.toLowerCase() === newLocation.toLowerCase());
      if (!exists) {
        nextState = applyEvent(nextState, events, 'ADD_CODEX', { category: 'locations', entry: { name: newLocation, description: locSummary } });
      }
    }
  }

  // Deduplicated prose gold fallback (only if JSON didn't already grant gold/loot, and guarded against repeated prose)
  const goldHandled = updates.some(u => (u.type === 'RESOURCE' && u.name === 'gold') || (u.type === 'LOOT' && Number(u.gold) > 0));
  if (!scripted && !smallTalk && !goldHandled) {
    const proseGold = detectAcquiredGold(cleanProse);
    const proseGoldTx = `prose_gold_${cleanProse.slice(0, 64).toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${proseGold}`;
    if (proseGold > 0 && !nextState.claimedRewards?.[proseGoldTx]) {
      nextState = applyEvent(nextState, events, 'CLAIM_REWARD', { id: proseGoldTx, source: 'prose_gold', gold: proseGold });
      nextState = applyEvent(nextState, events, 'ADJUST_RESOURCE', { resource: 'gold', delta: proseGold });
      nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `💰 Gained ${proseGold} gold.` });
    }
  }

  const formHandled = Boolean(updates.some(u => u.type === 'CHARACTER_FORM') || threatShift?.form);
  if (changeAllowed && !scripted && !formHandled) {
    const detectedForm = detectCharacterForm(cleanProse, nextState.character?.form);
    if (detectedForm && detectedForm !== nextState.character?.form) {
      nextState = applyFormAndAnatomyEvents(nextState, events, {
        nextForm: detectedForm,
        description: '',
        witnessed: ['town', 'scifi'].includes(nextState.locationEnvironment),
      });
      formChanged = true;
    }
  }

  let heroRenamed = false;
  if (!draft.skipStateUpdates && !options.isOpening) {
    const hero = nextState.character;
    const identity = followIdentity(hero, draft.command, cleanProse, imageMetaUpdate?.mode, formChanged);
    if (hero.name !== identity.name || hero.storyBody !== identity.storyBody) {
      nextState = applyEvent(nextState, events, 'UPDATE_CHARACTER', {
        name: identity.name, formerNames: identity.formerNames, storyBody: identity.storyBody, identityVersion: 1,
      });
      if (hero.name !== identity.name) {
        heroRenamed = true;
        nextState = applyEvent(nextState, events, 'ADD_SYSTEM', { text: `Now known as ${identity.name} · formerly ${hero.name}` });
      }
    }
  }

  // NPC memory, voices, witness-scoped hero identity & favor/reputation tracking for present NPCs
  const heroIdentityNow = snapshotHeroIdentity(nextState.character);
  const presentNpcs = [];
  const favorShiftedNpcs = new Set();
  for (const npc of (nextState.codex?.npcs || [])) {
    if (npc.name && cleanProse.toLowerCase().includes(npc.name.toLowerCase())) {
      presentNpcs.push(npc.name);
      const existingMem = nextState.npcMemory?.[npc.name];
      if (!existingMem) {
        nextState = applyEvent(nextState, events, 'NPC_MEMORY', {
          name: npc.name,
          text: `Met at ${nextState.currentLocation}`,
          knowledge: `met at ${nextState.currentLocation}`,
          location: nextState.currentLocation,
          knownHeroIdentity: heroIdentityNow,
        });
      } else if ((formChanged || heroRenamed) && (!existingMem.location || existingMem.location === nextState.currentLocation)) {
        nextState = applyEvent(nextState, events, 'NPC_MEMORY', {
          name: npc.name,
          location: nextState.currentLocation,
          knownHeroIdentity: heroIdentityNow,
        });
      }
      if (!nextState.npcVoices?.[npc.name]) {
        const voice = getRandomVoice(npc.name);
        nextState = applyEvent(nextState, events, 'SET_NPC_VOICE', {
          name: npc.name,
          tone: voice.tone,
          vocabulary: voice.vocabulary,
          mannerisms: voice.mannerisms,
        });
      }
      const favorDelta = detectFavorChange(draft.command, npc.name);
      if (favorDelta !== 0) {
        favorShiftedNpcs.add(npc.name);
        nextState = applyEvent(nextState, events, 'UPDATE_NPC_RELATIONSHIP', { name: npc.name, delta: favorDelta });
      }
      if (favorDelta < 0) nextState = applyEvent(nextState, events, 'RECORD_GRUDGE', { name: npc.name, delta: favorDelta, scar: draft.command.slice(0, 48) });
    }
  }

  // Living Reputation & social tone consequences (even when player uses pronouns instead of naming the NPC)
  if (!draft.skipStateUpdates && !options.isOpening && !scripted) {
    const socialTone = detectSocialTone(draft.command, cleanProse);
    if (socialTone.delta !== 0) {
      const loc = nextState.currentLocation || 'Aurelia Crossing';
      const repDelta = Math.max(-2, Math.min(2, socialTone.delta));
      nextState = applyEvent(nextState, events, 'SET_REPUTATION', { faction: loc, delta: repDelta });
      for (const npcName of presentNpcs.slice(0, 2)) {
        if (favorShiftedNpcs.has(npcName)) continue;
        nextState = applyEvent(nextState, events, 'UPDATE_NPC_RELATIONSHIP', { name: npcName, delta: socialTone.delta });
        if (socialTone.delta < 0) {
          nextState = applyEvent(nextState, events, 'RECORD_GRUDGE', {
            name: npcName,
            delta: socialTone.delta,
            scar: socialTone.reason || draft.command.slice(0, 48),
          });
        }
      }
      if (Math.abs(socialTone.delta) >= 2) {
        nextState = applyEvent(nextState, events, 'ADD_SYSTEM', {
          text: socialTone.delta < 0
            ? `⚠ Reputation fell in ${loc} (${socialTone.reason || 'rude conduct'}).`
            : `✦ Reputation rose in ${loc} (${socialTone.reason || 'goodwill'}).`,
        });
      }
    }
  }

  // Refresh structured recap after commit (§2D)
  const recap = buildStructuredRecap(nextState);
  if (recap) nextState = applyEvent(nextState, events, 'SET_SESSION_RECAP', recap);

  // Compare committed totals and reconcile arrival sceneMeta so page, recap, and save always agree.
  const before = draft.committedState;
  const received = [];
  const receipts = [];
  const count = (state, id) => (state.inventory || []).filter(it => it.id === id).reduce((n,it) => n + (it.quantity ?? it.qty ?? 1), 0);
  for (const [id, it] of new Map((nextState.inventory || []).map(it => [it.id, it]))) {
    const delta = count(nextState, id) - count(before, id);
    if (delta > 0) {
      const label = `+${delta} ${it.identified === false ? 'unidentified item' : it.name}`;
      received.push(label);
      receipts.push({ label, kind: 'item', source: it.source || nextState.currentLocation || 'found' });
    }
  }
  for (const key of ['gold','rations','torches','ammo']) {
    const delta = (nextState.resources?.[key] || 0) - (before.resources?.[key] || 0);
    if (delta > 0) {
      const label = `+${delta} ${key}`;
      received.push(label);
      receipts.push({ label, kind: 'resource', source: nextState.currentLocation || 'reward' });
    }
  }
  if (nextState.xp > before.xp) {
    const label = `+${nextState.xp - before.xp} XP`;
    received.push(label);
    receipts.push({ label, kind: 'xp', source: 'milestone' });
  }
  const narrIdx = nextState.history.findLastIndex(entry => entry.type === 'narration');
  if (narrIdx >= before.history.length) {
    const history = nextState.history.slice();
    const prevMeta = history[narrIdx].sceneMeta || {};
    const reconciledMeta = {
      ...prevMeta,
      location: nextState.currentLocation || prevMeta.location || 'Aurelia Crossing',
      day: nextState.day || prevMeta.day || 1,
      timeOfDay: nextState.timeOfDay || prevMeta.timeOfDay || 'morning',
      weather: nextState.weather || prevMeta.weather || 'clear',
      turn: nextState.turn || prevMeta.turn || 0,
      ...(nextState.day !== before.day ? { fromDay: before.day || 1 } : {}),
      ...(nextState.currentLocation !== before.currentLocation ? { fromLocation: before.currentLocation } : {}),
    };
    const repSnap = getReputationProfile(nextState, nextState.currentLocation);
    const { recalled } = buildCompactStateSheet(nextState, draft.command || '');
    const goldAfter = Number(nextState.resources?.gold || 0);
    const goldBefore = Number(before.resources?.gold || 0);
    const infoSheet = {
      location: nextState.currentLocation || 'Aurelia Crossing',
      hp: nextState.character?.hp ?? 0,
      maxHp: nextState.character?.maxHp ?? 0,
      gold: goldAfter,
      goldDelta: goldAfter - goldBefore,
      xp: nextState.xp || 0,
      level: nextState.level || 1,
      repLabel: repSnap.label,
      repScore: repSnap.score,
      repIcon: repSnap.icon,
      form: nextState.character?.form || '',
      missionAnchor: nextState.memoryBank?.missionAnchor || '',
      activeQuests: (nextState.quests?.active || []).slice(0, 3).map(q => q.title),
      deltas: received.slice(0, 5),
      recalled: recalled.slice(0, 4).map(a => ({ id: a.id, turn: a.turn, text: a.text })),
    };
    history[narrIdx] = {
      ...history[narrIdx],
      sceneMeta: reconciledMeta,
      infoSheet,
      ...(received.length ? { received, receipts } : {}),
    };
    nextState = { ...nextState, history };
  }

  // Single undo snapshot + single patchTimeline entry spanning committedState -> nextState (§2A)
  if (!options.isOpening) {
    nextState = applyEvent(nextState, events, 'PUSH_UNDO_STATE', { state: draft.committedState });
    nextState = applyEvent(nextState, events, 'COMMIT_TURN_PATCH', {
      beforeState: draft.committedState,
      label: (draft.command || 'Turn').slice(0, 48),
    });
  }

  if (nextState.level >= 5) unlockedAchievements.push('champion');
  if (nextState.level >= 10) unlockedAchievements.push('legend');
  if ((nextState.resources?.gold || 0) >= 500) unlockedAchievements.push('wealthy');

  const rollDetails = draft.check
    ? {
      check: draft.check.label || draft.check.skill || 'Check',
      roll: draft.check.natural ?? draft.check.total,
      modifier: draft.check.modifier ?? 0,
      dc: draft.check.dc,
      result: draft.check.success === true ? 'success' : draft.check.success === false ? 'failure' : '',
    }
    : null;

  const extraction = reconcileTurnExtraction({
    rawReply,
    state: nextState,
    declaredUpdates: updates,
  });

  // Live Datalog EAVT commit, diegetic hero journal, and RLVR rollout quality score
  if (!options.isOpening && cleanProse) {
    const nextDatalog = transactDatoms(nextState.datalog, [
      { e: nextState.character?.name || 'Hero', a: 'visited', v: nextState.currentLocation || 'Aurelia Crossing' },
    ], nextState.turn || 1);
    nextState = applyEvent(nextState, events, 'SET_DATALOG', nextDatalog);
    const jEntry = composeJournalEntry(nextState, cleanProse.split(/(?<=[.!?])\s+/)[0] || cleanProse);
    if (jEntry) nextState = applyEvent(nextState, events, 'APPEND_JOURNAL', jEntry);
    const rlvr = scoreRlvrRollout({ parseOk: true, prose: cleanProse, clampedFieldCount: 0 });
    nextState = applyEvent(nextState, events, 'RECORD_RLVR_SCORE', { turn: nextState.turn || 1, reward: rlvr.reward, clicheHits: rlvr.clicheHits });
  }

  return {
    committedState: nextState,
    cleanProse,
    updates,
    events,
    rollDetails,
    locationChanged,
    formChanged,
    clockClimax,
    extractionReport: extraction.report,
    imageTags: imageTagsUpdate?.value || '',
    imageMode: imageMetaUpdate?.mode || '',
    imageChanged: imageMetaUpdate?.changed,
    imageNegTags: imageMetaUpdate?.negTags || '',
    unlockedAchievements: [...new Set(unlockedAchievements)],
  };
}
