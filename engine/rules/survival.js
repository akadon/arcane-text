// Deterministic Survival, Light-Source & Form Affordances (zero LLM).

import { heroIsFeral } from '../world/hero-continuity.js';

export function evaluateEnvironmentAffordances(state = {}) {
  const env = String(state.locationEnvironment || 'town').toLowerCase();
  const time = String(state.timeOfDay || 'morning').toLowerCase();
  const hero = state.character || {};
  const feral = heroIsFeral(hero);
  const spirit = /disembodied|spirit|ghost|ethereal/i.test(hero.form || '');
  const torches = Number(state.resources?.torches) || 0;
  const rations = Number(state.resources?.rations) || 0;

  const needsLight = !spirit && (env === 'cave' || time === 'night') && torches <= 0 && env !== 'scifi';
  const formPerks = [];
  if (feral) formPerks.push('Keen scent & quiet four-legged gait; cannot wield human weapons or open heavy latches.');
  if (spirit) formPerks.push('Intangible spirit: passes through doors and ignores mundane darkness/hunger.');
  if (!feral && !spirit && (hero.race || '').toLowerCase().includes('kitsune')) {
    formPerks.push('Sharp ears and natural balance in dim lantern-light.');
  }

  const travelSupplyNote = spirit
    ? 'Spirit form requires no rations.'
    : rations <= 1
      ? 'Low rations — resupply before long overland travel.'
      : 'Supplies adequate for short travel.';

  return { needsLight, formPerks, travelSupplyNote };
}
