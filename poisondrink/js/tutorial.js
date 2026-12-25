// The how-to-play steps, for `n` players.
import { tile } from '../../js/shared/ui.js';
import { drinkSrc, FLAMINGO } from './drinks.js';
import { barSize } from './game.js';

const pic = (src, cls = '', on = '') => `<span class="pic ${cls}"><img src="${src}" alt="">${on}</span>`;

export const tutorial = (n) => {
  const two = n === 2;
  const poisoned = two ? 'one of the drinks' : `${n - 1} of the ${barSize(n)} drinks`;
  return [
    {
      art: pic(FLAMINGO.lean, 'big') + pic(drinkSrc('blue')) + pic(drinkSrc('sunset')),
      title: 'The flamingo strikes',
      text: `Everybody closes their eyes and counts to five out loud. A sneaky flamingo poisons ${poisoned}, and then they all get shuffled. Nobody knows which!`,
    },
    {
      art: pic(drinkSrc('pineapple')) + pic(drinkSrc('lime', 'drained')) + pic(drinkSrc('pink')),
      title: 'Take turns sipping',
      text: 'Tap a drink to sip it. If it’s safe, the glass is empty and it’s the next player’s turn.',
    },
    {
      art: pic(drinkSrc('rainbow', 'poison'), 'big') + pic(FLAMINGO.smug, 'big'),
      title: 'Blech!',
      text: two
        ? 'Sip the poisoned drink and you lose the round.'
        : 'Sip a poisoned drink and you’re out for the round. Everyone else keeps sipping. The last one standing wins the round.',
    },
    {
      art: ['cat', 'dog', 'rabbit'].slice(0, two ? 2 : 3).map((icon, i) => tile(icon, `who p${i} ${i ? 'lost' : ''}`)).join(''),
      title: 'Win the game',
      text: `Play three rounds, with a different player sipping first each time. Whoever wins the most rounds is the winner.${two ? '' : ' If it’s tied, the tied players play one more.'} It’s all luck!`,
    },
  ];
};
