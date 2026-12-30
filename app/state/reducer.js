import { initialState } from './initialState.js';
import { coreReducer } from './reducers/core.js';
import { characterReducer } from './reducers/character.js';
import { combatReducer } from './reducers/combat.js';
import { featuresReducer } from './reducers/features.js';
import { worldReducer } from './reducers/world.js';
import { timelineReducer } from './reducers/timeline.js';

export { initialState };

// Domain reducers own disjoint action sets. Each returns undefined for actions
// it does not own, and a state object — possibly the same reference for a
// handled no-op — for actions it does. The root dispatcher returns the first
// defined result; unknown actions return the original state untouched.
const domainReducers = [
  coreReducer,
  characterReducer,
  combatReducer,
  featuresReducer,
  worldReducer,
  timelineReducer,
];

export function reducer(state, action) {
  for (const domainReducer of domainReducers) {
    const result = domainReducer(state, action);
    if (result !== undefined) return result;
  }
  return state;
}
