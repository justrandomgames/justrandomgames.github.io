// Poison Drink rules, for 2-6 players. Pure functions over plain objects: no DOM, no timers, no storage.
//
// The sea monster poisons one drink fewer than there are players. Take turns sipping: sip a poisoned
// drink and you're out. The last one standing wins the round.

import { nextSeat, shuffle, randInt, newTable, award, alive, tableOk } from '../../js/shared/match.js';

export { alive };

export const DRINKS = [
  'pineapple', 'lime', 'pink', 'blue', 'coconut', 'sunset',
  'watermelon', 'strawberry', 'rainbow', 'tea', 'cream', 'orange',
  'lemonade', 'donut', 'boba', 'fishbowl', 'cotton', 'dragonfruit',
  'peach', 'float', 'shell', 'ginger', 'starry', 'bamboo',
  'hibiscus', 'milk', 'cactus', 'popsicle', 'matcha', 'swirl',
];

export const poisonCount = (players) => players - 1;

/** Six drinks for every poisoned one: 6, 12, 18, 24 or 30 on the bar for 2-6 players. */
export const barSize = (players) => 6 * poisonCount(players);

/** How many swaps the decorative shuffle animates: more on a bigger bar. */
export const swapCount = (players) => 2 + 2 * players;

/**
 * Which drinks are on the bar: all different, and any of the 30. The ones in `last` (the round
 * before) only come back when there aren't enough others, so the bar keeps changing.
 */
export function pickDrinks(rng, count, last = []) {
  const fresh = shuffle(DRINKS.filter((d) => !last.includes(d)), rng);
  return shuffle([...fresh, ...shuffle(last, rng)].slice(0, count), rng);
}

/** A list of `count` swaps of two different positions, for the shuffle animation. */
export function makeSwaps(rng, size, count) {
  return Array.from({ length: count }, () => {
    const a = randInt(rng, size);
    const b = (a + 1 + randInt(rng, size - 1)) % size; // any position except a
    return [a, b];
  });
}

/** The order you get by doing the swaps one after another. */
export function applySwaps(items, swaps) {
  const a = [...items];
  for (const [i, j] of swaps) [a[i], a[j]] = [a[j], a[i]];
  return a;
}

/**
 * The shuffle is only decoration: the poisoned positions are picked on their own, uniformly, so
 * watching the shuffle tells you nothing.
 */
export function newRound(rng, seats, starter, last = []) {
  const size = barSize(seats.length);
  const from = pickDrinks(rng, size, last);
  const swaps = makeSwaps(rng, size, swapCount(seats.length));
  return {
    seats: [...seats],
    out: [], // seats poisoned this round, in order
    from, // order before the shuffle, for the animation
    drinks: applySwaps(from, swaps), // drink id at each position after the shuffle
    poisons: shuffle(from.map((_, i) => i), rng).slice(0, poisonCount(seats.length)), // positions; never shown before they're sipped
    sipped: from.map(() => null), // who sipped each position (seat), or null
    starter,
    turn: starter,
    shuffle: swaps,
    phase: 'poisoning', // poisoning (the sea monster's animation) -> sipping -> over
    winner: null,
  };
}

/** The sea monster's animation has finished (or was skipped on resume): sipping starts. */
export function startSipping(round) {
  if (round.phase !== 'poisoning') return round;
  return { ...round, phase: 'sipping' };
}

export const drinksLeft = (round) => round.sipped.filter((s) => s === null).length;
export const poisonsLeft = (round) => round.poisons.filter((p) => round.sipped[p] === null).length;

/**
 * The current player sips the drink at `position`. Outcomes: 'safe' (the turn passes), 'already'
 * (someone already sipped it: nothing changes, same player goes again), 'poisoned' (the sipper is
 * out, and round.phase is 'over' if only one player is left).
 */
export function sip(round, position) {
  if (round.phase !== 'sipping') throw new Error('Not sipping');
  if (!Number.isInteger(position) || position < 0 || position >= round.drinks.length) throw new Error('No drink there');
  if (round.sipped[position] !== null) return { round, outcome: 'already' };
  const p = round.turn;
  const next = { ...round, sipped: round.sipped.map((s, i) => (i === position ? p : s)) };
  if (!round.poisons.includes(position)) {
    return { round: { ...next, turn: nextSeat(alive(round), p) }, outcome: 'safe' };
  }
  next.out = [...round.out, p];
  const left = alive(next);
  if (left.length === 1) return { round: { ...next, phase: 'over', winner: left[0] }, outcome: 'poisoned' };
  return { round: { ...next, turn: nextSeat(left, p) }, outcome: 'poisoned' };
}

// ---- Match: the first sipper is random, then moves round the table each round. ----

/** `last` is the drinks from the game before, if there was one. */
export function newMatch(rng, players, last = []) {
  const table = newTable(players);
  return { ...table, round: newRound(rng, table.playing, randInt(rng, players.length), last) };
}

/** Call once a round is over: scores it, then starts the next round or finishes the match. */
export function recordRound(match, rng) {
  const { round } = match;
  if (match.stage !== 'rounds' || round.phase !== 'over') throw new Error('Round not over');
  const next = award(match, round.winner);
  if (next.stage === 'finished') return next;
  return { ...next, round: newRound(rng, next.playing, nextSeat(next.playing, round.starter), round.drinks) };
}

export function matchOk(match) {
  const r = match?.round;
  const n = r?.drinks?.length;
  return tableOk(match) && Array.isArray(r?.seats) && Array.isArray(r.out) && n === barSize(r.seats.length)
    && r.drinks.every((d) => DRINKS.includes(d)) && r.from?.length === n && r.sipped?.length === n
    && r.poisons?.length === poisonCount(r.seats.length)
    && ['poisoning', 'sipping', 'over'].includes(r.phase) && ['rounds', 'finished'].includes(match.stage);
}
