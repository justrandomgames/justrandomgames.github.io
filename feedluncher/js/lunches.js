// Every lunch a sphere can want, and the food on the title screen. The pictures are the other games' own.
//
// Adding a lunch: lowercase letters and spaces only, no brand names, nothing that reads the same both
// ways (naan), and read it backwards first: if it spells something rude, leave it out. A turn can
// offer 30 different lunches, so never have fewer than that.

const SNACKS = '../snackpicker/art';
const MEALS = '../mealsurvivor/art/items';

const PICTURES = {
  apple: `${SNACKS}/fruit/apple.webp`,
  avocado: `${SNACKS}/fruit/avocado.webp`,
  bacon: `${MEALS}/bacon.webp`,
  bagel: `${SNACKS}/breads/bagel.webp`,
  baguette: `${SNACKS}/breads/baguette.webp`,
  banana: `${SNACKS}/fruit/banana.webp`,
  'blueberry muffin': `${SNACKS}/breads/blueberry-muffin.webp`,
  burger: `${MEALS}/burger.webp`,
  'candy corn': `${SNACKS}/candy/candy-corn.webp`,
  'cheese cracker': `${SNACKS}/crackers/cheese-square.webp`,
  cherries: `${SNACKS}/fruit/cherries.webp`,
  'chocolate bar': `${SNACKS}/candy/milk-chocolate-bar.webp`,
  'cinnamon roll': `${SNACKS}/breads/cinnamon-roll.webp`,
  coconut: `${SNACKS}/fruit/coconut.webp`,
  'cotton candy': `${SNACKS}/candy/cotton-candy.webp`,
  croissant: `${SNACKS}/breads/croissant.webp`,
  'dragon fruit': `${SNACKS}/fruit/dragon-fruit.webp`,
  'garlic bread': `${SNACKS}/breads/garlic-bread.webp`,
  'gummy bear': `${SNACKS}/candy/gummy-bear.webp`,
  ham: `${SNACKS}/charcuterie/ham.webp`,
  'jelly beans': `${SNACKS}/candy/jelly-beans.webp`,
  kiwi: `${SNACKS}/fruit/kiwi.webp`,
  lemon: `${SNACKS}/fruit/lemon.webp`,
  macaron: `${SNACKS}/cookies/macaron.webp`,
  mango: `${SNACKS}/fruit/mango.webp`,
  meatballs: `${SNACKS}/charcuterie/meatballs.webp`,
  orange: `${SNACKS}/fruit/orange.webp`,
  peach: `${SNACKS}/fruit/peach.webp`,
  pepperoni: `${SNACKS}/charcuterie/pepperoni.webp`,
  pineapple: `${SNACKS}/fruit/pineapple.webp`,
  pizza: `${MEALS}/pizza-stuffed-crust.webp`,
  'pork chop': `${SNACKS}/charcuterie/pork-chop.webp`,
  pretzel: `${SNACKS}/crackers/pretzel-twist.webp`,
  raspberry: `${SNACKS}/fruit/raspberry.webp`,
  ribs: `${SNACKS}/charcuterie/ribs.webp`,
  'rice cake': `${SNACKS}/crackers/rice-cake.webp`,
  'scotch egg': `${SNACKS}/charcuterie/scotch-egg.webp`,
  'smoked salmon': `${SNACKS}/charcuterie/smoked-salmon.webp`,
  strawberry: `${SNACKS}/fruit/strawberry.webp`,
  'swiss cheese': `${SNACKS}/cheese/swiss.webp`,
  taco: `${MEALS}/taco-crunchy.webp`,
  toast: `${SNACKS}/breads/toast.webp`,
  'trail mix': `${SNACKS}/nuts/trail-mix.webp`,
  watermelon: `${SNACKS}/fruit/watermelon.webp`,
};

export const LUNCHES = Object.keys(PICTURES);
export const picture = (lunch) => PICTURES[lunch];

export const TITLE_FOOD = ['cheese cracker', 'taco', 'strawberry', 'burger', 'pretzel', 'pizza', 'watermelon', 'bacon'];
