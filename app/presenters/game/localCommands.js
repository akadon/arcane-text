// Read-only and pure local command handlers extracted from useCommandRouter.js.
// None of these commands call the AI narrator or advance the world clock/turn.

import { namePatch } from '../../../engine/world/hero-continuity.js';
import { claimEligibleReward } from '../../../engine/core/turn-engine';
import { createSeededRng } from '../../../engine/rules/prng';
import { generateLoot, lootLabel, generateCursedItem, generateItem as generateRandomItem, identifyItem } from '../../../engine/world/item-generator';
import { parseDiceCommand, rollExpression, rollSkillCheck, rollSavingThrow } from '../../../engine/rules/dice-engine';
import { effectiveCharacter, skillBonus, saveBonus } from '../../../engine/rules/equipment';
import { canUnequipItem } from '../../../engine/rules/curses';
import { Oracle } from '../../../ai/index';
import { checkRestSafety, getCraftableRecipes } from '../../../engine/world/systems';
import { createHaldenSocialDuel } from '../../../engine/core/dock-clerk-adventure';
import { createSocialDuel } from '../../../engine/rules/social-duel';
import { getContentLibrary, CONTENT_COUNTS } from '../../../engine/catalog/content/index';
import { resolveCleanFlee } from '../../../engine/rules/combat/intents.js';
import { tryHandleFeatureCommand } from './featureCommands.js';

