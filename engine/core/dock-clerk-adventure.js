// Reusable Proof & Offline-Guided Adventure: "The Missing Dock Clerk's Cylinder"
// Set in Aurelia Crossing; players can leave or switch to free AI play at any time with full state preserved.

import { createCombatEnemy, getEnemyNextIntent, resolveNonLethalDefeat } from '../rules/tactical-open';
import { resolveDelve } from './delve';
import { scene, option, home, crypt, port, camp } from './guided-scenes';
import { createSocialDuel } from '../rules/social-duel';

export const DOCK_CLERK_BOUNTY_ID = 'dock_clerk_vanguard_bounty';
const DOCK_OFFER = { id: 'dock_clerk_ledger', title: 'The Missing Dock Clerk', payer: 'Vanguard Guild', terms: '35 gp on ledger proof, nothing up front', rewardGold: 35 };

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

const jobs = option('Read the wage board', 'look for paid jobs at the wage board');
const rates = option('Ask about day wages', 'ask the porters what a shift pays');
const sign = option('Take the 35 gp contract', 'sign the ledger recovery contract');
const why = option('Ask why it pays so well', 'ask the guild clerk about the high fee');
const leave = option('Walk away', 'walk away to the market');
const posting = [why, sign, leave];

export function beginAtMarket(character = {}, gold = 0) {
  return scene(`The innkeeper turns the slate around. Six gold a night, breakfast extra. You count the ${gold} gold in your purse again. A week here would cost forty-two before you bought a single meal. Outside, a cart rattles over the stones and the next guest reaches past you for the chalk. You give up your place in line. “Any work for a ${character.class || 'traveler'}?” would be an easy enough question to ask. Who to ask is another matter.

Under the awning opposite, a dozen people are waiting for the guild porter to finish pinning up the morning wages. Two stevedores have already brought their own hooks. A scribe in ink-stained cuffs keeps glancing at the sky, shielding her papers from the drizzle.

A bell rings inside the guild. The queue begins to move. Beyond it, the road east runs past the last of the stalls and out through the city gate.`, [jobs, rates, option('Explore the market', 'walk around the market')], {
    location: 'Aurelia Crossing', timeOfDay: 'morning', weather: 'rain',
    flags: [flag('dock_work', 'market')],
  });
}

