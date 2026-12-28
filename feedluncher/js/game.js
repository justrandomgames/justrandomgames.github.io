// Feed Luncher's rules. Pure functions: no DOM, timers or storage, and the random function is passed in.
//
// It's all luck. Every player has a sphere with a secret hunger. In seat order, each feeds theirs one
// lunch at a time until it's full. For each lunch the sphere secretly wants one of three foods, and the
// player launches a guess. Most right guesses wins. Players tied for the most play a bonus round.
//
// Stages: title -> ready -> feeding -> full -> ready (next player) ... -> finished
//                                       full -> bonusReady -> bonus -> finished

import { MIN_PLAYERS, MAX_PLAYERS, randInt, shuffle } from '../../js/shared/match.js';
import { LUNCHES } from './lunches.js';

export const HUNGER = [6, 7, 8, 9, 10];
export const CHOICES = 3; // foods to guess from

export const backwards = (text) => [...text].reverse().join('');

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Different for everyone, until there are more players than numbers. */
function rollHunger(rng, n) {
  const extra = range(Math.max(0, n - HUNGER.length)).map(() => HUNGER[randInt(rng, HUNGER.length)]);
  return shuffle([...shuffle(HUNGER, rng).slice(0, n), ...extra], rng);
}

/** Some foods, and the one the sphere secretly wants. */
const order = (rng, foods) => ({ foods, wants: foods[randInt(rng, foods.length)] });

/** One player's orders. No food is offered twice in a turn. */
function deal(rng, hunger) {
  const foods = shuffle(LUNCHES, rng);
  return range(hunger).map((k) => order(rng, foods.slice(k * CHOICES, (k + 1) * CHOICES)));
}

export function newMatch(rng, players) {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  const hunger = rollHunger(rng, n);
  return {
    players, // [{ name, icon }]
    hunger,
    orders: hunger.map((h) => deal(rng, h)), // each seat's [{ foods, wants }], first to last
    launched: players.map(() => []), // the foods each seat has launched, one for each order so far
    seat: 0,
    bonus: null, // { seats, foods, wants, picks }. picks: a different food for each of the seats
    stage: 'title',
    winner: null,
  };
}

/** Whether each of a seat's guesses so far was right. */
export const guesses = (match, seat) => match.launched[seat].map((food, k) => food === match.orders[seat][k].wants);
export const points = (match) => match.players.map((_, s) => guesses(match, s).filter(Boolean).length);

/** The seats with the most points. */
export function leaders(match) {
  const score = points(match);
  const top = Math.max(...score);
  return range(score.length).filter((s) => score[s] === top);
}

/** Whose go it is. */
export const activeSeat = (match) => (match.stage === 'bonus' ? match.bonus.seats[match.bonus.picks.length] : match.seat);

/** The foods to choose from, and the one that's wanted. */
export const currentOrder = (match) => (match.stage === 'bonus' ? match.bonus : match.orders[match.seat][match.launched[match.seat].length]);

export const play = (match) => (match.stage === 'title' ? { ...match, stage: 'ready' } : match);

export function startFeeding(match) {
  if (match.stage === 'ready') return { ...match, stage: 'feeding' };
  if (match.stage === 'bonusReady') return { ...match, stage: 'bonus' };
  return match;
}

/** The player's guess. Right or wrong, the sphere eats it. */
export function launch(match, food) {
  if (match.stage !== 'feeding' || !currentOrder(match).foods.includes(food)) throw new Error('That food isn’t on offer');
  const launched = match.launched.map((list, s) => (s === match.seat ? [...list, food] : list));
  const full = launched[match.seat].length === match.hunger[match.seat];
  return { ...match, launched, stage: full ? 'full' : 'feeding' };
}

/**
 * After a full sphere: the next player, the end, or a bonus round if the lead is tied. A bonus round has
 * a food for each tied player and only one is wanted, so it always has a winner and everyone's chance is equal.
 */
export function next(match, rng) {
  if (match.stage !== 'full') return match;
  if (match.seat < match.players.length - 1) return { ...match, seat: match.seat + 1, stage: 'ready' };
  const seats = leaders(match);
  if (seats.length === 1) return { ...match, stage: 'finished', winner: seats[0] };
  return { ...match, stage: 'bonusReady', bonus: { seats, ...order(rng, shuffle(LUNCHES, rng).slice(0, seats.length)), picks: [] } };
}

/** A tied player picks a food nobody else has. The last pick decides the game. */
export function pick(match, food) {
  const { bonus } = match;
  if (match.stage !== 'bonus' || !bonus.foods.includes(food) || bonus.picks.includes(food)) throw new Error('That food isn’t free');
  const picks = [...bonus.picks, food];
  const picked = { ...match, bonus: { ...bonus, picks } };
  if (picks.length < bonus.seats.length) return picked;
  return { ...picked, stage: 'finished', winner: bonus.seats[picks.indexOf(bonus.wants)] };
}

// ---- Saved games ----

const STAGES = ['title', 'ready', 'feeding', 'full', 'bonusReady', 'bonus', 'finished'];
const ALL = new Set(LUNCHES);

const orderOk = (o, size) => o?.foods?.length === size && o.foods.every((f) => ALL.has(f)) && o.foods.includes(o.wants);

function bonusOk({ stage, bonus: b }) {
  if (!b || !(b.seats?.length >= 2) || !orderOk(b, b.seats.length) || !b.picks?.every((f) => b.foods.includes(f))) return false;
  return stage === 'finished' ? b.picks.length === b.seats.length : b.picks.length < b.seats.length;
}

export function matchOk(m) {
  const n = m?.players?.length;
  if (!(n >= MIN_PLAYERS && n <= MAX_PLAYERS) || !STAGES.includes(m.stage) || !(m.seat >= 0 && m.seat < n)) return false;
  if (m.hunger?.length !== n || m.orders?.length !== n || m.launched?.length !== n) return false;
  const turnsDone = ['bonusReady', 'bonus', 'finished'].includes(m.stage);
  const turnsOk = m.hunger.every((h, s) => {
    if (!HUNGER.includes(h) || m.orders[s].length !== h || !m.orders[s].every((o) => orderOk(o, CHOICES))) return false;
    const had = m.launched[s].length;
    if (turnsDone || s < m.seat || (s === m.seat && m.stage === 'full')) return had === h;
    return s === m.seat && m.stage === 'feeding' ? had < h : had === 0;
  });
  if (!turnsOk || ((m.bonus || m.stage.startsWith('bonus')) && !bonusOk(m))) return false;
  return m.stage !== 'finished' || (Number.isInteger(m.winner) && m.winner >= 0 && m.winner < n);
}
