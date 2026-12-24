// The ten things on the board and their pictures. Ids match js/game.js ITEMS and the files in art/items/.

import { ITEMS } from './game.js';

export const ITEM_NAMES = {
  taco: 'Taco',
  cat: 'Cat',
  goat: 'Goat',
  cheese: 'Cheese',
  pizza: 'Pizza',
  burger: 'Burger',
  dog: 'Dog',
  cow: 'Cow',
  bacon: 'Bacon',
  bread: 'Bread',
};

/** The name in the middle of a sentence: "Sam's taco is out!" */
export const lower = (id) => ITEM_NAMES[id].toLowerCase();

/**
 * Pictures that were redrawn get a new file name, so phones can't keep showing the old one from
 * their cache (see tools/art/generate.py).
 */
const ART_FILE = { taco: 'taco-crunchy', pizza: 'pizza-stuffed-crust' };

export const itemSrc = (id) => `art/items/${ART_FILE[id] ?? id}.webp`;

/** Every image the game shows, for preloading and the offline cache. */
export const ALL_ART = ITEMS.map(itemSrc);