export function tryHandleLocalCommand({
  rawInput, cmd, cmdLower, current, dispatch, setSubject, setShowHints,
  setTurnNotice, oracleRequestRef, openPanel, pushRoll,
}) {
  const rawTrimmed = String(rawInput || '').trim();
  if (/^(?:\(\s*ooc\s*:|\(\(|\[\s*ooc\b)/i.test(rawTrimmed)) {
    const cleanQuestion = rawTrimmed.replace(/^(?:\(\s*ooc\s*:|\(\(|\[\s*ooc\s*:?)\s*/i, '').replace(/(?:\)\)|\)|\])$/, '').trim();
    setSubject({ question: cleanQuestion || 'Check current character status and rules' });
    return { handled: true, readOnly: true };
  }
  if (/^\/?clean\s+flee$/i.test(rawTrimmed) && current.combat?.active && !current.loading) {
    const flee = resolveCleanFlee(current);
    if (flee.tickedClockId) dispatch('ADVANCE_WORLD_CLOCK', { id: flee.tickedClockId, delta: 1 });
    dispatch('ADJUST_DREAD', flee.dreadDelta);
    dispatch('END_COMBAT');
    dispatch('ADD_SYSTEM', { text: `🏃 ${flee.campaignLoss}` });
    return { handled: true, readOnly: false };
  }
  if (/^\/name(?:\s|$)/i.test(rawTrimmed)) {
    const name = cmd.slice(4).trim();
    if (!current.loading && name && name.length <= 36) {
      dispatch('UPDATE_CHARACTER', { ...namePatch(current.character, name), identityVersion: 1 });
      setTurnNotice({ kind: 'info', text: `Now known as ${name}. No turn taken.` });
    } else {
      setTurnNotice({ kind: 'info', text: 'Use /name followed by a name up to 36 characters when the narrator is idle.' });
    }
    return { handled: true, readOnly: false };
  }
  if (/^info(?:\s|$)/i.test(cmd)) {
    setSubject({ question: cmd.slice(4).trim() });
    return { handled: true, readOnly: true };
  }
  if (current.loading) {
    setTurnNotice({ kind: 'info', text: 'The Game Master is still writing. Wait a moment.' });
    return { handled: true, readOnly: true };
  }
  if (/^(?:(?:open|show|check|inspect|view)(?: me)? (?:my |the )?)?(?:inventory|pack|equipment|gear)[.?]?$|^what am i carrying\??$/i.test(cmd)) {
    openPanel('pack');
    return { handled: true, readOnly: true };
  }

  // Closed loot loophole: plain `loot` / `roll loot` claims ONLY eligible unclaimed rewards
  const lootMatch = cmd.match(/^roll\s+(item|treasure|loot|curse|trinket)(?:\s+(common|uncommon|rare|very rare|legendary))?$/i);
  if (lootMatch || cmdLower === 'loot') {
    const claim = claimEligibleReward(current);
    if (claim.ok) {
      dispatch('COMMIT_TURN_STATE', { state: claim.state });
      setTurnNotice({ kind: 'info', text: claim.summary });
    } else {
      setTurnNotice({ kind: 'info', text: claim.reason });
    }
    return { handled: true, readOnly: false };
  }

  const hasSlash = String(rawInput || '').trim().startsWith('/');
  // Explicit debug/sandbox item generator kept clearly separate from gameplay loot
  const sandboxMatch = hasSlash ? cmd.match(/^sandbox\s+(item|treasure|loot|curse|trinket)(?:\s+(common|uncommon|rare|very rare|legendary))?$/i) : null;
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
    return { handled: true, readOnly: false };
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
    return { handled: true, readOnly: true };
  }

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
    return { handled: true, readOnly: false };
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
    return { handled: true, readOnly: false };
  }

  if (cmdLower.startsWith('oracle ') || /^\/ask\s+/i.test(String(rawInput || '').trim())) {
    const question = cmd.replace(/^(oracle|ask)\s+/i, '');
    const lMatch = question.match(/\b(certain|very likely|likely|even|unlikely|very unlikely|impossible)\b/i);
    const likelihood = lMatch ? lMatch[1].toLowerCase() : 'even';
    const cleanQuestion = question.replace(/\b(certain|very likely|likely|even|unlikely|very unlikely|impossible)\b/i, '').trim();
    const now = Date.now();
    if (oracleRequestRef.current.question === cleanQuestion && now - oracleRequestRef.current.at < 2500) {
      return { handled: true, readOnly: true };
    }
    oracleRequestRef.current = { question: cleanQuestion, at: now };
    const oracleRand = createSeededRng((current.rngSeed || 1337) + (current.oracleHistory?.length || 0) * 37 + cleanQuestion.length);
    const res = Oracle.ask(likelihood, oracleRand);
    dispatch('ADD_ORACLE_ENTRY', { question: cleanQuestion, answer: res.answer, roll: res.roll, twist: res.twist });
    dispatch('ADD_SYSTEM', { text: `Oracle: "${cleanQuestion}" — ${res.formatted} (d20: ${res.naturalRoll}) [${likelihood}]` });
    return { handled: true, readOnly: true };
  }

  if (/^(rest|long rest|make camp|sleep|camp until morning|sleep until morning|wait until morning|camp for the night|make camp for the night|spend the night|turn in for the night)$/.test(cmdLower)) {
    const safety = checkRestSafety(current.currentLocation, current.weather, current.timeOfDay);
    if (!safety.safe) dispatch('ADD_SYSTEM', { text: 'Camping here carries risk—watch the shadows.' });
    dispatch('SET_MODAL', 'rest');
    return { handled: true, readOnly: true };
  }
  if (hasSlash && cmdLower.startsWith('duel ')) {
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
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'hint' || cmdLower === 'help me') { setShowHints(true); return { handled: true, readOnly: true }; }
  if (hasSlash && (cmdLower.startsWith('mood ') || cmdLower.startsWith('tone '))) {
    const mood = cmdLower.replace(/^(mood|tone)\s+/, '').trim();
    if (['epic', 'grim', 'lighthearted', 'tense', 'mysterious', 'heroic'].includes(mood)) {
      dispatch('SET_MOOD', mood);
      dispatch('ADD_SYSTEM', { text: `Narrative mood: ${mood}` });
    }
    return { handled: true, readOnly: false };
  }
  if (hasSlash && cmdLower.startsWith('frame ')) { dispatch('SET_SCENE_FRAME', cmd.slice(6).trim()); dispatch('ADD_SYSTEM', { text: `Scene framed: "${cmd.slice(6).trim()}"` }); return { handled: true, readOnly: false }; }
  if (hasSlash && cmdLower.startsWith('goal ')) { const g = cmd.slice(5).trim(); if (g) { dispatch('SET_GOAL', { title: g.slice(0, 80), description: g }); dispatch('ADD_SYSTEM', { text: `Goal set: "${g}"` }); } return { handled: true, readOnly: false }; }
  if (hasSlash && (cmdLower === 'vow progress' || cmdLower.startsWith('vow progress'))) {
    const openVow = (current.vows || []).find(v => !v.completed);
    if (!openVow) { setTurnNotice({ kind: 'info', text: 'No active Vow to advance. Swear one with /vow <pledge>.' }); return { handled: true, readOnly: true }; }
    dispatch('ADVANCE_VOW', { id: openVow.id, boxes: 2 });
    dispatch('ADD_SYSTEM', { text: `⚖ Vow advanced: "${openVow.title}" (${Math.min(openVow.max || 10, (openVow.progress || 0) + 2)}/${openVow.max || 10}).` });
    return { handled: true, readOnly: false };
  }
  if (hasSlash && cmdLower.startsWith('vow ')) {
    const pledge = cmd.slice(4).trim();
    if (pledge) {
      dispatch('ADD_VOW', { id: `vow_${Date.now().toString(36)}`, title: pledge.slice(0, 90), progress: 0, max: 10 });
      dispatch('ADD_SYSTEM', { text: `⚖ Sworn Vow: "${pledge.slice(0, 90)}" (0/10).` });
    }
    return { handled: true, readOnly: false };
  }
  if (hasSlash && cmdLower.startsWith('craft ')) {
    const craftable = getCraftableRecipes(current.craftingMaterials);
    const recipe = craftable.find(r => r.name.toLowerCase() === cmdLower.slice(6).trim());
    if (recipe) {
      recipe.requires.forEach(mat => { const f = current.craftingMaterials.find(m => m.name.toLowerCase().includes(mat)); if (f) dispatch('REMOVE_CRAFTING_MATERIAL', f.name); });
      dispatch('ADD_ITEM', { ...recipe.produces, id: `craft_${Date.now().toString(36)}`, identified: true });
      dispatch('ADD_SYSTEM', { text: `Crafted ${recipe.produces.name}!` });
    } else {
      dispatch('ADD_SYSTEM', { text: craftable.length ? `Craftable: ${craftable.map(r => r.name).join(', ')}` : 'No craftable materials yet.' });
    }
    return { handled: true, readOnly: false };
  }
  if (cmdLower === 'content' || cmdLower.startsWith('content ')) {
    const parts = cmd.split(/\s+/);
    const cat = (parts[1] || 'places').toLowerCase();
    const results = getContentLibrary(cat, parts.slice(2).join(' '));
    dispatch('ADD_SYSTEM', { text: `Library (${cat}): ${results.length}/${CONTENT_COUNTS[cat] || 0} entries available.` });
    return { handled: true, readOnly: true };
  }

  const featRes = tryHandleFeatureCommand({ rawInput, cmd, cmdLower, current, dispatch });
  if (featRes.handled) return featRes;

  return { handled: false, readOnly: false };
}
