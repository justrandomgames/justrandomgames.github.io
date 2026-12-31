// Word Sprayer's rules. Pure functions: no DOM, timers or storage, and the random function is passed in.
//
// It's all luck. In seat order, each player gets 30 seconds with the monster. It drinks an eighth of a
// test tube of water, and the player guesses which of three things it said. It never says anything, so
// the right answer is random. Right or wrong, it drinks the next eighth. The turn ends when the tube is
// empty, time is up, or the monster sprays early, which it can do after any drink but the first. Most
// right guesses wins. Players tied for the most play a bonus drink.
//
// Stages: ready -> drinking -> done -> ready (next player) ... -> finished
//                              done -> bonusReady -> bonus -> finished

import { MIN_PLAYERS, MAX_PLAYERS, randInt, shuffle } from '../../js/shared/match.js';
import { SAYINGS } from './sayings.js';

export const EIGHTHS = 8;
export const CHOICES = 3;
export const TURN_MS = 30_000;
export const SPRAY_CHANCE = 1 / 8; // after each drink but the first

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Some things it might have said, and the one it "said". */
const question = (rng, options) => ({ options, said: options[randInt(rng, options.length)] });

/** One player's questions. Nothing is offered twice in a turn. */
function deal(rng) {
  const sayings = shuffle(SAYINGS, rng);
  return range(EIGHTHS).map((k) => question(rng, sayings.slice(k * CHOICES, (k + 1) * CHOICES)));
}

/** How many guesses a player gets before the monster sprays. All of them, if it never sprays early. */
function guessesAllowed(rng) {
  let n = 1;
  while (n < EIGHTHS && rng() >= SPRAY_CHANCE) n += 1;
  return n;
}

export function newMatch(rng, players) {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  return {
    players, // [{ name, icon }]
    questions: players.map(() => deal(rng)), // each seat's [{ options, said }], one for each eighth
    allowed: players.map(() => guessesAllowed(rng)), // each seat's guesses before it sprays
    guessed: players.map(() => []), // each seat's guesses so far
    seat: 0,
    clock: TURN_MS, // what's left of this player's time
    bonus: null, // { seats, options, said, picks }. picks: a different option for each of the seats
    stage: 'ready',
    winner: null,
  };
}

/** Whether each of a seat's guesses so far was right. */
export const results = (match, seat) => match.guessed[seat].map((g, k) => g === match.questions[seat][k].said);
export const points = (match) => match.players.map((_, s) => results(match, s).filter(Boolean).length);

/** The seats with the most points. */
export function leaders(match) {
  const score = points(match);
  const top = Math.max(...score);
  return range(score.length).filter((s) => score[s] === top);
}

/** Whose go it is. */
export const activeSeat = (match) => (match.stage === 'bonus' ? match.bonus.seats[match.bonus.picks.length] : match.seat);

export const currentQuestion = (match) => (match.stage === 'bonus' ? match.bonus : match.questions[match.seat][match.guessed[match.seat].length]);

export function start(match) {
  if (match.stage === 'ready') return { ...match, stage: 'drinking' };
  if (match.stage === 'bonusReady') return { ...match, stage: 'bonus' };
  return match;
}

/** Takes time off the clock. The turn doesn't end by itself: the game calls endTurn when turnOver says so. */
export const spend = (match, ms) => (match.stage === 'drinking' ? { ...match, clock: Math.max(0, match.clock - ms) } : match);

/** Whether this drink is one it sprays straight back out. There's no question after it. */
export const spraysEarly = (match) => match.stage === 'drinking' && match.guessed[match.seat].length === match.allowed[match.seat];

export const turnOver = (match) => match.stage === 'drinking' && (match.clock === 0 || spraysEarly(match));

export const endTurn = (match) => (turnOver(match) ? { ...match, stage: 'done' } : match);

export function guess(match, option) {
  if (match.stage !== 'drinking' || spraysEarly(match) || !currentQuestion(match).options.includes(option)) throw new Error('That isn’t one of the choices');
  const guessed = match.guessed.map((list, s) => (s === match.seat ? [...list, option] : list));
  return { ...match, guessed, stage: guessed[match.seat].length === EIGHTHS ? 'done' : 'drinking' };
}

/**
 * After a turn: the next player, the end, or a bonus drink if the lead is tied. The bonus has an option
 * for each tied player and only one is right, so it always has a winner and everyone's chance is equal.
 */
export function next(match, rng) {
  if (match.stage !== 'done') return match;
  if (match.seat < match.players.length - 1) return { ...match, seat: match.seat + 1, clock: TURN_MS, stage: 'ready' };
  const seats = leaders(match);
  if (seats.length === 1) return { ...match, stage: 'finished', winner: seats[0] };
  return { ...match, stage: 'bonusReady', bonus: { seats, ...question(rng, shuffle(SAYINGS, rng).slice(0, seats.length)), picks: [] } };
}

/** A tied player picks an option nobody else has. The last pick decides the game. */
export function pick(match, option) {
  const { bonus } = match;
  if (match.stage !== 'bonus' || !bonus.options.includes(option) || bonus.picks.includes(option)) throw new Error('That choice isn’t free');
  const picks = [...bonus.picks, option];
  const picked = { ...match, bonus: { ...bonus, picks } };
  if (picks.length < bonus.seats.length) return picked;
  return { ...picked, stage: 'finished', winner: bonus.seats[picks.indexOf(bonus.said)] };
}

// ---- Saved games ----

const STAGES = ['ready', 'drinking', 'done', 'bonusReady', 'bonus', 'finished'];
const ALL = new Set(SAYINGS);

const questionOk = (q, size) => q?.options?.length === size && q.options.every((o) => ALL.has(o)) && q.options.includes(q.said);

function bonusOk({ stage, bonus: b }) {
  if (!b || !(b.seats?.length >= 2) || !questionOk(b, b.seats.length) || !b.picks?.every((o) => b.options.includes(o))) return false;
  return stage === 'finished' ? b.picks.length === b.seats.length : b.picks.length < b.seats.length;
}

export function matchOk(m) {
  const n = m?.players?.length;
  if (!(n >= MIN_PLAYERS && n <= MAX_PLAYERS) || !STAGES.includes(m.stage) || !(m.seat >= 0 && m.seat < n)) return false;
  if (!(m.clock >= 0 && m.clock <= TURN_MS) || m.questions?.length !== n || m.guessed?.length !== n || m.allowed?.length !== n) return false;
  const turnsOk = m.questions.every((list, s) => list.length === EIGHTHS && list.every((q) => questionOk(q, CHOICES))
    && m.allowed[s] >= 1 && m.allowed[s] <= EIGHTHS && m.guessed[s].length <= m.allowed[s] && (s <= m.seat || m.guessed[s].length === 0));
  if (!turnsOk || (m.stage === 'drinking' && m.guessed[m.seat].length === EIGHTHS)) return false;
  if ((m.bonus || m.stage.startsWith('bonus')) && !bonusOk(m)) return false;
  return m.stage !== 'finished' || (Number.isInteger(m.winner) && m.winner >= 0 && m.winner < n);
}
