// The how-to-play steps, for `n` players.
import { tile } from '../../js/shared/ui.js';
import { itemSrc } from './items.js';

const pic = (id, { on = '', cls = '' } = {}) => `<span class="pic ${cls}"><img src="${itemSrc(id)}" alt="">${on}</span>`;

export const tutorial = (n) => {
  const two = n === 2;
  return [
    {
      art: pic('taco', { cls: 'corner', on: tile('cat', 'p0') }) + pic('goat', { cls: 'corner', on: tile('dog', 'p1') }) + pic('pizza'),
      title: 'Pick your survivor',
      text: 'There are ten things on the board. Take turns picking one each. Once something’s picked, nobody else can have it.',
    },
    {
      art: pic('taco', { cls: 'corner', on: tile('cat', 'p0') }) + pic('goat', { cls: 'corner faded', on: tile('dog', 'p1') }) + pic('pizza', { cls: 'faded' }),
      title: 'Here come the knockouts!',
      text: `After a 1, 2, 3, three things get knocked out at random. ${two ? 'If only your pick goes, the other player wins the round.' : 'If your pick goes, you’re out for the round.'}`,
    },
    {
      art: pic('cheese') + pic('dog') + pic('bacon'),
      title: 'Bonus rounds',
      text: two
        ? 'Both safe, or both out? Play a bonus round with just five things, and two get knocked out. Keep going until somebody wins.'
        : 'The survivors go again on a smaller board, where two get knocked out. Keep going until one player is left: they win the round. If everyone goes out together, everyone comes back.',
    },
    {
      art: ['cat', 'dog', 'rabbit'].slice(0, two ? 2 : 3).map((icon, i) => tile(icon, `who p${i} ${i ? 'lost' : ''}`)).join(''),
      title: 'Win the game',
      text: `Play three rounds. Whoever wins the most is the winner.${two ? '' : ' If it’s tied, the tied players play one more.'} It’s all luck!`,
    },
  ];
};
