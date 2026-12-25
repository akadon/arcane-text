const TIME_ICONS = { morning: '🌅', afternoon: '☀', evening: '🌆', night: '🌙' };
const WEATHER_ICONS = { clear: '☀', rain: '🌧', storm: '⛈', fog: '🌫', snow: '❄', overcast: '☁' };
const ENV_ICONS = { world: '🧭', town: '🏘', cave: '🕳', scifi: '⚡' };
const MAP_WIDTH = 420;
const WIDE_HEIGHT = 366;
const TALL_HEIGHT = 640;

function isWideViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 1020;
}

export {
  isWideViewport, WIDE_HEIGHT, TALL_HEIGHT, MAP_WIDTH, TIME_ICONS,
  WEATHER_ICONS, ENV_ICONS,
};
