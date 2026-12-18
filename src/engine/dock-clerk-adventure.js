// Reusable Proof & Offline-Guided Adventure: "The Missing Dock Clerk's Cylinder" (theplan.md §4)
// Set in Aurelia Crossing; players can leave or switch to free AI play at any time with full state preserved.

import { createCombatEnemy, getEnemyNextIntent, resolveNonLethalDefeat } from '../services/tactical-open';
import { resolveDelve } from './delve';
import { scene, option, home, crypt, port, camp } from './guided-scenes';
import { createSocialDuel } from '../services/social-duel';

export const DOCK_CLERK_BOUNTY_ID = 'dock_clerk_vanguard_bounty';

export function getClassCylinderClue(charClass = 'Warrior') {
  const cls = String(charClass || '').toLowerCase();
  if (cls === 'mage' || cls === 'warlock') {
    return {
      observation: 'A hair-thin crimson arcane ward pulses beneath the brass cap.',
      choice: {
        icon: '✨',
        label: 'Study the crimson arcane ward',
        command: 'examine the crimson arcane ward etched into the sealed cylinder',
        check: 'arcana',
      },
    };
  }
  if (cls === 'rogue') {
    return {
      observation: 'One of the cylinder’s tiny brass hinge pins has been filed and re-seated.',
      choice: {
        icon: '🪄',
        label: 'Test the altered brass hinge',
        command: 'probe the altered brass hinge pin on the sealed cylinder',
        check: 'sleight_of_hand',
      },
    };
  }
  if (cls === 'ranger') {
    return {
      observation: 'Dark peat mud from Drowned Bellmire clings to the cylinder’s lower rim.',
      choice: {
        icon: '🧭',
        label: 'Trace the Bellmire marsh mud',
        command: 'inspect the Bellmire marsh mud clinging to the cylinder rim',
        check: 'survival',
      },
    };
  }
  return {
    observation: 'The cylinder carries the dented wax crest of missing dock clerk Maren Voss.',
    choice: {
      icon: '🔎',
      label: 'Inspect the dock clerk’s seal',
      command: 'inspect the dented guild crest stamped onto the sealed cylinder',
      check: 'investigation',
    },
  };
}

export function buildDockClerkOpeningReply(character = {}) {
  const clue = getClassCylinderClue(character.class);
  const prose = `A courier brushes past you in the rain. A brass cylinder rolls to your feet. On its lid is the seal of Maren Voss, the missing dock clerk. ${clue.observation}\n\nAcross the wharf, Guard Halden locks the manifest office. The loading yard is still open.`;
  const delta = {
    location: 'Aurelia Crossing',
    weather: 'rain',
    timeOfDay: 'evening',
    sceneType: 'exploration',
    sceneBlocks: {
      place: 'Aurelia Crossing · Bronze Guild Plaza',
      weather: 'Steady evening drizzle under brass lanterns',
      event: 'A fox-eared courier drops missing dock clerk Maren Voss’s sealed cylinder.',
    },
    npcs: [
      { name: 'Vix the Courier', description: 'Fox-eared guild runner carrying Maren Voss’s cylinder' },
      { name: 'Guard Halden', description: 'Stubborn Aurelia wharf watchman guarding the shipping manifest' },
    ],
    quests: [
      { title: 'The Missing Dock Clerk', status: 'active', detail: 'Trace Maren Voss’s sealed cylinder and uncover the dock manifest.' },
    ],
    choices: [
      clue.choice,
      {
        icon: '💬',
        label: 'Question the fox-eared courier',
        command: 'question Vix the Courier about Maren Voss and where the cylinder came from',
        check: 'persuasion',
      },
      {
        icon: '👣',
        label: 'Approach the wharf manifest gate',
        command: 'head down to the wharf manifest office and ask Guard Halden for access',
        check: 'insight',
      },
    ],
  };
  return `${prose}\n\n\`\`\`json\n${JSON.stringify(delta)}\n\`\`\``;
}


