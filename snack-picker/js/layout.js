// Board layout: 3 × 7 in portrait, 7 × 3 in landscape.
//
// Snack positions are stored in portrait order (index = row * 3 + col). When the phone turns, the
// board turns with it, so every snack stays at the same physical spot on the phone's glass.
// The snack by the camera stays by the camera, and position memory survives the rotation.

export const PORTRAIT_COLS = 3;
export const PORTRAIT_ROWS = 7;

/** 'portrait', 'ccw' (phone turned left, top of phone on the left) or 'cw' (turned right). */
export function currentSide() {
  const landscape = window.matchMedia('(orientation: landscape)').matches;
  if (!landscape) return 'portrait';
  let angle = window.screen?.orientation?.angle;
  if (typeof angle !== 'number') angle = typeof window.orientation === 'number' ? window.orientation : 90;
  angle = ((angle % 360) + 360) % 360;
  return angle === 270 ? 'cw' : 'ccw';
}

/** Zero-based grid row/column for a snack on the given side. */
export function cellPosition(index, side) {
  const r = Math.floor(index / PORTRAIT_COLS);
  const c = index % PORTRAIT_COLS;
  if (side === 'ccw') return { row: PORTRAIT_COLS - 1 - c, col: r }; // phone top → screen left
  if (side === 'cw') return { row: c, col: PORTRAIT_ROWS - 1 - r }; // phone top → screen right
  return { row: r, col: c };
}

/** The handle sits on the phone's bottom edge, wherever that ends up on screen. */
export const handleSide = (side) => ({ portrait: 'bottom', ccw: 'right', cw: 'left' })[side];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Fit the board into its area. Sets CSS variables for grid, cell and art sizes. */
export function fitBoard(board, area, side) {
  const portrait = side === 'portrait';
  const cols = portrait ? PORTRAIT_COLS : PORTRAIT_ROWS;
  const rows = portrait ? PORTRAIT_ROWS : PORTRAIT_COLS;
  const { width, height } = area.getBoundingClientRect();
  const handle = 26;
  const gap = 4;
  const pad = clamp(Math.min(width, height) * 0.03, 8, 16);
  const availW = width - pad * 2 - (portrait ? 0 : handle) - 4;
  const availH = height - pad * 2 - (portrait ? handle : 0) - 4;
  let cw = (availW - gap * (cols - 1)) / cols;
  let ch = (availH - gap * (rows - 1)) / rows;
  cw = Math.floor(Math.min(cw, ch * 2.2, 150));
  ch = Math.floor(Math.min(ch, cw * 1.25, 140));
  const art = Math.floor(Math.min(cw, ch) * 0.94);

  const s = board.style;
  s.setProperty('--cols', cols);
  s.setProperty('--rows', rows);
  s.setProperty('--cw', `${cw}px`);
  s.setProperty('--ch', `${ch}px`);
  s.setProperty('--gap', `${gap}px`);
  s.setProperty('--pad', `${pad}px`);
  s.setProperty('--art', `${art}px`);
  s.setProperty('--handle', `${handle}px`);
  board.dataset.orient = portrait ? 'portrait' : 'landscape';
  board.dataset.handle = handleSide(side);
}
