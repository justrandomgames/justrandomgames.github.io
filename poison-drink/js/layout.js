// Scene layout, portrait only: canopy on top, the bar with its drinks in the middle, the pool at the
// bottom. Up to twelve drinks stand in even rows; the bigger bars have shorter rows at the back and
// front, so the drinks follow the round bar top. On short screens the canopy and the pool give up
// height before the drinks do. `sceneLayout` is pure so it can be tested; `fitScene` applies it.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Drinks in each row, back row first, and the space between two drinks (centre to centre) as a
// share of the bar's width.
const BARS = {
  6: { rows: [3, 3], spacing: 0.31 },
  12: { rows: [4, 4, 4], spacing: 0.235 },
  18: { rows: [4, 5, 5, 4], spacing: 0.19 },
  24: { rows: [4, 5, 6, 5, 4], spacing: 0.16 },
  30: { rows: [4, 5, 6, 6, 5, 4], spacing: 0.16 },
};

const CANOPY_ASPECT = 3.2; // the canopy art's width / height, before cropping
const BACK_SCALE = 0.9; // the back row sits further away, so it's drawn a little smaller
const ROW_STEP = 0.92; // each row overlaps the one behind it by a sliver
export const MAX_DRINK = 150;
// The drink art is a square with margins: at least 10% at each side (the widest glass is 79% of the
// picture). Neighbouring drinks may overlap margin on margin, so a drink is wider than the space
// between two drinks. Only part of each picture takes taps (`hit`), and those parts never overlap:
// the glass itself, or on the bigger bars, where drinks are small, all the space that drink has.
const PITCH = 0.86; // that space, as a share of a drink's size
const HIT = { top: 0.06, side: 0.08, bottom: 0.04 };

/**
 * Sizes and positions for `count` drinks in a scene `width` x `height` CSS pixels.
 * Returns the drink size, the three zone heights, and each slot's box (left, top, size, row) inside
 * the bar zone, with its tap area (`hit`, relative to the box). Slots are numbered row by row, back row first.
 */
export function sceneLayout(width, height, count = 6) {
  const { rows, spacing } = BARS[count];
  const crowded = count > 12;
  const minCanopy = crowded ? 30 : 44;
  const minPool = crowded ? 48 : 56;
  const barW = Math.min(width - 16, 440);
  // As big as a row allows, and small enough that the canopy and pool keep their minimums.
  const byWidth = (barW * spacing) / PITCH;
  const byHeight = (height - minCanopy - minPool) / (rows.length * ROW_STEP + (rows.length === 2 ? 0.46 : 0.44));
  const drink = Math.floor(clamp(Math.min(byWidth, byHeight), 40, MAX_DRINK));

  const back = Math.round(drink * BACK_SCALE);
  const backBase = back + 4; // bottom edge of the back row
  const step = Math.round(drink * ROW_STEP);
  const frontBase = backBase + step * (rows.length - 1);
  // The bar top (an ellipse) spans from a little above the back row's base to below the front row's.
  const ellipseTop = backBase - Math.round(drink * 0.42);
  const ellipseH = frontBase + Math.round(drink * 0.32) - ellipseTop;
  const barH = ellipseTop + ellipseH;

  const slots = [];
  rows.forEach((cols, row) => {
    const near = row / (rows.length - 1); // 0 at the back, 1 at the front
    const size = Math.round(drink * (BACK_SCALE + (1 - BACK_SCALE) * near));
    const base = backBase + step * row;
    const gap = spacing * barW * (0.9 + 0.1 * near);
    const hit = crowded
      ? { left: (size - gap) / 2, top: size - step, width: gap, height: step }
      : { left: size * HIT.side, top: size * HIT.top, width: size * (1 - 2 * HIT.side), height: size * (1 - HIT.top - HIT.bottom) };
    for (let col = 0; col < cols; col++) {
      // Back rows spread a little less than the front row, for perspective.
      const cx = width / 2 + (col - (cols - 1) / 2) * gap;
      slots.push({ left: Math.round(cx - size / 2), top: base - size, size, row, hit });
    }
  });

  const rest = Math.max(0, height - barH);
  const canopy = Math.round(clamp(rest * 0.38, minCanopy, width / CANOPY_ASPECT));
  const pool = Math.max(rest - canopy, 0);
  return {
    drink, canopy, bar: barH, pool, slots,
    ellipse: { left: Math.round((width - barW) / 2), top: ellipseTop, width: Math.round(barW), height: ellipseH },
  };
}

/** Measure the scene element, lay it out, and set CSS variables and slot positions. */
export function fitScene(scene, count) {
  const { width, height } = scene.getBoundingClientRect();
  const L = sceneLayout(width, height, count);
  const s = scene.style;
  s.setProperty('--drink', `${L.drink}px`);
  s.setProperty('--canopy-h', `${L.canopy}px`);
  s.setProperty('--bar-h', `${L.bar}px`);
  s.setProperty('--pool-h', `${L.pool}px`);
  s.setProperty('--ellipse-l', `${L.ellipse.left}px`);
  s.setProperty('--ellipse-t', `${L.ellipse.top}px`);
  s.setProperty('--ellipse-w', `${L.ellipse.width}px`);
  s.setProperty('--ellipse-h', `${L.ellipse.height}px`);
  return L;
}
