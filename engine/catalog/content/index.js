export {
  PLACES, getRandomPlace, searchPlaces,
} from './places';
export {
  ITEM_CATALOG, getRandomItem, searchItems,
} from './items';
export {
  CURSE_CATALOG, getRandomCurse, searchCurses,
} from './curses';
export {
  STORY_CATALOG, getRandomStory, searchStories,
} from './stories';

import { PLACES } from './places';
import { ITEM_CATALOG } from './items';
import { CURSE_CATALOG } from './curses';
import { STORY_CATALOG } from './stories';

export const CONTENT_COUNTS = {
  places: PLACES.length,
  items: ITEM_CATALOG.length,
  curses: CURSE_CATALOG.length,
  stories: STORY_CATALOG.length,
};

export function getContentLibrary(category = 'places', query = '') {
  const q = String(query || '').toLowerCase();
  const match = (entry) => !q || JSON.stringify(entry).toLowerCase().includes(q);
  const lists = {
    places: PLACES,
    items: ITEM_CATALOG,
    curses: CURSE_CATALOG,
    stories: STORY_CATALOG,
  };
  const list = lists[category] || PLACES;
  return list.filter(match);
}
