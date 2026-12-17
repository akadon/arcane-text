// Faction strategy AI — GOAP-based (Goal-Oriented Action Planning)
// Factions have goals, resources, and take actions to achieve objectives

export const FACTION_ARCHETYPES = {
  kingdom: {
    goals: ['expand_territory', 'maintain_order', 'collect_taxes', 'defend_borders'],
    actions: ['build_outpost', 'send_patrol', 'raise_taxes', 'declare_war', 'form_alliance', 'hire_mercenaries'],
    resources: { gold: 500, soldiers: 100, influence: 70 },
    modifiers: { diplomacy: 2, military: 2, economy: 3 },
  },
  cult: {
    goals: ['spread_influence', 'recruit_members', 'summon_entity', 'undermine_authority'],
    actions: ['infiltrate_town', 'kidnap_sacrifice', 'perform_ritual', 'spread_propaganda', 'corrupt_official', 'build_shrine'],
    resources: { gold: 200, soldiers: 30, influence: 40 },
    modifiers: { diplomacy: -1, military: 0, economy: -1 },
  },
  thieves_guild: {
    goals: ['control_underworld', 'accumulate_wealth', 'expand_network'],
    actions: ['rob_caravan', 'bribe_guard', 'establish_safehouse', 'smuggle_goods', 'extort_business', 'assassinate_rival'],
    resources: { gold: 300, soldiers: 50, influence: 60 },
    modifiers: { diplomacy: 0, military: -1, economy: 2 },
  },
  mercenary_company: {
    goals: ['find_contracts', 'build_reputation', 'acquire_equipment'],
    actions: ['take_contract', 'train_recruits', 'buy_weapons', 'defend_location', 'march_to_war', 'recruit_specialist'],
    resources: { gold: 150, soldiers: 80, influence: 30 },
    modifiers: { diplomacy: -1, military: 3, economy: 0 },
  },
  academic_order: {
    goals: ['discover_knowledge', 'preserve_artifacts', 'educate_people', 'uncover_secrets'],
    actions: ['send_expedition', 'research_artifact', 'publish_findings', 'teach_students', 'excavate_ruins', 'copy_manuscripts'],
    resources: { gold: 400, soldiers: 15, influence: 80 },
    modifiers: { diplomacy: 3, military: -2, economy: 1 },
  },
  druidic_circle: {
    goals: ['protect_nature', 'cleanse_corruption', 'maintain_balance'],
    actions: ['bless_forest', 'curse_poachers', 'awaken_treants', 'heal_land', 'summon_elemental', 'block_road'],
    resources: { gold: 50, soldiers: 20, influence: 50 },
    modifiers: { diplomacy: 0, military: 1, economy: -2 },
  },
  noble_house: {
    goals: ['increase_prestige', 'arrange_marriages', 'gain_political_power'],
    actions: ['host_ball', 'broker_alliance', 'spread_rumors', 'fund_campaign', 'blackmail_rival', 'endow_temple'],
    resources: { gold: 600, soldiers: 40, influence: 90 },
    modifiers: { diplomacy: 3, military: 0, economy: 2 },
  },
};

const FACTION_ACTIONS_DETAIL = {
  build_outpost: { cost: { gold: 80, soldiers: 10 }, effect: { influence: 5, soldiers: -10 }, turns: 3 },
  send_patrol: { cost: { soldiers: 5 }, effect: { influence: 2 }, turns: 1 },
  raise_taxes: { cost: {}, effect: { gold: 50, influence: -5 }, turns: 1 },
  declare_war: { cost: { soldiers: 20 }, effect: { influence: -10 }, turns: 1 },
  form_alliance: { cost: { gold: 40 }, effect: { influence: 15 }, turns: 2 },
  infiltrate_town: { cost: { gold: 30 }, effect: { influence: 8 }, turns: 2 },
  kidnap_sacrifice: { cost: { soldiers: 3 }, effect: { influence: -5 }, turns: 1 },
  perform_ritual: { cost: { gold: 100 }, effect: { influence: 10 }, turns: 3 },
  spread_propaganda: { cost: { gold: 20 }, effect: { influence: 5 }, turns: 1 },
  rob_caravan: { cost: { soldiers: 5 }, effect: { gold: 80, influence: -3 }, turns: 1 },
  bribe_guard: { cost: { gold: 25 }, effect: { influence: 3 }, turns: 1 },
  establish_safehouse: { cost: { gold: 60 }, effect: { influence: 5 }, turns: 2 },
  take_contract: { cost: { soldiers: 10 }, effect: { gold: 100, influence: 5 }, turns: 2 },
  train_recruits: { cost: { gold: 50 }, effect: { soldiers: 15 }, turns: 3 },
  buy_weapons: { cost: { gold: 40 }, effect: { soldiers: 0 }, turns: 1 },
  send_expedition: { cost: { gold: 60, soldiers: 5 }, effect: { influence: 8 }, turns: 3 },
  research_artifact: { cost: { gold: 30 }, effect: { influence: 5 }, turns: 2 },
};