const vix = option('Question Vix the courier', 'question Vix the Courier about Maren Voss', 'persuasion', 11);
const yard = option('Slip into the loading yard', 'slip through the loading yard behind Berth 4', 'stealth', 12);
const halden = option('Show Halden the evidence', 'present the cylinder evidence to Guard Halden for the manifest');
const open = option('Open the cylinder', 'open the sealed brass cylinder carefully');
const bounty = option('Collect the guild bounty · 35 gp', 'turn in the Berth 4 ledger at the Vanguard Guild Board for the bounty');
const challenge = option('Challenge Halden to a social duel', 'duel Guard Halden');
const parley = option('Offer Rusk a truce', 'parley with Rusk', 'persuasion', 11);
const disarm = option('Disarm and spare Rusk', 'disarm and spare Rusk at Berth 4', 'athletics', 12);
const retreat = option('Back out to the plaza', 'retreat to the plaza');
const resolveWard = [
  option('Dispel the hex', 'resist and disrupt the amber fox-fire rune', 'arcana', 12),
  option('Accept the fox-fire', 'embrace the warm amber hex'),
  option('Wait for the fire to fade', 'step back from the flaring cylinder'),
];
const flag = (key, value = true) => ({ key, value });
const nextRoads = [port, crypt, camp];

function awayFromHome(draft, place, flags, cmd) {
  if (/hollowbone crypts|crystal rift caverns/i.test(place)) return resolveDelve(draft);
  if (/vespera port/i.test(place) && flags.dock_clerk_paid) {
    if (flags.maren_safe) {
      return scene('Maren has taken the dawn ferry. A chalk mark on the quay points inland, toward the stair beneath Hollowbone Crypts.', [crypt, home, camp]);
    }
    const hide = option('Smuggle Maren onto the ferry', 'hide Maren in the sail locker', 'stealth', 12);
    const stand = option('Face the brokers together', 'rally the dockhands around Maren', 'persuasion', 12);
    if (!draft.locationChanged && /\b(hide|rally)\b/.test(cmd) && draft.check) {
      const ending = draft.check.success
        ? 'The last broker backs away. As the ferry pulls out, Maren tosses you a chart. A silver stair spirals beneath Hollowbone Crypts.'
        : 'A broker spots you. Vix cuts a mooring and sends a barge drifting between you. By the time the shouting stops, Maren is safe aboard the ferry.';
      return scene(ending, [crypt, home, camp], {
        flags: [flag('maren_safe')],
        npcMemory: { name: 'Maren Voss', relationship: draft.check.success ? 2 : 1, knowledge: 'You helped Maren escape at the Tide Gate.' },
      });
    }
    return scene('At the Tide Gate a woman in a soaked guild coat grips the rail. “You found my ledger.” Maren glances back at two brokers working their way along the queue. The ferry bell sounds.', [hide, stand, home]);
  }
  const scouting = /\b(scout|explore|search)\b/.test(cmd);
  const talking = /\b(talk|ask|speak)\b/.test(cmd);
  const lead = scouting ? 'A trail of chipped blue glass marks the road to Hollowbone Crypts.'
    : talking ? 'A carter tells you of a buried vault. “Every second floor has a door back to daylight.”'
    : 'A carter is tracing a route on a weathered milestone. Blue stones glint between the wheel tracks.';
  return scene(`${place}. ${lead}`, [
    scouting || talking ? crypt : option('Follow the wheel tracks', 'scout the wheel tracks', 'perception'),
    talking ? camp : option('Ask about the blue stones', 'talk to the carter', 'persuasion'),
    home,
  ]);
}

function openCylinder(cmd, success) {
  const change = /\b(embrace|accept)\b/.test(cmd);
  const retreating = /\b(retreat|step back|wait|drop)\b/.test(cmd);
  if (!change && !retreating && !/\b(resist|disrupt|dispel)\b/.test(cmd)) {
    return scene('Amber fire coils round your wrists. A fox-shaped shadow rises on the warehouse wall. The lid is still hot in your hand.', resolveWard);
  }
  const result = change ? 'The fire settles into russet ears and a white-tipped tail. You can hear footsteps on the far side of the wharf.'
    : retreating ? 'You set the lid on wet stone. A last lick of fire gutters out.'
    : success ? 'You trace the ward backwards. The fire breaks into sparks.'
    : 'The spell slips through your fingers. You smother it in your cloak, leaving a scorch mark in the wool.';
  return scene(`${result}\n\nInside is Maren’s signed ledger. The last line names a smuggler, Rusk, and a berth number. Four.`, [
    change ? option('Track Rusk by ear', 'track Rusk at Berth 4', 'perception', 10) : yard, bounty, vix,
  ], {
    ...(change ? { characterForm: 'fox-eared adventurer', characterAppearance: 'Warm russet fox ears and a white-tipped fox tail.' } : {}),
    flags: [flag('cylinder_hex_exposed', false), flag('cylinder_opened'), flag('manifest_access_granted')],
  });
}

