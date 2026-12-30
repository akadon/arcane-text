import { analyzeStoryMomentum } from '../world/action-choices';
import { createCombatEnemy } from '../rules/tactical-open';
import { pickCreativeThreat, pickQbnStorylet } from './story-deck';
import { advanceIntensityFsm, computeThreatPointBudget, selectDramaticBeat } from './intensity-director.js';
import { selectStorylet } from '../world/ink-storylets.js';
import { rankUtilityActions } from '../world/tactical-ai.js';

const HOSTILE_ACTION_RE = /\b(attack|fight|strike|slash|stab|ambush|raid|break into|steal|pickpocket|confront|challenge|duel|charge|kill|shoot|cast\b.*\bat)\b/i;
const NEGATED_HOSTILITY_RE = /\b(?:do not|don't|never|won't|would not|refuse to|not going to)\s+(?:attack|fight|strike|slash|stab|ambush|raid|steal|pickpocket|confront|challenge|duel|charge|kill|shoot)\b/i;
const INQUIRY_ABOUT_DANGER_RE = /\b(?:ask|inquire|question|wonder|listen|hear|read|talk|chat|speak)\b[^.!?]{0,44}\b(?:about|of)\b/i;
const FOLLOWUP_HOSTILE_RE = /\b(?:then|and)\s+(?:i\s+)?(?:attack|fight|strike|slash|stab|ambush|raid|steal|pickpocket|confront|challenge|duel|charge|kill|shoot)\b/i;
const CALM_ACTION_RE = /\b(wake|woke|waking|get up|got up|rise|stretch|yawn|sleep|nap|rest|camp|relax|chill|sit|lie down|eat|drink|breakfast|lunch|dinner|supper|tea|coffee|ale|bath|bathe|wash|soak|groom|read|journal|write|talk|chat|speak|greet|ask|listen|browse|shop|buy|sell|cook|brew|wait|stay|pause|look around|look out|take in|breathe|pet|cuddle|snuggle|hug|kiss|smile|wave|nod|dress|get dressed)\b/i;

export function isCalmAction(action = '') {
  const text = String(action || '').trim();
  if (!text) return false;
  if (FOLLOWUP_HOSTILE_RE.test(text)) return false;
  if (NEGATED_HOSTILITY_RE.test(text)) return true;
  if (INQUIRY_ABOUT_DANGER_RE.test(text)) return true;
  if (HOSTILE_ACTION_RE.test(text)) return false;
  return CALM_ACTION_RE.test(text);
}

/**
 * Pre-Turn Fate & Chance Director.
 * Combines QBN Storylets, Mythic GME 2e Chaos Factor, RimWorld Adaptation scaling,
 * World Clocks, and Open Creative Threats before AI narration runs.
 */
