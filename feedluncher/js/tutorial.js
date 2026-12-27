// The how-to-play steps, for `n` players.
import { tile } from '../../js/shared/ui.js';
import { sphere, bubble } from './sphere.js';

export const tutorial = (n) => [
  {
    art: `<div class="howto">${bubble('azzip')}${sphere()}</div>`,
    title: 'Read it backwards',
    text: 'You each have a sphere to feed, one player at a time. It texts you a lunch order, but backwards. “azzip” is pizza!',
  },
  {
    art: '<div class="howto-type"><span class="howto-box">pizza</span><span class="howto-go">Launch</span></div>',
    title: 'Type it and launch',
    text: 'Type the lunch forwards and tap Launch before the 15 seconds run out. You get one try. Right is 1 point. Capitals and spaces don’t matter.',
  },
  {
    art: `<div class="howto">${bubble('lluf m’I')}${sphere('full')}</div>`,
    title: 'Keep going until it’s full',
    text: 'Every lunch fills your sphere, right or wrong. Nobody knows how hungry it is until it says it’s full. Then your turn is over.',
  },
  {
    art: ['cat', 'dog', 'rabbit'].slice(0, n === 2 ? 2 : 3).map((icon, i) => tile(icon, `who p${i} ${i ? 'lost' : ''}`)).join(''),
    title: 'Most points wins',
    text: 'Whoever gets the most right wins. If it’s tied, the tied players get one last order each, and the fastest right answer wins.',
  },
];
