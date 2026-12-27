// Every lunch a sphere can order, and the food on the title screen.
//
// Adding a lunch: lowercase letters and spaces only, no brand names, nothing that reads the same both
// ways (naan), and read it backwards first: if it spells something rude, leave it out. Keep at least
// one group of 6 long lunches with the same number of letters, for the bonus round.

export const LUNCHES = {
  short: [
    'taco', 'pizza', 'bacon', 'bread', 'burger', 'cheese', 'apple', 'bagel', 'banana', 'grapes', 'peach', 'kiwi',
    'mango', 'lemon', 'toast', 'ham', 'salami', 'pita', 'ribs', 'scone', 'cherry', 'orange', 'fudge', 'gouda',
  ],
  medium: [
    'pretzel', 'popcorn', 'cheddar', 'coconut', 'avocado', 'biscuit', 'brownie', 'rice cake', 'croissant', 'cornbread',
    'meatballs', 'pepperoni', 'pineapple', 'raspberry', 'tortilla', 'baguette', 'macaron', 'pork chop', 'beef jerky',
    'trail mix', 'pita chips', 'rye bread', 'scotch egg', 'roast beef',
  ],
  long: [
    'cheese crackers', 'strawberry', 'watermelon', 'garlic bread', 'string cheese', 'turkey slices', 'cinnamon roll',
    'banana bread', 'dragon fruit', 'gummy worms', 'pretzel sticks', 'smoked salmon', 'peanut butter cup', 'fortune cookie',
    'cheese sticks', 'sandwich cookie', 'blueberry muffin', 'chocolate chip', 'english muffin', 'pumpkin seeds',
    'animal crackers', 'cotton candy', 'swiss cheese', 'chocolate bar', 'jelly beans', 'candy corn', 'graham cracker',
    'oyster crackers', 'american cheese', 'garlic knots', 'passion fruit', 'dinner rolls', 'burger bun', 'gummy bears',
  ],
};

/** The title screen's food, from the other games' own pictures. */
export const TITLE_FOOD = [
  '../snackpicker/art/crackers/cheese-square.webp',
  '../mealsurvivor/art/items/taco-crunchy.webp',
  '../snackpicker/art/fruit/strawberry.webp',
  '../mealsurvivor/art/items/burger.webp',
  '../snackpicker/art/crackers/pretzel-twist.webp',
  '../mealsurvivor/art/items/pizza-stuffed-crust.webp',
  '../snackpicker/art/fruit/watermelon.webp',
  '../mealsurvivor/art/items/bacon.webp',
];