function faceRusk(cmd, flags, success) {
  if (flags.rusk_spared) return scene('Rusk has kept his word. His hook lies on the empty crate beside the ledger.', [bounty, vix, crypt]);
  const truce = /\b(spare|disarm|parley|truce|attack|fight|strike)\b/.test(cmd);
  if (truce && !flags.met_rusk && !flags.manifest_access_granted) {
    return scene('There is no sign of Rusk here. A porter points you to the loading yard at Berth 4.', [yard, vix, open]);
  }
  if (truce && (success || flags.rusk_cornered)) {
    return scene('Rusk lowers his hook. “Maren saw the Crimson Veil changing the cargo records. She took the ferry to Vespera Port.” He pushes the ledger towards you and walks away.', [
      bounty, option('Tell Vix you spared Rusk', 'tell Vix the Courier that you spared Rusk'), port,
    ], {
      flags: [flag('rusk_spared'), flag('manifest_access_granted'), flag('met_rusk')],
      npcMemory: { name: 'Rusk', relationship: 1, knowledge: 'Spared at Berth 4. Revealed Maren fled to Vespera Port.' },
      rumors: [{ name: 'Vespera Port', summary: 'Maren took refuge near the Tide Gate docks.' }],
    });
  }
  if (truce) {
    return scene('Rusk catches your sleeve with his hook. A watch whistle sounds. He is looking for a way out now, too.', [
      option('Let Rusk go for the ledger', 'offer Rusk a truce'), retreat, vix,
    ], { flags: [flag('rusk_cornered'), flag('met_rusk')] });
  }
  const line = success ? 'You slip between the barrels and catch Rusk copying the ledger. He has yet to see you.'
    : 'A plank cracks underfoot. Rusk wheels around, a dock hook raised over his shoulder.';
  return scene(line, [disarm, parley, retreat], { flags: [flag('met_rusk')] });
}

