const LOADING_MESSAGES = {
  exploration: ['The mists of fate swirl...', 'The world takes shape...', 'Shadows reveal their secrets...'],
  combat: ['Blades are drawn...', 'The clash of steel echoes...', 'Fate hangs in the balance...'],
  dialogue: ['Words are weighed...', 'Intrigue unfolds...', 'A voice answers from the dark...'],
  downtime: ['The fire crackles softly...', 'Moments pass in stillness...', 'The world breathes...'],
  default: ['The dungeon master ponders...', 'The story weaves onward...', 'Destiny awaits...'],
};
function isDayBreak(entry) {
  return entry.type === 'day_break';
}

export { isDayBreak, LOADING_MESSAGES };
