/**
 * Roadwarden 5-Attitude Asymmetric Social Stances (Volume 2, Frontier 6.1).
 * Maps player conversational stance (Friendly, Playful, Distanced, Intimidating, Vulnerable)
 * to deterministic social modifiers, NPC trust/fear deltas, and local control-vector scales.
 */

export const ATTITUDE_STANCES = Object.freeze({
  friendly: {
    id: 'friendly',
    label: 'Friendly',
    shortLabel: 'Warm',
    persuasionMod: 1,
    intimidationMod: -2,
    trustDelta: 2,
    fearDelta: -1,
    controlVectorScale: 0.35,
    promptCue: 'Warm, cooperative, and open-handed tone.',
  },
  playful: {
    id: 'playful',
    label: 'Playful',
    shortLabel: 'Wry',
    persuasionMod: 1,
    deceptionMod: 1,
    trustDelta: 1,
    fearDelta: -1,
    controlVectorScale: 0.25,
    promptCue: 'Dry humor and disarming wit; risks annoying austere NPCs.',
  },
  distanced: {
    id: 'distanced',
    label: 'Distanced',
    shortLabel: 'Cool',
    insightMod: 2,
    persuasionMod: -1,
    trustDelta: 0,
    fearDelta: 0,
    controlVectorScale: 0.0,
    promptCue: 'Measured, guarded, and strictly business.',
  },
  intimidating: {
    id: 'intimidating',
    label: 'Intimidating',
    shortLabel: 'Hard',
    intimidationMod: 2,
    persuasionMod: -2,
    trustDelta: -2,
    fearDelta: 3,
    controlVectorScale: -0.45,
    promptCue: 'Blunt pressure and implicit threat; compels compliance at the cost of resentment.',
  },
  vulnerable: {
    id: 'vulnerable',
    label: 'Vulnerable',
    shortLabel: 'Open',
    persuasionMod: 2,
    intimidationMod: -3,
    trustDelta: 3,
    fearDelta: -2,
    controlVectorScale: 0.45,
    promptCue: 'Candid, unguarded honesty; disarms empathetic NPCs but invites ruthless exploitation.',
  },
});

export const ATTITUDE_ORDER = Object.freeze([
  'friendly',
  'playful',
  'distanced',
  'intimidating',
  'vulnerable',
]);

export function getAttitudeProfile(stanceId = 'distanced') {
  return ATTITUDE_STANCES[stanceId] || ATTITUDE_STANCES.distanced;
}

/**
 * Resolve asymmetric NPC reaction modifier for a player's active attitude stance.
 */
export function resolveStanceModifier(stanceId = 'distanced', { skill = 'persuasion', npcTrait = 'pragmatic' } = {}) {
  const profile = getAttitudeProfile(stanceId);
  let mod = Number(profile[`${skill}Mod`] || 0);
  if (stanceId === 'playful' && npcTrait === 'austere') mod -= 2;
  if (stanceId === 'vulnerable' && npcTrait === 'ruthless') mod -= 2;
  if (stanceId === 'vulnerable' && npcTrait === 'empathetic') mod += 2;
  if (stanceId === 'intimidating' && npcTrait === 'cowardly') mod += 2;

  return {
    stance: profile.id,
    modifier: mod,
    trustDelta: profile.trustDelta,
    fearDelta: profile.fearDelta,
    controlVectorScale: profile.controlVectorScale,
  };
}