export function resolveDockClerkGuidedTurn(draft) {
  const state = draft.draftState || draft.committedState;
  const cmd = String(draft.command || '').trim().toLowerCase();
  const flags = state.flags || {};
  const success = draft.check ? Boolean(draft.check.success) : true;
  const place = state.currentLocation || 'Aurelia Crossing';
  const inspect = getClassCylinderClue(state.character?.class).choice;
  const proof = flags.manifest_access_granted || flags.halden_duel_won;
  const leverage = proof || ['ledger_code', 'courier_badge'].includes(flags.cylinder_clue_found);
  const paid = flags.dock_clerk_paid || state.claimedRewards?.[DOCK_CLERK_BOUNTY_ID];

  if (place !== 'Aurelia Crossing') return awayFromHome(draft, place, flags, cmd);
  if (paid) {
    const ending = flags.maren_safe ? 'Maren is safe. Vix is waiting with a fresh chart of Hollowbone Crypts.'
      : 'The clerk points to the stamp beside your name. “Already paid in full. If you want to find Maren, try the Tide Gate at Vespera Port.”';
    return scene(ending, nextRoads);
  }
  if (flags.cylinder_hex_exposed) return openCylinder(cmd, success);

  if (/\b(bounty|guild board|turn in|vanguard clerk|collect reward|claim reward)\b/.test(cmd)) {
    if (!proof) return scene('The clerk closes the strongbox. “Bring me Maren’s signed ledger or a copy of the Berth 4 manifest.”', [leverage ? halden : inspect, yard, open]);
    return scene('The clerk compares the shipping records. One passenger sailed under a false name. “Maren made it to Vespera Port.” He stamps your contract closed and counts out 35 gold pieces.', nextRoads, {
      gold: 35, flags: [flag('dock_clerk_paid')],
      quests: [{ title: 'The Missing Dock Clerk', status: 'completed', detail: 'Recovered the ledger and traced Maren to Vespera Port.' }],
    });
  }
  if (/\b(open|unseal|crack|pry)\b/.test(cmd) && /\b(cylinder|seal)\b/.test(cmd)) {
    if (flags.cylinder_opened) return scene('The ward has burned out. You already have Maren’s signed ledger.', [bounty, yard, vix]);
    return scene('The lid springs loose. Amber fox-fire coils around your wrists. A second shadow joins yours on the wall, its ears pricked.', resolveWard, {
      flags: [flag('cylinder_hex_exposed')],
    });
  }
  if (/\b(halden|manifest|guard)\b/.test(cmd) && !/\b(yard|warehouse)\b/.test(cmd)) {
    if (leverage) {
      return scene('Halden unlocks the office and gives you a copy of the manifest. Someone has circled three words in red ink. “Rusk. Berth 4.”', [flags.cylinder_opened ? vix : open, yard, bounty], {
        flags: [flag('manifest_access_granted')],
      });
    }
    const repeated = state.npcRefusals?.['guard halden::manifest']?.count;
    return scene(repeated ? 'Halden taps the lock. “A berth number alone is no proof. Bring the ledger code or a courier’s badge.”'
      : 'Halden bars the door. “The ledger code or a courier’s badge. Guild orders.” Across the yard, a loose shutter bangs in the wind.', [vix, yard, challenge], {
      flags: [flag('halden_refused')],
    });
  }
  if (/\b(courier|vix)\b/.test(cmd)) {
    if (proof) return scene(flags.rusk_spared ? '“You let Rusk go?” Vix smiles. “Then he can testify. Take that ledger to the guild.”'
      : 'Vix checks the seals and nods. “This is enough to get the guild moving.”', [bounty, yard, crypt]);
    const line = success ? 'Vix presses her badge into your palm. “Show this to Halden. Maren’s barge left from Berth 4.”'
      : 'Vix clutches her badge. “I can’t give you that. But the yard gate at Berth 4 is broken.”';
    return scene(line, [success || leverage ? halden : inspect, yard, open], {
      flags: [flag('courier_questioned'), ...(success ? [flag('cylinder_clue_found', 'courier_badge')] : [])],
      npcMemory: { name: 'Vix the Courier', relationship: success ? 2 : 0, knowledge: 'Pointed you to Berth 4.' },
    });
  }
  if (/\b(yard|warehouse|berth 4|rusk)\b/.test(cmd)) return faceRusk(cmd, flags, success);
  if (/\b(ward|hinge|mud|crest|cylinder|seal)\b/.test(cmd) && !flags.cylinder_opened) {
    return scene(success || leverage ? 'Beneath the brass rim you find the ledger code MV-44. Halden will recognise it. A warning rune guards the catch.'
      : 'Water blurs the ink. You can just make out “Berth 4”. You will need stronger evidence for Halden, or another way inside.',
    [success || leverage ? halden : vix, yard, open], {
      flags: [flag('cylinder_clue_found', success ? 'ledger_code' : flags.cylinder_clue_found || 'berth_stamp')],
    });
  }
  if (proof) return scene('The ledger bears Maren’s seal. Only the Vanguard clerk can close the case.', [bounty, vix, yard]);
  return scene('Back in the plaza, the watch changes shifts. You can question Vix, follow the tracks into the yard or break the seal yourself.', [vix, yard, open]);
}

export function createDockClerkAmbush(level = 1, random = Math.random) {
  const rusk = createCombatEnemy({
    id: 'enemy_rusk_berth4',
    name: 'Smuggler Rusk',
    hp: 16 + level * 4,
    ac: 12,
    cr: 1,
    intent: 'Hook-blade slash',
  }, level, random);
  return {
    id: 'cmb_dock_clerk_berth4',
    active: true,
    round: 1,
    escalation: 0,
    openCreative: true,
    environment: 'Aurelia Crossing',
    enemies: [rusk],
    nextIntent: getEnemyNextIntent(rusk, 1, null),
    nonLethalFallback: resolveNonLethalDefeat,
  };
}

export function createHaldenSocialDuel(character = {}) {
  return createSocialDuel({
    opponent: 'Guard Halden',
    practice: 'GuildHearing',
    playerStatement: 'Inspect the Berth 4 shipping manifest immediately',
    opponentStatement: 'Bar you from the wharf manifest office',
    relationship: 'disliked',
    highStakesDemand: true,
    playerStats: character.stats,
    activeForm: character.form,
  });
}
