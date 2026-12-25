import { Dice } from '../../../ai/narrator/ai-dice';

// --- legacy [TAG] line parser ---
function parseLegacyBlock(block) {
  const updates = [];
  const lines = block.split('\n').map(l => l.trim()).filter(Boolean);

  for (const line of lines) {
    const inner = (prefix) => line.slice(prefix.length).trim();

    if (line.startsWith('[QUEST_UPDATE]')) {
      const parts = inner('[QUEST_UPDATE]').split(':').map(s => s.trim());
      updates.push({ type: 'QUEST_UPDATE', title: parts[0], status: parts[1], detail: parts.slice(2).join(':') });
    } else if (line.startsWith('[FLAG]')) {
      const rest = inner('[FLAG]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'FLAG', key: rest.slice(0, colon).trim(), value: rest.slice(colon + 1).trim() });
    } else if (line.startsWith('[SCENE_TYPE]')) {
      updates.push({ type: 'SCENE_TYPE', value: inner('[SCENE_TYPE]') });
    } else if (line.startsWith('[LOCATION]')) {
      updates.push({ type: 'LOCATION', value: inner('[LOCATION]') });
    } else if (line.startsWith('[NPC]')) {
      const rest = inner('[NPC]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'NPC', name: rest.slice(0, colon).trim(), description: rest.slice(colon + 1).trim() });
    } else if (line.startsWith('[ITEM]')) {
      updates.push({ type: 'ITEM', description: inner('[ITEM]') });
    } else if (line.startsWith('[XP]')) {
      const amt = parseInt(inner('[XP]'), 10);
      if (amt > 0) updates.push({ type: 'XP', amount: amt });
    } else if (line.startsWith('[PUZZLE]')) {
      updates.push({ type: 'PUZZLE', value: inner('[PUZZLE]') });
    } else if (line.startsWith('[END_GAME]')) {
      updates.push({ type: 'END_GAME' });
    } else if (line.startsWith('[BEAT]')) {
      updates.push({ type: 'BEAT', value: inner('[BEAT]') });
    } else if (line.startsWith('[REPUTATION]')) {
      const rest = inner('[REPUTATION]');
      const colon = rest.indexOf(':');
      if (colon > 0) updates.push({ type: 'REPUTATION', faction: rest.slice(0, colon).trim(), delta: parseInt(rest.slice(colon + 1).trim(), 10) || 0 });
    } else if (line.startsWith('[COMPANION]')) {
      const rest = inner('[COMPANION]');
      const colon = rest.indexOf(':');
      if (colon > 0) {
        const name = rest.slice(0, colon).trim();
        const bondPart = rest.slice(colon + 1).trim();
        const bondMatch = bondPart.match(/bond:\s*(-?\d+)/i);
        updates.push({ type: 'COMPANION', name, bond: bondMatch ? parseInt(bondMatch[1], 10) : 0 });
      } else {
        updates.push({ type: 'COMPANION', name: rest });
      }
    } else if (line.startsWith('[WILD_MAGIC]')) {
      updates.push({ type: 'WILD_MAGIC' });
    } else if (line.startsWith('[FUMBLE]')) {
      const rest = inner('[FUMBLE]');
      const d20Match = rest.match(/d20:\s*(\d+)/i);
      updates.push({ type: 'FUMBLE', roll: d20Match ? parseInt(d20Match[1], 10) : Dice.d20().result });
    } else if (line.startsWith('[NEAR_DEATH]')) {
      updates.push({ type: 'NEAR_DEATH', consequence: inner('[NEAR_DEATH]') });
    } else if (line.startsWith('[DAY_BREAK]')) {
      updates.push({ type: 'DAY_BREAK' });
    } else if (line.startsWith('[CRAFT]')) {
      updates.push({ type: 'CRAFT', component: inner('[CRAFT]') });
    } else if (line.startsWith('[TIME]')) {
      updates.push({ type: 'TIME', value: inner('[TIME]') });
    } else if (line.startsWith('[WEATHER]')) {
      updates.push({ type: 'WEATHER', value: inner('[WEATHER]') });
    } else if (line.startsWith('[DEATH_SAVES_START]')) {
      updates.push({ type: 'DEATH_SAVES_START' });
    } else if (line.startsWith('[DEATH_SAVES_RESULT]')) {
      const rest = inner('[DEATH_SAVES_RESULT]');
      const succMatch = rest.match(/success:\s*(\d+)/i);
      const failMatch = rest.match(/fail:\s*(\d+)/i);
      updates.push({ type: 'DEATH_SAVES_RESULT', success: succMatch ? parseInt(succMatch[1], 10) : 0, failure: failMatch ? parseInt(failMatch[1], 10) : 0 });
    } else if (line.startsWith('[STABLE]')) {
      updates.push({ type: 'STABLE' });
    } else if (line.startsWith('[CONDITION]')) {
      const rest = inner('[CONDITION]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const addMatch = rest.match(/add:/i);
      const removeMatch = rest.match(/remove:/i);
      const durMatch = rest.match(/duration:\s*(\d+)/i);
      updates.push({ type: 'CONDITION', name: nameMatch?.[1] || rest, add: !!addMatch || (!addMatch && !removeMatch), remove: !!removeMatch, duration: durMatch ? parseInt(durMatch[1], 10) : 1 });
    } else if (line.startsWith('[RESOURCE]')) {
      const rest = inner('[RESOURCE]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const deltaMatch = rest.match(/delta:\s*([-\d]+)/i);
      updates.push({ type: 'RESOURCE', name: nameMatch?.[1] || 'rations', delta: deltaMatch ? parseInt(deltaMatch[1], 10) : 0 });
    } else if (line.startsWith('[LOOT]')) {
      const rest = inner('[LOOT]');
      const rarMatch = rest.match(/rarity:\s*(\S+)/i);
      const itemMatch = rest.match(/item:\s*"([^"]+)"/i);
      const goldMatch = rest.match(/gold:\s*(\d+)/i);
      updates.push({ type: 'LOOT', rarity: rarMatch?.[1] || 'common', item: itemMatch?.[1] || '', gold: goldMatch ? parseInt(goldMatch[1], 10) : 0 });
    } else if (line.startsWith('[ROLL]')) {
      const rest = inner('[ROLL]');
      const checkMatch = rest.match(/check:\s*(\S+)/i);
      const dcMatch = rest.match(/dc:\s*(\d+)/i);
      const rollMatch = rest.match(/roll:\s*(\d+)/i);
      const modMatch = rest.match(/modifier:\s*([-\d]+)/i);
      const resultMatch = rest.match(/result:\s*(\S+)/i);
      updates.push({ type: 'ROLL', check: checkMatch?.[1] || '', dc: dcMatch ? parseInt(dcMatch[1], 10) : 10, roll: rollMatch ? parseInt(rollMatch[1], 10) : 0, modifier: modMatch ? parseInt(modMatch[1], 10) : 0, result: resultMatch?.[1] || 'unknown' });
    } else if (line.startsWith('[TWIST]')) {
      updates.push({ type: 'TWIST', description: inner('[TWIST]') });
    } else if (line.startsWith('[REST]')) {
      const rest = inner('[REST]');
      const typeMatch = rest.match(/type:\s*(\S+)/i);
      const intMatch = rest.match(/interrupted:\s*(true|false)/i);
      updates.push({ type: 'REST', restType: typeMatch?.[1] || 'short', interrupted: intMatch?.[1] === 'true' });
    } else if (line.startsWith('[PROGRESS]')) {
      const rest = inner('[PROGRESS]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const progMatch = rest.match(/progress:\s*(\d+)/i);
      const maxMatch = rest.match(/max:\s*(\d+)/i);
      updates.push({ type: 'PROGRESS', id: idMatch?.[1] || '', progress: progMatch ? parseInt(progMatch[1], 10) : 0, max: maxMatch ? parseInt(maxMatch[1], 10) : 10 });
    } else if (line.startsWith('[ACHIEVEMENT]')) {
      const rest = inner('[ACHIEVEMENT]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const nameMatch = rest.match(/name:\s*"([^"]+)"/i);
      updates.push({ type: 'ACHIEVEMENT', id: idMatch?.[1] || '', name: nameMatch?.[1] || '' });
    } else if (line.startsWith('[FACTION]')) {
      const rest = inner('[FACTION]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const deltaMatch = rest.match(/delta:\s*([-\d]+)/i);
      updates.push({ type: 'FACTION', name: nameMatch?.[1] || '', delta: deltaMatch ? parseInt(deltaMatch[1], 10) : 0 });
    } else if (line.startsWith('[NPC_MEMORY]')) {
      const rest = inner('[NPC_MEMORY]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const relMatch = rest.match(/relationship:\s*([-\d]+)/i);
      const knowMatch = rest.match(/knowledge:\s*"([^"]+)"/i);
      updates.push({ type: 'NPC_MEMORY', name: nameMatch?.[1] || '', relationship: relMatch ? parseInt(relMatch[1], 10) : 0, knowledge: knowMatch?.[1] || '' });
    } else if (line.startsWith('[NPC_VOICE]')) {
      const rest = inner('[NPC_VOICE]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const toneMatch = rest.match(/tone:\s*(\S+)/i);
      const vocabMatch = rest.match(/vocabulary:\s*"([^"]+)"/i);
      const mannMatch = rest.match(/mannerisms:\s*"([^"]+)"/i);
      updates.push({ type: 'NPC_VOICE', name: nameMatch?.[1] || '', tone: toneMatch?.[1] || 'neutral', vocabulary: vocabMatch?.[1] || '', mannerisms: mannMatch?.[1] || '' });
    } else if (line.startsWith('[SPELL_SLOT]')) {
      const rest = inner('[SPELL_SLOT]');
      const lvlMatch = rest.match(/level:\s*(\d+)/i);
      const usedMatch = rest.match(/used:\s*(true|false)/i);
      updates.push({ type: 'SPELL_SLOT', level: lvlMatch ? parseInt(lvlMatch[1], 10) : 1, used: usedMatch?.[1] === 'true' });
    } else if (line.startsWith('[SPELL_PREPARE]')) {
      const rest = inner('[SPELL_PREPARE]');
      const spellsMatch = rest.match(/spells:\s*\[(.+)\]/i);
      updates.push({ type: 'SPELL_PREPARE', spells: spellsMatch ? spellsMatch[1].split(',').map(s => s.trim().replace(/"/g, '')) : [] });
    } else if (line.startsWith('[READY_ACTION]')) {
      const rest = inner('[READY_ACTION]');
      const actMatch = rest.match(/action:\s*"([^"]+)"/i);
      const trigMatch = rest.match(/trigger:\s*"([^"]+)"/i);
      updates.push({ type: 'READY_ACTION', action: actMatch?.[1] || '', trigger: trigMatch?.[1] || '' });
    } else if (line.startsWith('[DOWNTIME]')) {
      const rest = inner('[DOWNTIME]');
      const actMatch = rest.match(/activity:\s*(\S+)/i);
      const progMatch = rest.match(/progress:\s*(\d+)/i);
      const tgtMatch = rest.match(/target:\s*(\d+)/i);
      updates.push({ type: 'DOWNTIME', activity: actMatch?.[1] || '', progress: progMatch ? parseInt(progMatch[1], 10) : 0, target: tgtMatch ? parseInt(tgtMatch[1], 10) : 5 });
    } else if (line.startsWith('[DOWNTIME_COMPLETE]')) {
      const rest = inner('[DOWNTIME_COMPLETE]');
      const actMatch = rest.match(/activity:\s*(\S+)/i);
      const rewMatch = rest.match(/reward:\s*"([^"]+)"/i);
      updates.push({ type: 'DOWNTIME_COMPLETE', activity: actMatch?.[1] || '', reward: rewMatch?.[1] || '' });
    } else if (line.startsWith('[MORALE]')) {
      const rest = inner('[MORALE]');
      const nameMatch = rest.match(/name:\s*"([^"]+)"/i);
      const morMatch = rest.match(/morale:\s*(\d+)/i);
      const dispMatch = rest.match(/disposition:\s*(\S+)/i);
      updates.push({ type: 'MORALE', name: nameMatch?.[1] || '', morale: morMatch ? parseInt(morMatch[1], 10) : 10, disposition: dispMatch?.[1] || 'steady' });
    } else if (line.startsWith('[SOCIAL_COMBAT_START]')) {
      const rest = inner('[SOCIAL_COMBAT_START]');
      const oppMatch = rest.match(/opponent:\s*"([^"]+)"/i);
      const stakeMatch = rest.match(/stakes:\s*"([^"]+)"/i);
      updates.push({ type: 'SOCIAL_COMBAT_START', opponent: oppMatch?.[1] || '', stakes: stakeMatch?.[1] || '' });
    } else if (line.startsWith('[SOCIAL_COMBAT]')) {
      const rest = inner('[SOCIAL_COMBAT]');
      const deltaMatch = rest.match(/delta:\s*([-\d]+)/i);
      updates.push({ type: 'SOCIAL_COMBAT', delta: deltaMatch ? parseInt(deltaMatch[1], 10) : 0 });
    } else if (line.startsWith('[SOCIAL_COMBAT_END]')) {
      const rest = inner('[SOCIAL_COMBAT_END]');
      const resMatch = rest.match(/result:\s*(\S+)/i);
      updates.push({ type: 'SOCIAL_COMBAT_END', result: resMatch?.[1] || 'draw' });
    } else if (line.startsWith('[LORE_FRAGMENT]')) {
      const rest = inner('[LORE_FRAGMENT]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const themeMatch = rest.match(/theme:\s*"([^"]+)"/i);
      const piecesMatch = rest.match(/pieces:\s*(\d+)/i);
      updates.push({ type: 'LORE_FRAGMENT', id: idMatch?.[1] || '', theme: themeMatch?.[1] || '', pieces: piecesMatch ? parseInt(piecesMatch[1], 10) : 3 });
    } else if (line.startsWith('[LORE_PIECE]')) {
      const rest = inner('[LORE_PIECE]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const textMatch = rest.match(/text:\s*"([^"]+)"/i);
      updates.push({ type: 'LORE_PIECE', id: idMatch?.[1] || '', text: textMatch?.[1] || '' });
    } else if (line.startsWith('[LORE_COMPLETE]')) {
      updates.push({ type: 'LORE_COMPLETE', id: inner('[LORE_COMPLETE]').replace(/id:\s*/, '') });
    } else if (line.startsWith('[TRAP]')) {
      const rest = inner('[TRAP]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const nameMatch = rest.match(/name:\s*"([^"]+)"/i);
      const typeMatch = rest.match(/type:\s*(\S+)/i);
      const dcMatch = rest.match(/dc:\s*(\d+)/i);
      updates.push({ type: 'TRAP', id: idMatch?.[1] || '', name: nameMatch?.[1] || '', trapType: typeMatch?.[1] || 'mechanical', dc: dcMatch ? parseInt(dcMatch[1], 10) : 12 });
    } else if (line.startsWith('[TRAP_DETECT]')) {
      const rest = inner('[TRAP_DETECT]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      updates.push({ type: 'TRAP_DETECT', id: idMatch?.[1] || '' });
    } else if (line.startsWith('[TRAP_DISARM]')) {
      const rest = inner('[TRAP_DISARM]');
      const idMatch = rest.match(/id:\s*(\S+)/i);
      const succMatch = rest.match(/success:\s*(true|false)/i);
      updates.push({ type: 'TRAP_DISARM', id: idMatch?.[1] || '', success: succMatch?.[1] === 'true' });
    } else if (line.startsWith('[ARC_TENSION]')) {
      const rest = inner('[ARC_TENSION]');
      const tensMatch = rest.match(/tension:\s*(\d+)/i);
      const reasonMatch = rest.match(/reason:\s*"([^"]+)"/i);
      updates.push({ type: 'ARC_TENSION', tension: tensMatch ? parseInt(tensMatch[1], 10) : 0, reason: reasonMatch?.[1] || '' });
    } else if (line.startsWith('[ARC_MILESTONE]')) {
      const rest = inner('[ARC_MILESTONE]');
      const descMatch = rest.match(/description:\s*"([^"]+)"/i);
      updates.push({ type: 'ARC_MILESTONE', description: descMatch?.[1] || rest });
    } else if (line.startsWith('[CHARACTER_FORM]')) {
      const rest = inner('[CHARACTER_FORM]');
      const formMatch = rest.match(/form:\s*(?:"([^"]+)"|([a-z' -]+?)(?:\s+appearance:|$))/i);
      const appearanceMatch = rest.match(/appearance:\s*"([^"]+)"/i);
      updates.push({
        type: 'CHARACTER_FORM',
        form: formMatch?.[1] || formMatch?.[2]?.trim() || '',
        description: appearanceMatch?.[1] || '',
      });
    } else if (line.startsWith('[CHOICES]')) {
      const rest = inner('[CHOICES]');
      try {
        const parsed = JSON.parse(rest);
        if (Array.isArray(parsed)) updates.push({ type: 'CHOICES', choices: parsed });
      } catch {
        const parts = rest.split(/\s*\|\s*/).map(label => label.trim()).filter(Boolean);
        if (parts.length) updates.push({ type: 'CHOICES', choices: parts.map(label => ({ label, command: label })) });
      }
    } else if (line.startsWith('[PLAYER_CHOICE]')) {
      const rest = inner('[PLAYER_CHOICE]');
      const choiceMatch = rest.match(/choice:\s*"([^"]+)"/i);
      const consMatch = rest.match(/consequence:\s*"([^"]+)"/i);
      updates.push({ type: 'PLAYER_CHOICE', choice: choiceMatch?.[1] || '', consequence: consMatch?.[1] || '' });
    } else if (line.startsWith('[CHOICE_CONSEQUENCE]')) {
      const rest = inner('[CHOICE_CONSEQUENCE]');
      const turnMatch = rest.match(/turn:\s*(\d+)/i);
      const descMatch = rest.match(/description:\s*"([^"]+)"/i);
      updates.push({ type: 'CHOICE_CONSEQUENCE', turn: turnMatch ? parseInt(turnMatch[1], 10) : 0, description: descMatch?.[1] || '' });
    } else if (line.startsWith('[RULE]')) {
      const rest = inner('[RULE]');
      const keyMatch = rest.match(/key:\s*(\S+)/i);
      const ruleMatch = rest.match(/rule:\s*"([^"]+)"/i);
      updates.push({ type: 'RULE', key: keyMatch?.[1] || '', rule: ruleMatch?.[1] || '' });
    } else if (line.startsWith('[COMPANION_REACT]')) {
      const rest = inner('[COMPANION_REACT]');
      const nameMatch = rest.match(/name:\s*(\S+)/i);
      const reactMatch = rest.match(/reaction:\s*"([^"]+)"/i);
      updates.push({ type: 'COMPANION_REACT', name: nameMatch?.[1] || '', reaction: reactMatch?.[1] || '' });
    } else if (line.startsWith('[LEGACY]')) {
      const rest = inner('[LEGACY]');
      const keyMatch = rest.match(/key:\s*(\S+)/i);
      const valMatch = rest.match(/value:\s*"([^"]+)"/i);
      updates.push({ type: 'LEGACY', key: keyMatch?.[1] || '', value: valMatch?.[1] || '' });
    }
  }

  return updates;
}

export { parseLegacyBlock };
