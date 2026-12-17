import { analyzeStoryMomentum } from '../services/action-choices';
import { pickCreativeThreat, pickVignette } from './story-deck';

/**
 * Pre-Turn Fate & Chance Director.
 * Runs BEFORE AI narration so random world surprises, rumors, clock ticks,
 * and creative threats are woven seamlessly into the GM's prose.
 */
export function rollDirectorEvent(state = {}, action = '', random = Math.random) {
  const turn = state.turn || 0;
  const location = state.currentLocation || 'Aurelia Crossing';
  const node = state.worldGraph?.nodes?.[location] || null;
  const biome = node?.environment || state.locationEnvironment || 'world';
  const danger = node?.danger || 1;
  const momentum = analyzeStoryMomentum(state);
  const inCombat = Boolean(state.combat?.active);

  // During active combat, the director focuses on creative enemy escalation rather than side rumors.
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

  const isTravel = /\b(travel|head|go|journey|walk|ride|depart|leave|enter|visit)\b/i.test(String(action || ''));
  const roll = random();

  // If the scene has stalled, ALWAYS break stagnation with a concrete world interruption.
  if (momentum.stalled) {
    const unseen = Object.values(state.worldGraph?.nodes || {}).find(n => n.status === 'unseen');
    if (unseen && roll < 0.45) {
      return {
        kind: 'rumor',
        revealNode: unseen.name,
        brief: `BREAK STAGNATION: A traveler or clue breaks the quiet with an urgent rumor pointing toward "${unseen.name}" (${unseen.summary}).`,
      };
    }
    const vignette = pickVignette(biome, {
      faction: node?.faction || state.factions?.[0]?.name,
      place: unseen?.name || location,
    }, random);
    return {
      kind: 'escalation',
      brief: `BREAK STAGNATION: Introduce this immediate scene-changing event right now: ${vignette.text}`,
    };
  }

  // Traveling between regions has higher chance of discovery, encounter, or ambush.
  const eventChance = isTravel ? 0.55 : Math.min(0.45, 0.22 + danger * 0.04);
  if (turn < 1 || roll > eventChance) return null;

  const subRoll = random();

  // 1. Reveal a distant unseen location on the Atlas as a rumored pin
  const unseenNodes = Object.values(state.worldGraph?.nodes || {}).filter(n => n.status === 'unseen');
  if (unseenNodes.length > 0 && subRoll < 0.25) {
    const target = unseenNodes[Math.floor(random() * unseenNodes.length)];
    return {
      kind: 'rumor',
      revealNode: target.name,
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

  // 3. Creative Threat / Encounter on dangerous ground or travel
  if ((danger >= 2 || isTravel) && subRoll < 0.72) {
    const threat = pickCreativeThreat(biome, random);
    const enemyHp = 18 + (state.level || 1) * 7 + danger * 4;
    return {
      kind: 'creative_encounter',
      threat,
      spawnCombat: {
        active: true,
        round: 1,
        openCreative: true,
        environment: location,
        threatTrait: threat,
        threatStage: 0,
        enemies: [
          {
            id: `enemy_${Date.now().toString(36)}`,
            name: threat.enemyName,
            hp: enemyHp,
            maxHp: enemyHp,
            ac: 11 + Math.min(5, danger),
            cr: Math.max(1, danger),
            intent: threat.intent,
            defeated: false,
          },
        ],
      },
      brief: `CHANCE ENCOUNTER: ${threat.enemyName} confronts the player! Special creative trait — "${threat.name}": ${threat.intent}. Keep it open so the player can fight, trick, bargain, or play with the effect.`,
    };
  }

  // 4. Open-world vignette (merchant, courier, shrine omen, rival, wager)
  const vignette = pickVignette(biome, {
    faction: node?.faction || state.factions?.[0]?.name,
    place: location,
  }, random);
  return {
    kind: vignette.kind || 'opportunity',
    brief: `RANDOM WORLD EVENT: Weave this naturally into the scene: ${vignette.text}`,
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