function findWork(step, cmd, state, success) {
  const phase = value => ({ flags: [flag('dock_work', value)] });
  if (step === 'road') {
    if (/turn back|retreat/.test(cmd)) return scene('You double back beneath the arches. The hired lookout stays by the gate. There is still a way round through the drying sheds.', crossing);
    if (!/fight|duck|slip|evade|push|dodge|attack|sneak/.test(cmd)) return scene('The man keeps one hand on the chain. Behind him the drying sheds stand open at both ends. He cannot watch both routes.', crossing);
    const line = /fight|attack|push/.test(cmd)
      ? success ? 'You catch the haft of his hook and wrench it sideways. He stumbles into the empty handcart. You are through the gate before he can climb out.' : 'The hook catches your sleeve. You wrench free, leaving a strip of cloth and any hope of surprise behind.'
      : success ? 'You slip between curtains of drying sailcloth. The lookout keeps watching the empty road.' : 'A loose pulley shrieks overhead. The lookout shouts for help as you sprint the last few yards.';
    return buildDockClerkOpeningReply(state.character, line);
  }
  if (/unload|salt|day[- ]?work|take a shift/.test(cmd) && !state.flags?.quay_shift_paid) {
    return scene('The foreman slides a pair of cracked gloves along the bench. “Stack against the dry wall. I pay at the bell.” By dusk your shoulders ache, the salt stack sits square beneath the tarpaulin, and three honest gold pieces cross your palm.\n\nNear the steps a ferryman scrapes red wax from his oar. “Boat came back light,” he mutters to the rope. “Sat two fingers higher than when I sent her out.”', [
      option('Ask the ferryman about the wax', 'ask the ferryman about the red wax'),
      crypt,
      home,
    ], {
      gold: 3,
      timeOfDay: 'evening',
      flags: [flag('quay_shift_paid'), flag('dock_work', 'market')],
    });
  }
  if (/walk away|market|decline|refuse/.test(cmd)) return scene('You follow the smell of hot bread past the stalls. The baker has a full crew. A pair of porters sit on the curb splitting a loaf. Across the square the wage board is still drawing a crowd.', [jobs, option('Unload salt · 3 gp', 'unload salt at the quay for day wages'), crypt], { ...phase('market'), offer: { ...DOCK_OFFER, status: 'declined' } });
  const negatedOrQuestion = /\?|\b(?:not|never|nothing|nobody|no one|none|neither|won't|don't|do not|wouldn't|can't|cannot|refuse|decline|why|who|what|which|when|where|how|should i|what if|before i)\b/i.test(cmd);
  const inspectionOnly = /^\s*(?:read|inspect|examine|check|look at|study|view|scan|show)\b/i.test(cmd);
  const affirmativeAccept = /\b(?:sign\s+(?:the\s+)?(?:contract|ledger|offer|paper|it|up|on)|(?:i\s+)?sign\b(?!\s+(?:of|on the wall|says|reads))|accept(?:\s+(?:the\s+)?(?:job|contract|offer|work|deal|it))?|take the (?:job|contract|offer|work)|agree(?:\s+to\s+(?:the\s+)?(?:job|contract|offer|terms|deal|it|work))?)\b/i.test(cmd);
  if (step === 'offer' && !negatedOrQuestion && !inspectionOnly && affirmativeAccept) {
    return scene(`The clerk waits for your signature before he turns the map your way. “Copy the last entry in Maren’s ledger. Bring it here. Leave the cargo alone.” He draws a line from the plaza to the old bonded warehouse at Berth Four.

Halfway down the wharf road, an iron chain snaps taut across your path. A man with a cargo hook steps out from behind a cart. He checks the guild stamp on your sleeve before he looks at your face.

“Office is closed.” Behind him, a door slams. The drying sheds to your left run the length of the warehouse.`, crossing, {
      ...phase('road'), offer: { ...DOCK_OFFER, status: 'accepted' }, quests: [{ title: 'The Missing Dock Clerk', status: 'active', detail: 'Recover the final ledger entry at Berth 4 for 35 gold.' }],
    });
  }
  if (step === 'offer') return scene('“The porters won’t cross the picket,” the clerk says, tapping two crossed-out signatures. “And someone wired a ward to the records case. Last man who touched it could hear mice under the floor from three streets away.”\n\nHe points to the small print. The guild pays on proof, with nothing up front. The missing clerk’s runner, Vix, was last seen near the loading yard.', [sign, leave, rates]);
  const asked = /ask|wage[s]$/.test(cmd);
  return scene(asked ? 'One porter holds up two fingers. “Two gold till sundown. Three if you bring a hook.” He goes back to his breakfast. At the board, a fresh notice offers thirty-five for one ledger entry.' : 'Two gold to unload grain. Three to scrape barnacles. Then, on an otherwise empty strip of cork, thirty-five gold to recover a single entry from the shipping ledger of Maren Voss, dock clerk.\n\nTwo names have been struck through beneath the offer. The guild clerk has laid a pen beside the contract, but he keeps the brass key on his side of the counter.', posting, { ...phase('offer'), offer: { ...DOCK_OFFER, status: 'offered' } });
}

const crossing = [
  option('Slip through the sheds', 'slip through the drying sheds', 'stealth', 12),
  option('Fight past the lookout', 'fight past the lookout with the hook', 'athletics', 12),
  option('Turn back', 'turn back from the chain'),
];