const FACTION_NAMES = {
  kingdom: ['Iron Throne', 'Silver Crown', 'Kingdom of Dawn', 'Empire of the Sun', 'High Kingdom'],
  cult: ['Children of the Void', 'Crimson Circle', 'Whispering Hand', 'Serpent\'s Eye', 'Order of the Flame'],
  thieves_guild: ['Shadow Syndicate', 'Black Dagger', 'Night Hand', 'Crimson Network', 'Grey Rats'],
  mercenary_company: ['Iron Wolves', 'Storm Crows', 'Blood Hawks', 'Golden Shields', 'Free Blades'],
  academic_order: ['Arcane Collegium', 'Order of the Scroll', 'Scholar\'s Circle', 'Lorekeepers', 'Tower of Wisdom'],
  druidic_circle: ['Green Council', 'Circle of the Oak', 'Guardians of the Wild', 'Moon Circle', 'Stone Watchers'],
  noble_house: ['House Ashford', 'House Blackwood', 'House Thornwall', 'House Silvermere', 'House Ravenshade'],
};

export function generateFaction(archetype, name, random = Math.random, fixedId = null) {
  const arch = FACTION_ARCHETYPES[archetype] || FACTION_ARCHETYPES.kingdom;
  const names = FACTION_NAMES[archetype] || FACTION_NAMES.kingdom;
  return {
    id: fixedId || `faction_${Math.floor(random() * 1e9).toString(36)}`,
    name: name || names[Math.floor(random() * names.length)],
    archetype,
    goals: [...arch.goals],
    actions: [...arch.actions],
    resources: { ...arch.resources },
    modifiers: { ...arch.modifiers },
    standing: 0,
    currentGoal: null,
    currentAction: null,
    actionProgress: 0,
    active: true,
    territory: [],
    allies: [],
    enemies: [],
  };
}

export function selectGoal(faction, random = Math.random) {
  const available = faction.goals.filter(g => {
    if (g === 'expand_territory') return faction.resources.soldiers >= 20;
    if (g === 'spread_influence') return faction.resources.influence < 80;
    if (g === 'accumulate_wealth') return faction.resources.gold < 400;
    return true;
  });
  return available[Math.floor(random() * available.length)] || faction.goals[0];
}

export function selectAction(faction, random = Math.random) {
  const validActions = faction.actions.filter(a => {
    const detail = FACTION_ACTIONS_DETAIL[a];
    if (!detail) return true;
    return (detail.cost.gold || 0) <= faction.resources.gold
      && (detail.cost.soldiers || 0) <= faction.resources.soldiers;
  });
  return validActions[Math.floor(random() * validActions.length)] || faction.actions[0];
}

export function executeFactionAction(faction, action) {
  const detail = FACTION_ACTIONS_DETAIL[action];
  if (!detail) return faction;

  const updated = { ...faction, resources: { ...faction.resources } };
  for (const [key, cost] of Object.entries(detail.cost)) {
    updated.resources[key] = Math.max(0, (updated.resources[key] || 0) - cost);
  }
  for (const [key, gain] of Object.entries(detail.effect)) {
    updated.resources[key] = (updated.resources[key] || 0) + gain;
  }
  updated.actionProgress = (updated.actionProgress || 0) + 1;

  if (updated.actionProgress >= detail.turns) {
    updated.actionProgress = 0;
    updated.currentAction = null;
  }

  return updated;
}