export function rollDirectorEvent(state = {}, action = '', random = Math.random) {
  const turn = state.turn || 0;
  const location = state.currentLocation || 'Aurelia Crossing';
  const node = state.worldGraph?.nodes?.[location] || null;
  const biome = node?.environment || state.locationEnvironment || 'world';
  const danger = node?.danger || 1;
  const chaosFactor = state.chaosFactor ?? 5;
  const adaptation = state.adaptationFactor ?? 1.0;
  const momentum = analyzeStoryMomentum(state);
  const inCombat = Boolean(state.combat?.active);

  if (inCombat) {
    const activeThreat = state.combat?.threatTrait || null;
    if (activeThreat) {
      return {
        kind: 'combat_escalation',
        brief: `Active threat "${activeThreat.name}" (${activeThreat.intent}). React creatively to the player's move and escalate or twist the encounter.`,
      };
    }
    return null;
  }

  if (isCalmAction(action)) return null;

  const intensityState = advanceIntensityFsm(state.intensityDirector, {
    hp: state.character?.hp ?? 30,
    maxHp: state.character?.maxHp ?? 30,
    strain: state.strain?.body || 0,
    maxStrain: 6,
    activeThreats: 0,
    isCalmAction: false,
  });
  if (intensityState.phase === 'relax') return null;

  const threatBudget = computeThreatPointBudget({
    combatGearValue: (state.inventory?.length || 1) * 25,
    safehouseDecorValue: (state.safehouse?.level || 0) * 100,
    partyCount: 1 + (state.companions?.length || 0),
    partyLevel: state.level || 1,
    adaptationFactor: adaptation,
    turnCount: turn,
    storyteller: state.sessionZero?.storyteller || 'cassandra',
    varianceRoll: 0.5,
  });

  // Check active cartridge storylets first
  const cartridgeCards = (state.activeCartridges || []).flatMap(c => c.storylets || []);
  if (cartridgeCards.length > 0 && random() < 0.35) {
    const picked = selectStorylet(cartridgeCards, { options: Object.keys(state.flags || {}).filter(k => state.flags[k]), turn, tension: intensityState.intensity });
    if (picked.selected) {
      return {
        kind: 'cartridge_storylet',
        intensityState,
        threatBudget,
        brief: `CARTRIDGE STORYLET ("${picked.selected.id}"): ${picked.selected.prose || picked.selected.brief || 'Weave this scene beat naturally.'}`,
      };
    }
  }

  const arcBeat = selectDramaticBeat(state.campaignArc?.beats || [], {
    playedBeats: intensityState.playedBeats,
    targetTension: intensityState.intensity,
    flags: state.flags || {},
  });
  if (arcBeat.selected && random() < 0.3) {
    return {
      kind: 'dramatic_beat',
      intensityState,
      threatBudget,
      brief: `DRAMATIC BEAT ("${arcBeat.selected.id}"): ${arcBeat.selected.brief || arcBeat.selected.title || 'Advance the arc tension naturally.'}`,
    };
  }
  const rankedIntents = rankUtilityActions([
    { id: 'rumor', considerations: [0.65, 1 - intensityState.intensity] },
    { id: 'clock', considerations: [0.6, intensityState.intensity + 0.2] },
    { id: 'encounter', considerations: [danger / 5, intensityState.intensity] },
  ]);
  const topDirectorBias = rankedIntents[0]?.id || 'rumor';

  const storyStyle = state.combatStyle === 'story';
  const safePlace = danger <= 1 || biome === 'town';
  const isTravel = /\b(travel|head|go|journey|walk|ride|depart|leave|enter|visit)\b/i.test(String(action || ''));
  const roll = random();
  const chaosRoll = Math.floor(random() * 10) + 1;
  const chaosTriggered = chaosRoll <= chaosFactor;

  if (momentum.stalled) {
    const unseen = Object.values(state.worldGraph?.nodes || {}).find(n => n.status === 'unseen');
    if (unseen && roll < 0.45) {
      return {
        kind: 'rumor',
        revealNode: unseen.name,
        brief: `GENTLE SCENE SHIFT: A passing detail or traveler mentions an optional rumor pointing toward "${unseen.name}" (${unseen.summary}). The player may follow it or ignore it.`,
      };
    }
    if (storyStyle && safePlace) return null;
    const vignette = pickQbnStorylet(state, biome, {
      faction: node?.faction || state.factions?.[0]?.name,
      place: unseen?.name || location,
    }, random);
    return {
      kind: 'escalation',
      brief: `GENTLE SCENE SHIFT: Offer one grounded, optional detail or passing rumor the player can engage with or ignore (never an unprovoked attack or forced crisis): ${vignette.text}`,
    };
  }

  if (storyStyle && safePlace && !isTravel) return null;

  const dread = state.fate?.dread ?? 0;
  const eventChance = storyStyle
    ? (isTravel ? 0.24 : 0.12)
    : (isTravel ? 0.58 : Math.min(0.62, 0.22 + danger * 0.04 + (chaosTriggered ? 0.08 : 0) + (dread >= 3 ? 0.14 : 0)));
  if (turn < 1 || roll > eventChance) return null;

  const subRoll = random();

  // 0. Spend accumulated Director Dread (>= 3) to unleash a visible Dread complication or ambush!
  if (!storyStyle && dread >= 3 && subRoll < 0.35) {
    const threat = pickCreativeThreat(biome, random);
    const baseHp = 22 + (state.level || 1) * 7 + danger * 5;
    const enemyHp = Math.max(15, Math.round(baseHp * adaptation));
    return {
      kind: 'dread_escalation',
      dreadSpent: 2,
      threat,
      spawnCombat: {
        active: true,
        round: 1,
        escalation: 1,
        openCreative: true,
        environment: location,
        threatTrait: threat,
        threatStage: 0,
        enemies: [
          createCombatEnemy({
            id: `enemy_dread_${turn}`,
            name: `${threat.enemyName} (Dread Stalker)`,
            hp: enemyHp,
            ac: 12 + Math.min(5, danger),
            cr: Math.max(2, danger + 1),
            intent: threat.intent,
          }, state.level || 1, random),
        ],
      },
      brief: `DREAD ESCALATION (Director spent 2 Dread): Mounting tension surfaces! ${threat.enemyName} appears with a "${threat.name}" tactic (${threat.intent}). Telegraph the threat first with a clear chance to avoid, talk, or walk away.`,
    };
  }

  // 1. Reveal a distant unseen location on the Atlas as a rumored pin
  const unseenNodes = Object.values(state.worldGraph?.nodes || {}).filter(n => n.status === 'unseen');
  if (unseenNodes.length > 0 && subRoll < 0.25) {
    const target = unseenNodes[Math.floor(random() * unseenNodes.length)];
    return {
      kind: 'rumor',
      revealNode: target.name,
      intensityState,
      topDirectorBias,
      brief: `WORLD RUMOR: Have an NPC, notice, or clue naturally reveal "${target.name}" (${target.subtitle || target.environment}) — ${target.summary}`,
    };
  }

  // 2. Tick a living World Clock so the open world visibly moves around the player
  const openClocks = (state.worldClocks || []).filter(c => c.progress < c.max);
  if (openClocks.length > 0 && subRoll < 0.48) {
    const clock = openClocks[Math.floor(random() * openClocks.length)];
    return {
      kind: 'clock_tick',
      clockId: clock.id,
      clockName: clock.name,
      nextProgress: clock.progress + 1,
      maxProgress: clock.max,
      brief: `LIVING WORLD CLOCK ("${clock.name}" ${clock.progress + 1}/${clock.max}, centered on ${clock.location}): Show a tangible sign, messenger, or fallout of this developing crisis in the scene.`,
    };
  }

  // 3. Creative Threat / Encounter scaled by RimWorld Adaptation Factor
  if (!storyStyle && (danger >= 2 || isTravel) && subRoll < 0.72) {
    const threat = pickCreativeThreat(biome, random);
    const baseHp = 18 + (state.level || 1) * 7 + danger * 4;
    const enemyHp = Math.max(12, Math.round(baseHp * adaptation));
    return {
      kind: 'creative_encounter',
      threat,
      spawnCombat: {
        active: true,
        round: 1,
        escalation: 0,
        openCreative: true,
        environment: location,
        threatTrait: threat,
        threatStage: 0,
        enemies: [
          createCombatEnemy({
            id: `enemy_${turn}_${Math.floor(random() * 10000)}`,
            name: threat.enemyName,
            hp: enemyHp,
            ac: 11 + Math.min(5, danger),
            cr: Math.max(1, danger),
            intent: threat.intent,
          }, state.level || 1, random),
        ],
      },
      brief: `CHANCE ENCOUNTER${chaosTriggered ? ' [CHAOS SCENE]' : ''}: ${threat.enemyName} crosses the player's path! Special creative trait — "${threat.name}": ${threat.intent}. Telegraph the threat first with a clear chance to avoid, talk, or walk away.`,
    };
  }

  // 4. Weighted QBN Storylet (form-tag, weather, and biome aware)
  const storylet = pickQbnStorylet(state, biome, {
    faction: node?.faction || state.factions?.[0]?.name,
    place: location,
  }, random);
  return {
    kind: storylet.kind || 'opportunity',
    brief: `${chaosTriggered ? 'ALTERED SCENE (Mythic Chaos): ' : 'RANDOM WORLD EVENT: '}Weave this naturally into the scene: ${storylet.text}`,
  };
}