export function buildDockClerkOpeningReply(character = {}, approach = '') {
  const clue = getClassCylinderClue(character.class);
  const prose = `${approach || 'You reach the bonded warehouse beside the wharf.'}

The warehouse door swings shut behind you. A spring bolt drops into place. There is a second exit through the loading yard, but a watchman stands between you and the manifest office.

Under the desk marked M. VOSS, a sealed brass cylinder rests in a copper cradle. ${clue.observation} A wire leads from its lid to the bolt. Someone wanted a thief to pull it.

A runner crouches behind a stack of sacks, a guild badge stamped VIX at her collar. She puts a finger to her lips and points to Guard Halden’s boots on the other side of the partition.`;
  const delta = {
    location: 'Aurelia Crossing',
    weather: 'rain',
    timeOfDay: 'evening',
    sceneType: 'exploration',
    sceneBlocks: {
      place: 'Aurelia Crossing · Bronze Guild Plaza',
      weather: 'Steady evening drizzle under brass lanterns',
      event: 'A wired records case lies under Maren’s desk.',
    },
    npcs: [
      { name: 'Vix the Courier', description: 'Guild runner hiding in the warehouse' },
      { name: 'Guard Halden', description: 'Stubborn Aurelia wharf watchman guarding the shipping manifest' },
    ],
    flags: [flag('dock_work', 'evidence')],
    choices: [
      clue.choice,
      {
        icon: '💬',
        label: 'Question Vix quietly',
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
  const result = change ? 'A nail drops on the far side of the wharf. The sound is so sharp you clap your hands over your ears. Your palms meet bare skin. Higher up, two russet points swivel toward the scrape of boots. You touch one and flinch at the answering jolt in your fingertips.\n\nSomething tugs against your belt. A white-tipped tail brushes the copper cradle and you catch it just before it rattles the wire. The footsteps are getting closer.'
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
  if (['market', 'offer', 'road'].includes(flags.dock_work)) return findWork(flags.dock_work, cmd, state, success);
  if (paid) {
    const ending = flags.maren_safe ? 'Maren is safe. Vix is waiting with a fresh chart of Hollowbone Crypts.'
      : 'The clerk points to the stamp beside your name. “Already paid in full. If you want to find Maren, try the Tide Gate at Vespera Port.”';
    return scene(ending, nextRoads);
  }
  if (flags.cylinder_hex_exposed) return openCylinder(cmd, success);

  if (/\b(bounty|guild board|turn in|vanguard clerk|collect reward|claim reward)\b/.test(cmd)) {
    if (!proof) return scene('The clerk closes the strongbox. “Bring me Maren’s signed ledger or a copy of the Berth 4 manifest.”', [leverage ? halden : inspect, yard, open]);
    return scene('The clerk compares the shipping records. One passenger sailed under a false name. “Maren made it to Vespera Port.” He stamps your contract closed and counts out 35 gold pieces.', nextRoads, {
      gold: 35, flags: [flag('dock_clerk_paid')], offer: { ...DOCK_OFFER, status: 'paid' },
      quests: [{ title: 'The Missing Dock Clerk', status: 'completed', detail: 'Recovered the ledger and traced Maren to Vespera Port.' }],
    });
  }
  if (/\b(open|unseal|crack|pry)\b/.test(cmd) && /\b(cylinder|seal)\b/.test(cmd)) {
    if (flags.cylinder_opened) return scene('The ward has burned out. You already have Maren’s signed ledger.', [bounty, yard, vix]);
    return scene('The wire slides through a hole in the desk. A spring strikes flint inside the lid. Before you can pull away, a thread of amber fire has wound itself around each wrist.\n\nYou jerk your hands apart. The fire stretches with them, thin enough to see the tiny running foxes worked into the strand. On the wall your shadow sprouts two pointed ears. You reach up. Nothing there. Not yet.\n\nThe lid is getting hotter. There is still time to drop it.', resolveWard, {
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
    const line = success ? 'Vix checks the stamp on your sleeve against her own. “Good. They finally sent someone.” She unpins her badge and holds it out by the rim. “Show this to Halden. Maren’s barge left from Berth 4.”'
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
