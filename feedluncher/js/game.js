// Feed Luncher's rules. Pure functions: no DOM, timers or storage, and the random function is passed in.
//
// Every player has a sphere with a secret hunger. In seat order, each feeds theirs one lunch at a time
// until it's full. Most right answers wins. Players tied for the most play a bonus round.
//
// Stages: title -> ready -> feeding -> full -> ready (next player) ... -> finished
//                                       full -> bonusReady -> bonus -> bonusReady ... -> finished

import { MIN_PLAYERS, MAX_PLAYERS, randInt, shuffle } from '../../js/shared/match.js';
import { LUNCHES } from './lunches.js';

export const HUNGER = [6, 7, 8, 9, 10];
export const CLOCK = 15_000; // for each order
const PER_LEVEL = 3; // orders 1-3 are short, 4-6 medium, the rest long

export const backwards = (text) => [...text].reverse().join('');
export const letters = (lunch) => lunch.replace(/ /g, '').length;

/** What was typed, ignoring capitals and spaces, and the full stop an iPhone adds after two spaces. */
export const clean = (text) => text.toLowerCase().replace(/[\s.]/g, '');
export const isRight = (typed, lunch) => clean(typed) === clean(lunch);

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Different for everyone, until there are more players than numbers. */
export function rollHunger(rng, n) {
  const extra = range(Math.max(0, n - HUNGER.length)).map(() => HUNGER[randInt(rng, HUNGER.length)]);
  return shuffle([...shuffle(HUNGER, rng).slice(0, n), ...extra], rng);
}

/** Long lunches in groups with the same number of letters, keeping the groups with at least `size`. */
function longGroups(lunches, size) {
  const groups = new Map();
  for (const l of lunches) groups.set(letters(l), [...(groups.get(letters(l)) ?? []), l]);
  return [...groups.values()].filter((g) => g.length >= size);
}
const pickGroup = (rng, groups, size) => shuffle(groups[randInt(rng, groups.length)], rng).slice(0, size);

/** Everyone's orders, with no repeats, leaving enough long lunches over for a bonus round. */
function deal(rng, hunger) {
  const n = hunger.length;
  const spare = pickGroup(rng, longGroups(LUNCHES.long, n), n);
  const short = shuffle(LUNCHES.short, rng);
  const medium = shuffle(LUNCHES.medium, rng);
  const long = shuffle(LUNCHES.long.filter((l) => !spare.includes(l)), rng);
  return hunger.map((h) => [...short.splice(0, PER_LEVEL), ...medium.splice(0, PER_LEVEL), ...long.splice(0, h - 2 * PER_LEVEL)]);
}

export function newMatch(rng, players) {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  const hunger = rollHunger(rng, n);
  return {
    players, // [{ name, icon }]
    hunger,
    orders: deal(rng, hunger), // each seat's lunches, first to last
    answers: players.map(() => []), // each seat's [{ said, right }]. `said` is null when time ran out
    seat: 0,
    clock: CLOCK, // time left on the current order
    bonus: null, // { seats, orders, answers: [{ said, right, ms }], past, again }
    stage: 'title',
    winner: null,
  };
}

export const points = (match) => match.answers.map((list) => list.filter((a) => a.right).length);

/** The seats with the most points. */
export function leaders(match) {
  const score = points(match);
  const top = Math.max(...score);
  return range(score.length).filter((s) => score[s] === top);
}

export const inBonus = (match) => match.stage === 'bonus' || match.stage === 'bonusReady';

/** Whose go it is. */
export const activeSeat = (match) => (inBonus(match) ? match.bonus.seats[match.bonus.answers.length] : match.seat);

/** The lunch being ordered. */
export const currentLunch = (match) => (inBonus(match)
  ? match.bonus.orders[match.bonus.answers.length]
  : match.orders[match.seat][match.answers[match.seat].length]);

/** The fastest right answer so far in this bonus round, in ms, or null. */
export function timeToBeat(match) {
  const right = match.bonus.answers.filter((a) => a.right).map((a) => a.ms);
  return right.length ? Math.min(...right) : null;
}

export const play = (match) => (match.stage === 'title' ? { ...match, stage: 'ready' } : match);

/** The player tapped Start: their first order is on its way. */
export function startFeeding(match) {
  if (match.stage === 'ready') return { ...match, stage: 'feeding', clock: CLOCK };
  if (match.stage === 'bonusReady') return { ...match, stage: 'bonus', clock: CLOCK };
  return match;
}