/**
 * Advance a creative combat threat's progressive effect (e.g., transformation stage)
 * when an enemy strike/hex lands or the player leans into it.
 */
export function advanceThreatStage(combat) {
  const trait = combat?.threatTrait;
  if (!trait?.stages?.length) return null;
  const currentStage = combat.threatStage || 0;
  if (currentStage >= trait.stages.length) return null;
  const nextStage = currentStage + 1;
  const stageData = trait.stages[nextStage - 1];
  return {
    nextStage,
    maxStage: trait.stages.length,
    ...stageData,
  };
}

const CLOCK_FOLLOWUPS = {
  clock_beast_moon: {
    id: 'clock_alpha_pack_hunt',
    name: 'Fox-Shrine Convergence',
    max: 6,
    location: 'Moonthorn Glade',
    faction: 'Wildheart Circle',
    summary: 'Wild-hexed travelers and beastfolk converge around Moonthorn Glade as the boundary thins.',
    climaxText: 'A shimmering hex-tide washes out from Whispering Timberline—transformative blooms and beast-shrines awaken along the western roads!',
    revealNode: 'Moonthorn Glade',
    storyShift: 'The Wild Hex crested in Whispering Timberline and spilled into Moonthorn Glade.',
  },
  clock_helios_rift: {
    id: 'clock_rift_expedition',
    name: 'Orbital Corridor Open',
    max: 6,
    location: 'Crystal Rift Caverns',
    faction: 'Helios Directorate',
    summary: 'Helios-9 engineers deploy automated magitek rigs through the Crystal Rift tunnels.',
    climaxText: 'A cerulean pillar erupts above Helios-9 Arcology as the Rift Corridor locks open—sci-fi couriers and magitek bounties surge toward Aurelia!',
    revealNode: 'Crystal Rift Caverns',
    storyShift: 'Helios-9 Arcology stabilized the eastern Rift—magitek traffic and Directorate bounties now flood the frontier.',
  },
  clock_vespera_smugglers: {
    id: 'clock_crimson_bidding_war',
    name: 'Shadow Auction at Vespera',
    max: 5,
    location: 'Vespera Port',
    faction: 'Crimson Veil Syndicate',
    summary: 'Rare Rift relics and cursed curios go under the velvet hammer at Vespera Port.',
    climaxText: 'The Crimson Veil Syndicate snaps shut Vespera’s blockade, opening an underground relic auction to bold outsiders!',
    revealNode: 'Vespera Port',
    storyShift: 'Vespera Port fell under the Crimson Veil’s shadow auction—rarities flow to anyone bold enough to bargain.',
  },
};

export function resolveWorldClockClimax(clock) {
  if (!clock) return null;
  const tpl = CLOCK_FOLLOWUPS[clock.id];
  if (tpl) {
    return {
      climaxText: tpl.climaxText,
      revealNode: tpl.revealNode,
      storyShift: { kind: 'clock_climax', text: tpl.storyShift },
      nextClock: {
        id: tpl.id,
        name: tpl.name,
        progress: 0,
        max: tpl.max,
        location: tpl.location,
        faction: tpl.faction,
        summary: tpl.summary,
      },
    };
  }
  return {
    climaxText: `World Clock "${clock.name}" reaches its climax around ${clock.location || 'the realm'}!`,
    revealNode: clock.location || null,
    storyShift: { kind: 'clock_climax', text: `${clock.name} reached its turning point near ${clock.location || 'Aurelia Crossing'}.` },
    nextClock: {
      ...clock,
      id: `${clock.id}_echo`,
      name: `${clock.name} (Aftermath)`,
      progress: 0,
      max: clock.max || 6,
      completed: false,
      summary: `The fallout of ${clock.name} ripples across ${clock.location || 'the frontier'}.`,
    },
  };
}
