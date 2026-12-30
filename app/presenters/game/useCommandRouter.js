import { useCallback } from 'react';
import { prepareTurnDraft } from '../../../engine/core/turn-engine';
import { createSeededRng } from '../../../engine/rules/prng';
import { activeCurses } from '../../../engine/rules/curses';
import { canCastSpell, getSpell } from '../../../engine/rules/spellbook';
import { generateShop, getBuyPrice, canAfford, buildPurchasedItem, getSellPrice } from '../../../engine/world/economy';
import { getZoneMarketMultiplier, getSpeciesAttitudeMarketMultiplier } from '../../../engine/world/salvage-forge';
import { getRandomPlace } from '../../../engine/catalog/content/index';
import { classifyThreeLaneIntent } from '../../../engine/turn/intent-router.js';
import { stepDialogueSubloop } from '../../../engine/turn/dialogue-subloop.js';
import { tryHandleLocalCommand } from './localCommands.js';

function useCommandRouter({
  dispatch, setSubject, setLastActionText, setShowHints, bargainArmedRef,
  shopPanel, setShopPanel, setTurnNotice, oracleRequestRef, stateRef,
  openPanel, pushRoll, runDraftTurn, handleSpellCast,
}) {
  const handleCommand = useCallback(async (rawInput, cmdOptions = {}) => {
    const cmd = String(rawInput || '').replace(/^\//, '').trim();
    if (!cmd) return;
    const current = stateRef.current;
    const cmdLower = cmd.toLowerCase();
    const isChoicePick = Boolean(cmdOptions?.fromChoice || cmdOptions?.actionId || cmdOptions?.actionSpec);

    if (!isChoicePick) {
      const local = tryHandleLocalCommand({
        rawInput, cmd, cmdLower, current, dispatch, setSubject, setShowHints,
        setTurnNotice, oracleRequestRef, openPanel, pushRoll,
      });
      if (local.handled) {
        if (!local.readOnly && !/^\/name(?:\s|$)/i.test(String(rawInput).trim())) setLastActionText(cmd);
        return;
      }
    }

    setTurnNotice(null);
    setLastActionText(cmd);

    if (!isChoicePick && cmdLower === 'remove curse') {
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

    const hasSlash = String(rawInput || '').trim().startsWith('/');
    const shopAliases = { weapons: 'blacksmith', smith: 'blacksmith', blacksmith: 'blacksmith', armor: 'armorer', armorer: 'armorer', potions: 'apothecary', apothecary: 'apothecary', temple: 'temple', magic: 'magic_shop', tavern: 'tavern', general: 'general_store', tech: 'cyber_clinic', cyber: 'cyber_clinic', clinic: 'cyber_clinic' };
    const shopArg = cmdLower.startsWith('shop ') ? cmdLower.slice(5).trim() : '';
    const isShopCmd = cmdLower === 'shop'
      || (hasSlash && cmdLower.startsWith('shop '))
      || (shopArg && Boolean(shopAliases[shopArg]))
      || /^(visit|browse)\s+shop(?:\s|$)/i.test(cmdLower);
    if (!isChoicePick && isShopCmd) {
      const req = cmdLower.replace(/^(visit|browse)\s+/, '').replace(/^shop\s*/, '').trim();
      const shopType = req ? (shopAliases[req] || 'general_store') : (current.locationEnvironment === 'scifi' ? 'cyber_clinic' : current.locationEnvironment === 'town' ? 'general_store' : 'tavern');
      const shopRand = createSeededRng((current.rngSeed || 1337) + (current.turn || 0) * 43 + String(shopType || '').length);
      const shop = generateShop(current.currentLocation, shopType || 'general_store', shopRand);
      const zoneMult = getZoneMarketMultiplier(current.zoneStates?.[current.currentLocation]);
      const nodeAttitude = current.worldGraph?.nodes?.[current.currentLocation]?.speciesAttitude || '';
      const speciesMult = getSpeciesAttitudeMarketMultiplier(nodeAttitude, current.character);
      const totalMarketMult = zoneMult * speciesMult;
      if (totalMarketMult !== 1.0) shop.regionalMultiplier = Math.round((shop.regionalMultiplier * totalMarketMult) * 100) / 100;
      const chaMod = Math.floor(((current.character.stats?.cha || 10) - 10) / 2);
      setShopPanel({ shop, chaMod });
      dispatch('ADD_SYSTEM', { text: `Browsing ${shop.shopkeeper.name}'s ${shop.typeName}…` });
      return;
    }
    if (!isChoicePick && cmdLower.startsWith('buy ') && shopPanel) {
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
    if (!isChoicePick && cmdLower.startsWith('sell ') && shopPanel) {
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

    if (!isChoicePick && (cmdLower === 'place' || (hasSlash && cmdLower.startsWith('place ')))) {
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

    const castMatch = !isChoicePick ? cmdLower.match(/^cast\s+(.+?)(?:\s+at\s+level\s+(\d))?$/i) : null;
    if (castMatch && (hasSlash || Boolean(getSpell(castMatch[1].trim())))) {
      await handleSpellCast(castMatch[1].trim(), cmd, castMatch[2] ? parseInt(castMatch[2], 10) : null);
      return;
    }

    const bargainNow = Boolean(cmdOptions?.bargain ?? bargainArmedRef.current);
    let dialogueSubloop = null;
    if (!isChoicePick) {
      const route = classifyThreeLaneIntent(rawInput, current);
      if (route.lane === 'OOC') {
        setSubject({ question: cmd });
        return;
      }
      if (!current.guidedMode && route.lane === 'IC_DIALOGUE' && route.targetNpc) {
        const sub = stepDialogueSubloop(current, cmd, { npcName: route.targetNpc });
        if (!sub.promoted) dialogueSubloop = sub;
      }
    }
    const prepared = prepareTurnDraft({
      committedState: current,
      command: cmd,
      options: {
        fromChoice: isChoicePick,
        actionId: cmdOptions?.actionId,
        actionSpec: cmdOptions?.actionSpec,
        preEvents: cmdOptions?.preEvents || [],
        bargain: bargainNow,
        retryWhiteCheck: cmdOptions?.retryWhiteCheck,
        restoreCommand: cmd,
        ...(dialogueSubloop ? { skipDirector: true, dialogueBrief: dialogueSubloop.groundingBrief } : {}),
      },
    });
    if (!prepared.ok) {
      setTurnNotice({ kind: 'info', text: prepared.reason || 'That suggestion no longer matches the current scene.' });
      return;
    }
    await runDraftTurn(prepared.draft);
  }, [bargainArmedRef, dispatch, handleSpellCast, openPanel, oracleRequestRef, pushRoll, runDraftTurn, setLastActionText, setShopPanel, setShowHints, setSubject, setTurnNotice, shopPanel, stateRef]);

  return { handleCommand };
}

export { useCommandRouter };
