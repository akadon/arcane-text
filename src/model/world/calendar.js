// --- Passive Perception (#13) ---
export function computePassivePerception(stats) {
  const wis = stats?.wis || 10;
  const mod = Math.floor((wis - 10) / 2);
  return 10 + mod;
}

// --- DC Calculator with Transparency (#15) ---
export function computeDC(baseDifficulty, skillMod, circumstances = {}) {
  const diffMap = { Easy: -5, Medium: 0, Hard: 5 };
  let dc = 10 + (diffMap[baseDifficulty] || 0);

  if (circumstances.advantage) dc -= 2;
  if (circumstances.disadvantage) dc += 2;
  if (circumstances.rushed) dc += 3;
  if (circumstances.prepared) dc -= 3;

  return {
    dc: Math.max(5, Math.min(25, dc)),
    breakdown: `Base 10 ${diffMap[baseDifficulty] >= 0 ? '+' : ''}${diffMap[baseDifficulty] || 0} [${baseDifficulty}]${circumstances.advantage ? ' -2 [advantage]' : ''}${circumstances.disadvantage ? ' +2 [disadvantage]' : ''}${circumstances.rushed ? ' +3 [rushed]' : ''}${circumstances.prepared ? ' -3 [prepared]' : ''}`,
    modifier: skillMod,
    needed: Math.max(2, dc - skillMod),
  };
}

// --- Weather Effects (#22) ---
export function getWeatherEffects(weather) {
  switch (weather) {
    case 'storm': return { visibility: -5, movement: 0.5, combat: 'ranged attacks at disadvantage', description: 'Heavy rain and wind. Ranged attacks at disadvantage. Visibility severely limited.' };
    case 'rain': return { visibility: -2, movement: 1, combat: 'slick surfaces', description: 'Steady rain. Footing is treacherous. Tracks wash away.' };
    case 'fog': return { visibility: -8, movement: 1, combat: 'cannot see beyond 30 feet', description: 'Dense fog. Nearly blind beyond arm\'s reach. Sound carries strangely.' };
    case 'snow': return { visibility: -3, movement: 0.7, combat: 'cold damage over time', description: 'Snowfall and biting cold. Hypothermia risk without shelter or warm clothing.' };
    case 'overcast': return { visibility: 0, movement: 1, combat: 'dim light', description: 'Grey skies. No shadows. Good weather for stealth.' };
    case 'clear': return { visibility: 0, movement: 1, combat: 'normal', description: 'Clear skies. Good visibility. No penalties.' };
    default: return { visibility: 0, movement: 1, combat: 'normal', description: 'Normal conditions.' };
  }
}

// --- Calendar / Holiday (#23) ---
export const HOLIDAYS = {
  '1-1': 'New Year\'s Dawn — A day of fresh starts and resolutions.',
  '3-15': 'Festival of Blossoms — Spring planting begins. Flowers left at altars.',
  '6-21': 'Midsummer Night — The veil between worlds thins. Strange things walk abroad.',
  '9-30': 'Harvest\'s End — The last sheaf is cut. A feast is held. Thanks are given.',
  '10-31': 'Ancestors\' Eve — The dead are said to walk. Lanterns guide friendly spirits home.',
  '12-24': 'Long Night — The longest night of the year. Fires burn until dawn.',
};

export function checkHoliday(month, day) {
  const key = `${month}-${day}`;
  return HOLIDAYS[key] || null;
}

// --- Calendar System ---
export const CALENDAR_MONTHS = [
  { name: 'Deepwinter', days: 30, season: 'winter' },
  { name: 'Thawing', days: 30, season: 'winter' },
  { name: 'Firstbloom', days: 30, season: 'spring' },
  { name: 'Rainfall', days: 31, season: 'spring' },
  { name: 'Highsun', days: 31, season: 'summer' },
  { name: 'Firecrest', days: 31, season: 'summer' },
  { name: 'Harvestide', days: 30, season: 'autumn' },
  { name: 'Leafall', days: 30, season: 'autumn' },
  { name: 'Frostfall', days: 30, season: 'winter' },
  { name: 'Darkmorn', days: 30, season: 'winter' },
];

export const MOON_PHASES = ['new', 'waxing_crescent', 'first_quarter', 'waxing_gibbous', 'full', 'waning_gibbous', 'last_quarter', 'waning_crescent'];

export function getYearLength() {
  return CALENDAR_MONTHS.reduce((sum, m) => sum + m.days, 0);
}

export function getCurrentMonth(day) {
  const yearLength = getYearLength();
  let remaining = ((day % yearLength) + yearLength) % yearLength;
  for (const month of CALENDAR_MONTHS) {
    if (remaining < month.days) {
      return { name: month.name, dayOfMonth: remaining + 1, totalDays: month.days, season: month.season };
    }
    remaining -= month.days;
  }
  return { name: CALENDAR_MONTHS[0].name, dayOfMonth: 1, totalDays: CALENDAR_MONTHS[0].days, season: CALENDAR_MONTHS[0].season };
}

export function getCurrentSeason(day) {
  return getCurrentMonth(day).season;
}

export function getMoonPhase(day) {
  const phaseDay = ((day % 28) + 28) % 28;
  if (phaseDay === 0) return 'new';
  if (phaseDay < 7) return 'waxing_crescent';
  if (phaseDay === 7) return 'first_quarter';
  if (phaseDay < 14) return 'waxing_gibbous';
  if (phaseDay === 14) return 'full';
  if (phaseDay < 21) return 'waning_gibbous';
  if (phaseDay === 21) return 'last_quarter';
  return 'waning_crescent';
}

export function getMoonPhaseIcon(phase) {
  const icons = {
    new: '\u{1F311}',
    waxing_crescent: '\u{1F312}',
    first_quarter: '\u{1F313}',
    waxing_gibbous: '\u{1F314}',
    full: '\u{1F315}',
    waning_gibbous: '\u{1F316}',
    last_quarter: '\u{1F317}',
    waning_crescent: '\u{1F318}',
  };
  return icons[phase] || '';
}

export function formatCalendarDate(state) {
  const day = state.day || 0;
  const monthInfo = getCurrentMonth(day);
  const phase = getMoonPhase(day);
  const phaseIcon = getMoonPhaseIcon(phase);
  const phaseLabel = phase.replace(/_/g, ' ');
  const seasonMoonNames = { winter: 'Ice Moon', spring: 'Flower Moon', summer: 'Firecrest Moon', autumn: 'Harvest Moon' };
  const moonName = seasonMoonNames[monthInfo.season] || 'Wandering Moon';
  return `${monthInfo.name} ${monthInfo.dayOfMonth}, ${moonName} (${phaseIcon} ${phaseLabel})`;
}

export function isHoliday(state) {
  const day = state.day || 0;
  const monthInfo = getCurrentMonth(day);
  const monthIndex = CALENDAR_MONTHS.findIndex(m => m.name === monthInfo.name) + 1;
  return checkHoliday(monthIndex, monthInfo.dayOfMonth);
}
