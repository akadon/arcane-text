import { applyEvent } from '../turn/events.js';

export const MAX_SKILL_FOCUS = 3;
export const SKILL_COOLDOWN_TURNS = 2;

const BODY_SKILLS = new Set(['athletics', 'acrobatics', 'sleight_of_hand', 'stealth']);

export const SIGNATURE_ABILITIES = [
  {
    id: 'fireball',
    name: 'Fireball',
    icon: '🔥',
    chargeTurns: 2,
    focusCost: 2,
    cooldown: 3,
    element: 'fire',
    skill: 'arcana',
    classes: ['Mage', 'Warlock', 'Cleric', 'Ranger', 'Rogue', 'Warrior'],
    summary: '2-turn channeled blast: Turn 1 gathers a roaring sphere of fire; Turn 2 hurls it for devastating AoE damage and ignites flammable surfaces.',
    chargePrompt: 'begin channeling a roaring Fireball between my palms',
    releasePrompt: 'unleash and hurl the fully charged Fireball',
  },
  {
    id: 'chain_lightning',
    name: 'Chain Lightning',
    icon: '⚡',
    chargeTurns: 2,
    focusCost: 2,
    cooldown: 3,
    element: 'electric',
    skill: 'arcana',
    classes: ['Mage', 'Warlock'],
    summary: '2-turn channeled storm: Turn 1 builds crackling arcs across your hands; Turn 2 lashes up to three targets with lightning.',
    chargePrompt: 'begin channeling crackling Chain Lightning',
    releasePrompt: 'unleash the charged Chain Lightning',
  },
  {
    id: 'true_shot',
    name: 'True-Shot',
    icon: '🏹',
    chargeTurns: 2,
    focusCost: 1,
    cooldown: 3,
    element: 'pierce',
    skill: 'perception',
    classes: ['Ranger', 'Rogue', 'Warrior'],
    summary: '2-turn focused aim: Turn 1 locks onto a lethal weak point; Turn 2 looses an armor-piercing strike with Advantage.',
    chargePrompt: 'draw back and lock onto a weak point for a True-Shot',
    releasePrompt: 'loose the fully aimed True-Shot',
  },
  {
    id: 'whirlwind_cleave',
    name: 'Heavy Cleave',
    icon: '🗡',
    chargeTurns: 2,
    focusCost: 1,
    cooldown: 3,
    element: 'steel',
    skill: 'athletics',
    classes: ['Warrior', 'Ranger'],
    summary: '2-turn coiled strike: Turn 1 anchors your stance; Turn 2 unleashes a sweeping guard-shattering cleave.',
    chargePrompt: 'coil into a heavy stance, building momentum for a Heavy Cleave',
    releasePrompt: 'unleash the fully coiled Heavy Cleave',
  },
  {
    id: 'aegis_ward',
    name: 'Aegis Ward',
    icon: '🛡',
    chargeTurns: 2,
    focusCost: 1,
    cooldown: 3,
    element: 'ward',
    skill: 'religion',
    classes: ['Cleric', 'Mage', 'Warrior', 'Warlock'],
    summary: '2-turn protective rite: Turn 1 weaves glowing runes; Turn 2 raises a radiant barrier shielding you and nearby allies.',
    chargePrompt: 'begin weaving luminous protective runes for an Aegis Ward',
    releasePrompt: 'complete and project the shimmering Aegis Ward',
  },
  {
    id: 'shadowstep',
    name: 'Shadowstep',
    icon: '🌑',
    chargeTurns: 2,
    focusCost: 1,
    cooldown: 3,
    element: 'shadow',
    skill: 'stealth',
    classes: ['Rogue', 'Ranger', 'Warlock'],
    summary: '2-turn ambush: Turn 1 melts into the shadows; Turn 2 strikes from total concealment with Advantage.',
    chargePrompt: 'melt into the edges of shadow, preparing a Shadowstep ambush',
    releasePrompt: 'burst from concealment to execute the Shadowstep strike',
  },
];

