// The how-to-play steps, for `n` players.
import { tile } from '../../js/shared/ui.js';
import { sphere, bubble, food } from './sphere.js';

export const tutorial = (n) => [
  {
    art: `<div class="howto">${bubble('yrgnuh m’I')}${sphere()}</div>`,
    title: 'Your sphere is hungry',
    text: 'You each have a sphere to feed, one player at a time. It wants one of three foods, but it won’t say which.',
  },
  {
    art: ['taco', 'pizza', 'kiwi'].map((f) => `<span class="choice ${f === 'pizza' ? 'wanted' : ''}">${food(f)}</span>`).join(''),
    title: 'Launch your guess',
    text: 'Tap a food to launch it into the sphere. Then it texts what it wanted, backwards. “azzip” is pizza! Guess right and you get 1 point.',
  },
  {
    art: `<div class="howto">${bubble('lluf m’I')}${sphere('full')}</div>`,
    title: 'Keep going until it’s full',
    text: 'Every lunch fills your sphere, right or wrong. Nobody knows how hungry it is until it says it’s full. Then your turn is over.',
  },
  {
    art: ['cat', 'dog', 'rabbit'].slice(0, n === 2 ? 2 : 3).map((icon, i) => tile(icon, `who p${i} ${i ? 'lost' : ''}`)).join(''),
    title: 'Most points wins',
    text: 'If it’s a tie, the tied players each pick a different food for one last sphere. It only wants one of them, and whoever picked it wins.',
  },
];
