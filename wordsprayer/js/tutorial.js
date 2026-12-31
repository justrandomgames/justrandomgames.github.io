// The how-to-play steps, for `n` players.
import { tile } from '../../js/shared/ui.js';
import { monster, tube } from './monster.js';

export const tutorial = (n) => [
  {
    art: monster(8),
    title: 'The monster drinks',
    text: 'On your turn, a big orange monster drinks one eighth of a test tube of water.',
  },
  {
    art: `<div class="options sample"><span class="option">I married a sandwich</span><span class="option said">Free the pickles</span><span class="option">The goat knows</span></div>`,
    title: 'What did it say?',
    text: 'Pick one of three. It didn’t really say anything, so just guess! If you’re right, you get 1 point.',
  },
  {
    art: tube(8) + tube(5) + tube(2) + tube(0),
    title: 'You have 30 seconds',
    text: 'Right or wrong, it drinks the next eighth, until the tube is empty or time runs out. But watch out! It can spray the water early, and then your turn is over.',
  },
  {
    art: ['cat', 'dog', 'rabbit'].slice(0, n === 2 ? 2 : 3).map((icon, i) => tile(icon, `who p${i} ${i ? 'lost' : ''}`)).join(''),
    title: 'Most points wins',
    text: 'If it’s a tie, the monster takes one more drink. The tied players each pick a different answer, and whoever is right wins.',
  },
];
