const SAFE_HAVEN_NAME = /shrine|inn|tavern|sanctuary|temple|aurelia|vespera|helios/i;

export function isSafeHaven(state = {}) {
  const location = state.currentLocation || 'Aurelia Crossing';
  const environment = state.locationEnvironment
    || state.worldGraph?.nodes?.[location]?.environment
    || 'world';
  const safehouseHere = Boolean(
    state.safehouse?.owned
    && (!state.safehouse?.location || String(state.safehouse.location).toLowerCase() === String(location).toLowerCase())
    && /aurelia|safehouse|home|quarter/i.test(location),
  );
  return state.difficulty === 'Easy'
    || environment === 'town'
    || environment === 'scifi'
    || SAFE_HAVEN_NAME.test(location)
    || safehouseHere;
}

export function getRestOptions(state = {}) {
  const safeHaven = isSafeHaven(state);
  const easy = state.difficulty === 'Easy';
  const shortRestsUsed = Number(state.restsSinceLong) || 0;
  const maxShortRests = easy ? Infinity : 2;
  const hitDice = Number(state.hitDiceCurrent) || 0;
  const canShortRest = hitDice > 0 && (easy || shortRestsUsed < maxShortRests);

  let shortRestBlockedReason = '';
  if (hitDice <= 0) shortRestBlockedReason = 'You have no hit dice left. Reach a Safe Haven for a long rest.';
  else if (!canShortRest) shortRestBlockedReason = 'Two short rests taken already—you need a Long Rest in a Safe Haven first.';

  return {
    safeHaven,
    canLongRest: safeHaven,
    longRestBlockedReason: safeHaven
      ? ''
      : 'Wilderness is too hazardous for a full Long Rest—reach a settlement, shrine, or Safehouse, or take a Short Rest.',
    shortRestsUsed,
    maxShortRests,
    canShortRest,
    shortRestBlockedReason,
  };
}