export function getAvailableSignatureAbilities(state) {
  const cls = String(state?.character?.class || '').trim();
  const matched = SIGNATURE_ABILITIES.filter(a => !cls || a.classes.includes(cls));
  return (matched.length >= 2 ? matched : SIGNATURE_ABILITIES).slice(0, 4);
}

export function getSkillFocusState(state) {
  const flags = state?.flags || {};
  const rawFocus = flags.skill_focus;
  const focus = Number.isFinite(Number(rawFocus)) ? Math.max(0, Math.min(MAX_SKILL_FOCUS, Number(rawFocus))) : MAX_SKILL_FOCUS;
  const cooldowns = (flags.skill_cooldowns && typeof flags.skill_cooldowns === 'object') ? flags.skill_cooldowns : {};
  const activeChannel = (flags.active_channel && typeof flags.active_channel === 'object' && flags.active_channel.id)
    ? flags.active_channel
    : null;
  const regenCounter = Number(flags.skill_focus_regen || 0);
  return { focus, maxFocus: MAX_SKILL_FOCUS, cooldowns, activeChannel, regenCounter };
}

export function getSkillCostPreview(state, key, { focusCost = 1, isAbility = false } = {}) {
  const { focus, maxFocus, cooldowns, activeChannel } = getSkillFocusState(state);
  const cooldownLeft = Math.max(0, Number(cooldowns[key] || 0));
  const blockedByChannel = Boolean(activeChannel);
  const strainTrack = isAbility ? 'mind' : (BODY_SKILLS.has(key) ? 'body' : 'mind');
  const hasEnoughFocus = focus >= focusCost;
  const costType = hasEnoughFocus ? 'focus' : 'push_strain';
  const canUse = !blockedByChannel && cooldownLeft <= 0;
  const reason = blockedByChannel
    ? `Locked while channeling ${activeChannel.name}`
    : cooldownLeft > 0
      ? `On cooldown (${cooldownLeft} turn${cooldownLeft === 1 ? '' : 's'})`
      : hasEnoughFocus
        ? `Costs ${focusCost} Focus (${focus}/${maxFocus})`
        : `0 Focus — Push (+1 ${strainTrack === 'body' ? 'Body' : 'Mind'} Strain)`;
  return { focus, maxFocus, focusCost, cooldownLeft, blockedByChannel, costType, strainTrack, canUse, reason };
}

export function buildSkillSpendPreEvents(state, skillKey) {
  const preview = getSkillCostPreview(state, skillKey, { focusCost: 1 });
  const { focus, cooldowns } = getSkillFocusState(state);
  const nextCooldowns = { ...cooldowns, [skillKey]: SKILL_COOLDOWN_TURNS };
  const preEvents = [
    { type: 'SET_FLAG', payload: { key: 'skill_cooldowns', value: nextCooldowns } },
    { type: 'SET_FLAG', payload: { key: 'skill_focus_regen', value: 0 } },
    { type: 'SET_FLAG', payload: { key: 'skill_spent_turn', value: (Number(state?.turn) || 0) + 1 } },
  ];
  if (preview.costType === 'focus') {
    preEvents.push({ type: 'SET_FLAG', payload: { key: 'skill_focus', value: Math.max(0, focus - 1) } });
  } else {
    preEvents.push({ type: 'ADJUST_STRAIN', payload: { track: preview.strainTrack, delta: 1 } });
    preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `⚠ Pushed yourself on ${skillKey.replace(/_/g, ' ')} (+1 ${preview.strainTrack} strain).` } });
  }
  return preEvents;
}