export function advanceFactionTurn(faction, random = Math.random) {
  let f = { ...faction };
  const clock = f.clock || { progress: 0, max: 6 };

  if (!f.currentGoal || random() < 0.2) {
    f.currentGoal = selectGoal(f, random);
  }
  if (!f.currentAction) {
    f.currentAction = selectAction(f, random);
  }
  f = executeFactionAction(f, f.currentAction);

  // Mausritter / Cairn 2e 4-in-6 Agenda Clock progression
  const d6 = Math.floor(random() * 6) + 1;
  let tick = 0;
  let sabotageWindow = false;
  if (d6 >= 6) tick = 2;
  else if (d6 >= 3) tick = 1;
  else sabotageWindow = true;

  const nextProg = clock.progress + tick;
  const completedClock = nextProg >= (clock.max || 6);
  f.clock = {
    progress: completedClock ? 0 : nextProg,
    max: clock.max || 6,
    lastRoll: d6,
    sabotageWindow,
    completedCount: (clock.completedCount || 0) + (completedClock ? 1 : 0),
  };

  // Passive resource changes
  f.resources.gold = (f.resources.gold || 0) + Math.floor(random() * 10);
  f.resources.influence = Math.max(0, Math.min(100, (f.resources.influence || 0) + (random() < 0.5 ? 1 : -1)));

  return { faction: f, completedClock, sabotageWindow, d6 };
}

export function getFactionReport(faction) {
  const clk = faction.clock ? ` [${faction.clock.progress}/${faction.clock.max}]` : '';
  return `${faction.name} [${faction.archetype}]${clk} — Goal: ${faction.currentGoal}, Action: ${faction.currentAction}. Gold ${faction.resources.gold}, Soldiers ${faction.resources.soldiers}, Influence ${faction.resources.influence}. Standing: ${faction.standing > 0 ? '+' : ''}${faction.standing}`;
}

export function advanceAllFactions(factions, random = Math.random) {
  return (factions || []).map(f => advanceFactionTurn(f, random).faction);
}

export function runFourInSixFactionTurns(factions = [], random = Math.random) {
  const updatedFactions = [];
  const zoneChanges = [];
  const news = [];
  for (const fac of factions) {
    const res = advanceFactionTurn(fac, random);
    updatedFactions.push(res.faction);
    if (res.completedClock && fac.territory?.[0]) {
      const stateName = fac.archetype === 'thieves_guild' ? 'blockaded'
        : fac.archetype === 'academic_order' ? 'rift_surge'
        : fac.archetype === 'druidic_circle' ? 'hex_bloom'
        : 'patrolled';
      zoneChanges.push({ location: fac.territory[0], zoneState: stateName, faction: fac.name });
      news.push(`${fac.name} completed an Agenda near ${fac.territory[0]} (${stateName.replace(/_/g, ' ')})!`);
    } else if (res.sabotageWindow) {
      news.push(`${fac.name} stalled on "${(res.faction.currentGoal || 'operations').replace(/_/g, ' ')}" — an opening for rivals.`);
    }
  }
  return { factions: updatedFactions, zoneChanges, news };
}

export function spendFactionFavor(faction, cost = 2, service = 'rumor') {
  if (!faction) return { ok: false, reason: 'No faction found.' };
  if ((faction.standing || 0) < cost) {
    return { ok: false, reason: `Need +${cost} Standing with ${faction.name} (you have ${faction.standing || 0}).` };
  }
  return {
    ok: true,
    nextStanding: (faction.standing || 0) - cost,
    service,
    message: `Pact Ritual with ${faction.name}: spent ${cost} Favor for ${service}.`,
  };
}

export function getFactionNews(factions, random = Math.random) {
  const news = [];
  for (const f of (factions || [])) {
    if (random() < 0.25 && f.currentAction) {
      news.push(`${f.name} is ${f.currentAction.replace(/_/g, ' ')}.`);
    }
  }
  return news;
}
