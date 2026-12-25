import { identityReducer } from './identity.js';
import { journeyReducer } from './journey.js';
import { gearReducer } from './gear.js';
import { vitalsReducer } from './vitals.js';

export function characterReducer(state, action) {
  return identityReducer(state, action) ??
    journeyReducer(state, action) ??
    gearReducer(state, action) ??
    vitalsReducer(state, action);
}