export function buildStartChannelPreEvents(state, ability, targetHint = '') {
  const preview = getSkillCostPreview(state, ability.id, { focusCost: ability.focusCost || 1, isAbility: true });
  const { focus } = getSkillFocusState(state);
  const nextTurn = (Number(state?.turn) || 0) + 1;
  const channelObj = {
    id: ability.id,
    name: ability.name,
    icon: ability.icon || '✦',
    element: ability.element || 'arcane',
    skill: ability.skill || 'arcana',
    cooldown: ability.cooldown || 3,
    turnsLeft: Math.max(0, (ability.chargeTurns || 2) - 1),
    ready: (ability.chargeTurns || 2) <= 1,
    targetHint: String(targetHint || '').trim().slice(0, 120),
    startedTurn: nextTurn,
  };
  const preEvents = [
    { type: 'SET_FLAG', payload: { key: 'active_channel', value: channelObj } },
    { type: 'SET_FLAG', payload: { key: 'skill_focus_regen', value: 0 } },
    { type: 'SET_FLAG', payload: { key: 'skill_spent_turn', value: nextTurn } },
    { type: 'ADD_SYSTEM', payload: { text: `${channelObj.icon} Channeling ${channelObj.name} — ready next turn! Other skills are locked, but you can still talk, aim, reposition, or cancel.` } },
  ];
  if (preview.costType === 'focus') {
    preEvents.push({ type: 'SET_FLAG', payload: { key: 'skill_focus', value: Math.max(0, focus - (ability.focusCost || 1)) } });
  } else {
    preEvents.push({ type: 'ADJUST_STRAIN', payload: { track: 'mind', delta: 1 } });
    preEvents.push({ type: 'ADD_SYSTEM', payload: { text: `⚠ Pushed to channel ${ability.name} (+1 mind strain).` } });
  }
  return preEvents;
}

export function buildReleaseChannelPreEvents(state, channel) {
  const { cooldowns } = getSkillFocusState(state);
  const nextCooldowns = { ...cooldowns, [channel.id]: channel.cooldown || 3 };
  const preEvents = [
    { type: 'SET_FLAG', payload: { key: 'active_channel', value: null } },
    { type: 'SET_FLAG', payload: { key: 'skill_cooldowns', value: nextCooldowns } },
    { type: 'ADD_SYSTEM', payload: { text: `${channel.icon || '✦'} Unleashed ${channel.name}!` } },
  ];
  return preEvents;
}

export function tickSkillCooldownsAndChannel(ctx) {
  if (!ctx?.nextState || ctx.options?.isOpening) return;
  const events = ctx.events;
  const currentTurn = Number(ctx.nextState.turn) || 0;
  const { focus, cooldowns, activeChannel, regenCounter } = getSkillFocusState(ctx.nextState);
  const spentThisTurn = Number(ctx.nextState.flags?.skill_spent_turn || -1) === currentTurn;

  // Tick down per-skill cooldowns
  const nextCooldowns = {};
  let cdChanged = false;
  for (const [k, v] of Object.entries(cooldowns)) {
    const num = Number(v) || 0;
    if (num > 1) { nextCooldowns[k] = num - 1; cdChanged = true; }
    else if (num > 0) { cdChanged = true; }
  }
  if (cdChanged) {
    ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FLAG', { key: 'skill_cooldowns', value: nextCooldowns });
  }

  // Natural Focus recovery: +1 Focus every 3 turns without spending Focus
  if (!spentThisTurn && focus < MAX_SKILL_FOCUS) {
    const nextRegen = regenCounter + 1;
    if (nextRegen >= 3) {
      ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FLAG', { key: 'skill_focus', value: Math.min(MAX_SKILL_FOCUS, focus + 1) });
      ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FLAG', { key: 'skill_focus_regen', value: 0 });
    } else {
      ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FLAG', { key: 'skill_focus_regen', value: nextRegen });
    }
  }

  // Advance multi-turn channel if it wasn't just started on this exact turn
  if (activeChannel && !activeChannel.ready && Number(activeChannel.startedTurn || 0) < currentTurn) {
    const nextLeft = Math.max(0, (Number(activeChannel.turnsLeft) || 1) - 1);
    const nowReady = nextLeft <= 0;
    ctx.nextState = applyEvent(ctx.nextState, events, 'SET_FLAG', {
      key: 'active_channel',
      value: { ...activeChannel, turnsLeft: nextLeft, ready: nowReady },
    });
    if (nowReady) {
      ctx.nextState = applyEvent(ctx.nextState, events, 'ADD_SYSTEM', {
        text: `${activeChannel.icon || '✦'} ${activeChannel.name} is READY! Choose a target to unleash it, hold it, or cancel.`,
      });
    }
  }
}
