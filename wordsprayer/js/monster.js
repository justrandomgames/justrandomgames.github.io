// The monster and its test tube. Everything is measured in em, where 1em is the monster's height
// (set in game.css), so the same numbers work on every screen.
import { reducedMotion, speed, ended } from '../../js/shared/ui.js';
import { EIGHTHS } from './game.js';

export const MONSTER = 'art/orange-monster.webp';

const TILT = 72; // degrees, when it drinks
const TO_MOUTH = `translate(-0.42em, -0.03em) rotate(${-TILT}deg)`; // the rim, from where it stands to the mouth

/** The water's top edge, down from the rim. */
const surface = (eighths) => `${(1 - eighths / EIGHTHS) * 100}%`;

export const tube = (eighths) => `<span class="tube"><span class="water" style="top: ${surface(eighths)}"></span></span>`;

/** The monster beside a tube with this many eighths of water. */
export const monster = (eighths) => `
  <div class="duo" aria-hidden="true">
    <img class="monster" src="${MONSTER}" alt="" draggable="false">
    ${tube(eighths)}
  </div>`;

function animate(el, frames, ms, { delay = 0, ...options } = {}) {
  const duration = speed(ms);
  return ended(el.animate(frames, { duration, delay, ...options }), duration + delay);
}

/** It lifts the tube, drinks one eighth, and puts it back. */
export async function drink(duo, eighths) {
  const [body, glass, water] = ['.monster', '.tube', '.water'].map((s) => duo.querySelector(s));
  const tip = (from, to, ms) => Promise.all([
    animate(glass, [{ transform: from ? TO_MOUTH : 'none' }, { transform: to ? TO_MOUTH : 'none' }], ms, { easing: 'ease-in-out', fill: 'forwards' }),
    // The water turns the other way, so its surface stays level.
    animate(water, [{ transform: `rotate(${from ? TILT : 0}deg)` }, { transform: `rotate(${to ? TILT : 0}deg)` }], ms, { easing: 'ease-in-out', fill: 'forwards' }),
  ]);
  await tip(false, true, 280);
  water.style.top = surface(eighths - 1);
  await Promise.all([
    animate(water, [{ top: surface(eighths) }, { top: surface(eighths - 1) }], 400),
    animate(body, [{ transform: 'none' }, { transform: 'scale(1.03, 0.97)' }, { transform: 'none' }, { transform: 'scale(1.03, 0.97)' }, { transform: 'none' }], 400),
  ]);
  await tip(true, false, 240);
}

/** It puffs up, then sprays water at you. */
export async function spray(duo) {
  const body = duo.querySelector('.monster');
  await animate(body, [{ transform: 'none' }, { transform: 'scale(1.1, 1.04)' }], 420, { easing: 'ease-out' });
  const drops = Array.from({ length: reducedMotion() ? 10 : 44 }, () => {
    const el = document.createElement('i');
    el.className = 'drop';
    duo.append(el);
    const angle = Math.random() * Math.PI * 2;
    const far = 0.2 + Math.random() * 0.75;
    const x = Math.cos(angle) * far;
    const y = Math.sin(angle) * far * 0.7;
    const size = 0.6 + Math.random() * 2;
    return animate(el, [
      { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${x * 0.8}em, ${y - 0.12}em) scale(${size * 0.8})`, opacity: 1, offset: 0.55 },
      { transform: `translate(-50%, -50%) translate(${x}em, ${y + 0.3}em) scale(${size})`, opacity: 0 },
    ], 650 + Math.random() * 450, { delay: speed(Math.random() * 260), fill: 'both' }).then(() => el.remove());
  });
  await Promise.all([
    ...drops,
    animate(body, [{ transform: 'scale(1.1, 1.04)' }, { transform: 'scale(0.95, 1.02) rotate(-1.5deg)' }, { transform: 'scale(0.97, 1) rotate(1.5deg)' }, { transform: 'none' }], 700),
  ]);
}
