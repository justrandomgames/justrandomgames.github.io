// The how-to-play steps, for `n` players.
import { tile } from '../../js/shared/ui.js';
import { snackSrc } from './snacks.js';

const pic = (key, { on = '', cls = '' } = {}) => `<span class="pic ${cls}"><img src="${snackSrc(key)}" alt="">${on}</span>`;
const row = ['candy/swirl-lollipop', 'fruit/strawberry', 'cheese/cheddar'];

export const tutorial = (n) => {
  const two = n === 2;
  return [
    {
      art: pic(row[0]) + pic(row[1], { on: tile('cat', 'p0') }) + pic(row[2]),
      title: 'Hide on a snack',
      text: `Take turns with the phone. ${two ? 'The other player closes their eyes' : 'Everyone else closes their eyes'} while you tap a snack. Your icon hides there, and the snack looks normal again.`,
    },
    {
      art: pic(row[0], { cls: 'faded' }) + pic(row[1]) + pic(row[2]),
      title: 'Take turns picking',
      text: two
        ? 'Tap one snack each turn. If it’s safe, it gets a ring in your color. You can pick a snack the other player already picked, and your own snack is a safe pick.'
        : 'Tap one snack each turn. If it’s safe, it gets a ring in your color. Each snack can only be picked once, and you can’t pick your own.',
    },
    {
      art: `<span class="pic">${tile('dog', 'p1')}</span>`,
      title: two ? 'Don’t pick theirs!' : 'Don’t get caught!',
      text: two
        ? 'Pick the snack the other player hid on and you lose the round.'
        : 'Pick a snack someone else hid on and you’re out for the round. Snacks stay dangerous even after the player who hid there is out. The last one standing wins the round.',
    },
    {
      art: ['cat', 'dog', 'rabbit'].slice(0, two ? 2 : 3).map((icon, i) => tile(icon, `who p${i} ${i ? 'lost' : ''}`)).join(''),
      title: 'Win the game',
      text: `Play three rounds. Whoever wins the most is the winner. ${two ? '' : 'If it’s tied, the tied players play one more. '}Win all three and you unlock the bonus game: hide on two snacks and beat the clock.`,
    },
  ];
};