/** One try at the current order. `typed` is null when time ran out. Right or wrong, the lunch is eaten. */
export function answer(match, typed, rng) {
  const right = typed !== null && isRight(typed, currentLunch(match));
  if (match.stage === 'bonus') return answerBonus(match, { said: typed, right, ms: CLOCK - match.clock }, rng);
  if (match.stage !== 'feeding') throw new Error('Nothing was ordered');
  const answers = match.answers.map((list, s) => (s === match.seat ? [...list, { said: typed, right }] : list));
  const full = answers[match.seat].length === match.hunger[match.seat];
  return { ...match, answers, clock: CLOCK, stage: full ? 'full' : 'feeding' };
}

/** After a full sphere: the next player, a bonus round if the lead is tied, or the end. */
export function next(match, rng) {
  if (match.stage !== 'full') return match;
  if (match.seat < match.players.length - 1) return { ...match, seat: match.seat + 1, stage: 'ready' };
  const top = leaders(match);
  return top.length === 1 ? { ...match, stage: 'finished', winner: top[0] } : startBonus(match, top, rng);
}

// ---- Bonus round ----

function startBonus(match, seats, rng) {
  const past = match.bonus ? [...match.bonus.past, ...match.bonus.orders] : [];
  const used = new Set([...match.orders.flat(), ...past]);
  const last = match.bonus?.orders ?? [];
  const size = seats.length;
  // Lunches nobody has had yet. The deal leaves enough for the first bonus round. If several go by with
  // no winner they can run out, and then it's anything that wasn't in the round just played.
  const pools = [LUNCHES.long.filter((l) => !used.has(l)), LUNCHES.long.filter((l) => !last.includes(l)), LUNCHES.long];
  const groups = pools.map((p) => longGroups(p, size)).find((g) => g.length);
  return {
    ...match,
    stage: 'bonusReady',
    clock: CLOCK,
    bonus: { seats, orders: pickGroup(rng, groups, size), answers: [], past, again: match.bonus !== null },
  };
}

function answerBonus(match, result, rng) {
  const bonus = { ...match.bonus, answers: [...match.bonus.answers, result] };
  const played = { ...match, bonus, clock: CLOCK, stage: 'bonusReady' };
  if (bonus.answers.length < bonus.seats.length) return played;
  const best = timeToBeat(played);
  if (best === null) return startBonus(played, bonus.seats, rng);
  const fastest = bonus.seats.filter((_, i) => bonus.answers[i].right && bonus.answers[i].ms === best);
  return fastest.length === 1 ? { ...played, stage: 'finished', winner: fastest[0] } : startBonus(played, fastest, rng);
}

// ---- Saved games ----

const STAGES = ['title', 'ready', 'feeding', 'full', 'bonusReady', 'bonus', 'finished'];
const LONG = new Set(LUNCHES.long);
const ALL = new Set(Object.values(LUNCHES).flat());

export function matchOk(m) {
  const n = m?.players?.length;
  if (!(n >= MIN_PLAYERS && n <= MAX_PLAYERS) || !STAGES.includes(m.stage)) return false;
  if (!(m.seat >= 0 && m.seat < n) || !(m.clock > 0 && m.clock <= CLOCK)) return false;
  if (m.hunger?.length !== n || m.orders?.length !== n || m.answers?.length !== n) return false;
  const turnsOk = m.hunger.every((h, s) => {
    if (!HUNGER.includes(h) || m.orders[s].length !== h || !m.orders[s].every((l) => ALL.has(l))) return false;
    const had = m.answers[s].length;
    if (s < m.seat || inBonus(m) || m.stage === 'finished') return had === h;
    if (s > m.seat) return had === 0;
    return m.stage === 'full' ? had === h : m.stage === 'feeding' ? had < h : had === 0;
  });
  if (!turnsOk) return false;
  if (inBonus(m)) {
    const b = m.bonus;
    if (!b || !(b.seats?.length >= 2) || b.orders?.length !== b.seats.length || !b.orders.every((l) => LONG.has(l))) return false;
    return Array.isArray(b.past) && b.answers.length < b.seats.length;
  }
  return m.stage !== 'finished' || (Number.isInteger(m.winner) && m.winner >= 0 && m.winner < n);
}
