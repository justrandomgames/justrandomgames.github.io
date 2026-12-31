// The drinks and the art files. Ids match js/game.js DRINKS and the files in art/.

export const DRINK_NAMES = {
  pineapple: 'Pineapple cup',
  lime: 'Lime margarita',
  pink: 'Pink hurricane',
  blue: 'Blue coupe',
  coconut: 'Coconut cup',
  sunset: 'Sunset highball',
  watermelon: 'Watermelon cup',
  strawberry: 'Strawberry smoothie',
  rainbow: 'Rainbow mug',
  tea: 'Iced tea',
  cream: 'Coconut cream goblet',
  orange: 'Orange cup',
  lemonade: 'Lemonade jar',
  donut: 'Donut milkshake',
  boba: 'Bubble tea',
  fishbowl: 'Fishbowl punch',
  cotton: 'Cotton candy fizz',
  dragonfruit: 'Dragon fruit cup',
  peach: 'Peach teacup',
  float: 'Root beer float',
  shell: 'Seashell splash',
  ginger: 'Ginger fizz',
  starry: 'Midnight cooler',
  bamboo: 'Orchid cooler',
  hibiscus: 'Hibiscus tea',
  milk: 'Coconut milk bottle',
  cactus: 'Prickly pear goblet',
  popsicle: 'Popsicle soda',
  matcha: 'Matcha latte',
  swirl: 'Slush swirl',
};

/** A drink's picture: as served, `poison` (fizzing purple) or `drained` (the same glass, empty). */
export const drinkSrc = (id, state = '') => `art/drinks/${id}${state ? `-${state}` : ''}.webp`;

export const FLAMINGO = 'art/flamingo-smug.webp'; // floats in the pool

export const MONSTER = {
  swim: 'art/sea-monster.webp',
  grin: 'art/sea-monster-grin.webp',
};

export const SCENE_FILES = ['art/canopy.webp', 'art/bar.webp', 'art/pool.webp'];

/** Every image a bar with these drinks needs. */
export const artFor = (ids) => [
  ...SCENE_FILES,
  ...ids.flatMap((id) => [drinkSrc(id), drinkSrc(id, 'poison'), drinkSrc(id, 'drained')]),
  FLAMINGO,
  ...Object.values(MONSTER),
];

/** Every image the game can show, for the offline cache. */
export const ALL_ART = artFor(Object.keys(DRINK_NAMES));
