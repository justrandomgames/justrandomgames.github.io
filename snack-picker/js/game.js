// Snack Picker rules, for 2-6 players. Pure functions over plain objects: no DOM, no timers, no storage.
//
// Everyone hides on a snack, then takes turns picking. Pick somebody else's snack and you're out.
// The last one standing wins the round.
//
// Two rules depend on how many players started the round:
//
// - Two players each have their own pick list: a snack the other player picked can still be picked,
//   and your own snack is an ordinary safe pick, so copying is never risk-free.
// - With three or more, each snack can be picked once, and you can't pick your own. With separate
//   lists, a snack two different players had picked safely would be proven safe for everyone else,
//   and copying would beat guessing.

import { SNACKS_BY_MODE } from './snacks.js';
import { ROUNDS, nextSeat, shuffle, randInt, newTable, award, alive, tableOk } from '../../js/shared/match.js';

export { alive };
export const BOARD_SIZE = 21;
export const BONUS_CLOCK_MS = 90_000;
export const MIXED = 'mixed'; // Sampler: every round's board draws from all the modes
export const RANDOM = 'random'; // Random: one mode picked at random for the whole game

/** 21 different snacks from the mode's 30. A mixed board has at least one snack from every mode. */
export function makeBoard(mode, rng = Math.random) {
  if (mode !== MIXED) return shuffle(SNACKS_BY_MODE[mode], rng).slice(0, BOARD_SIZE);
  const modes = Object.keys(SNACKS_BY_MODE);
  const oneEach = modes.map((m) => shuffle(SNACKS_BY_MODE[m], rng)[0]);
  const rest = shuffle(modes.flatMap((m) => SNACKS_BY_MODE[m]).filter((k) => !oneEach.includes(k)), rng);
  return shuffle([...oneEach, ...rest.slice(0, BOARD_SIZE - oneEach.length)], rng);
}

/** `total` is how many players the match has; `seats` are the ones in this round; `first` hides and picks first. */
export function newRound({ total, seats, first, mode, bonus = false, rng = Math.random }) {
  const each = (v) => Array.from({ length: total }, v);
  return {
    bonus,
    board: makeBoard(bonus ? MIXED : mode, rng),
    seats: [...seats],
    out: [], // seats caught this round, in order
    shared: seats.length > 2, // one pick list for everyone (see the top of this file)
    first,
    secretsEach: bonus ? 2 : 1,
    secrets: each(() => []),
    phase: 'hiding', // hiding -> picking -> over, or -> stuck (nobody left can be caught: hide again)
    hider: first,
    turn: first,
    picked: each(() => []), // each player's own safe picks
    hits: [], // snacks that caught someone: [{ index, by, owners }]
    winner: null,
    last: null, // the latest player out: { by, reason: 'picked-snack' | 'timeout', index, owners }
    clocks: bonus ? each(() => BONUS_CLOCK_MS) : null,
  };
}

const hiders = (round) => alive(round);

/**
 * The current hider hides on a snack. Outcomes: 'hidden' (same player hides another), 'handoff' (the
 * next player hides), 'ready' (picking starts), 'duplicate' (this player already hid there).
 * Players may hide on the same snack without knowing it.
 */
export function hide(round, index) {
  if (round.phase !== 'hiding') throw new Error('Not hiding');
  const p = round.hider;
  if (round.secrets[p].includes(index)) return { round, outcome: 'duplicate' };
  const secrets = round.secrets.map((s, i) => (i === p ? [...s, index] : s));
  const next = { ...round, secrets };
  if (secrets[p].length < round.secretsEach) return { round: next, outcome: 'hidden' };
  const hider = nextSeat(hiders(round), p);
  if (hider !== round.turn) return { round: { ...next, hider }, outcome: 'handoff' };
  return { round: settle({ ...next, phase: 'picking' }), outcome: 'ready' };
}

const isHit = (round, index) => round.hits.some((h) => h.index === index);

/** Everyone else who hid on this snack. Players who are out still count: their snacks stay hidden. */
const ownersOf = (round, index, except) => round.seats.filter((s) => s !== except && round.secrets[s].includes(index));

const canPick = (round, seat, index) => {
  if (!round.shared) return !round.picked[seat].includes(index);
  return !isHit(round, index) && !round.secrets[seat].includes(index) && !round.picked.some((list) => list.includes(index));
};

const hasPick = (round, seat) => round.board.some((_, i) => canPick(round, seat, i));

const inDanger = (round, seat) => round.board.some((_, i) => canPick(round, seat, i) && ownersOf(round, i, seat).length > 0);

/** Skips players with nothing to pick, and notices when nobody can be caught any more. */
function settle(round) {
  if (round.phase !== 'picking') return round;
  const left = alive(round);
  if (!left.some((s) => inDanger(round, s))) return { ...round, phase: 'stuck' };
  let turn = round.turn;
  while (!hasPick(round, turn)) turn = nextSeat(left, turn);
  return turn === round.turn ? round : { ...round, turn };
}

/** The current player is out. The last one left wins; otherwise the turn passes. */
function knockOut(round, last) {
  const next = { ...round, out: [...round.out, round.turn], last: { ...last, by: round.turn } };
  const left = alive(next);
  if (left.length === 1) return { ...next, phase: 'over', winner: left[0] };
  return settle({ ...next, turn: nextSeat(left, round.turn) });
}

/**
 * The current player picks a snack. Outcomes: 'safe' (the turn passes), 'again' (you already picked
 * it), 'taken' (somebody else already picked it), 'own' (it's yours; three or more players only),
 * 'caught' (it's somebody else's: you're out). After 'safe' or 'caught', look at round.phase.
 */
export function pick(round, index) {
  if (round.phase !== 'picking') throw new Error('Not picking');
  const p = round.turn;
  if (!canPick(round, p, index)) {
    if (round.picked[p].includes(index)) return { round, outcome: 'again' };
    return { round, outcome: round.secrets[p].includes(index) && !isHit(round, index) ? 'own' : 'taken' };
  }
  const owners = ownersOf(round, index, p);
  if (owners.length) {
    const hits = [...round.hits, { index, by: p, owners }];
    return { round: knockOut({ ...round, hits }, { reason: 'picked-snack', index, owners }), outcome: 'caught' };
  }
  const picked = round.picked.map((list, i) => (i === p ? [...list, index] : list));
  return { round: settle({ ...round, picked, turn: nextSeat(alive(round), p) }), outcome: 'safe' };
}

/** Bonus chess clock: take time off the current player. Run out and you're out. */
export function spendClock(round, ms) {
  if (round.phase !== 'picking' || !round.clocks) return { round, outcome: 'none' };
  const p = round.turn;
  const left = Math.max(0, round.clocks[p] - ms);
  const next = { ...round, clocks: round.clocks.map((c, i) => (i === p ? left : c)) };
  if (left > 0) return { round: next, outcome: 'ticking' };
  return { round: knockOut(next, { reason: 'timeout', index: null, owners: [] }), outcome: 'timeout' };
}

/** Nobody left can be caught: the players still in hide again on a new board. Clocks carry over. */
export function hideAgain(round, mode, rng = Math.random) {
  if (round.phase !== 'stuck') throw new Error('Somebody can still be caught');
  const fresh = newRound({ total: round.secrets.length, seats: round.seats, first: round.turn, mode, bonus: round.bonus, rng });
  return { ...fresh, out: round.out, last: round.last, clocks: round.clocks };
}

// ---- Match: 3 rounds, a decider if the lead is tied, and a bonus game for winning all 3 ----

/** The mode a game is played with: Random picks one of the single-category modes. */
export function resolveMode(choice, rng = Math.random) {
  if (choice !== RANDOM) return choice;
  const modes = Object.keys(SNACKS_BY_MODE);
  return modes[randInt(rng, modes.length)];
}

/** Player 1 always goes first with two players. With more, it's random, then moves round the table. */
export function newMatch(players, choice, rng = Math.random) {
  const table = newTable(players);
  const mode = resolveMode(choice, rng);
  const first = players.length === 2 ? 0 : randInt(rng, players.length);
  return {
    ...table,
    mode, // never RANDOM: it's resolved here
    round: newRound({ total: players.length, seats: table.playing, first, mode, rng }),
    bonusUnlocked: false,
    bonusWinner: null,
  };
}

/** Stages: rounds -> finished -> bonus -> bonusFinished. */
export function finishRound(match, rng = Math.random) {
  const { round } = match;
  if (round.phase !== 'over') throw new Error('Round not over');
  if (match.stage === 'bonus') return { ...match, stage: 'bonusFinished', bonusWinner: round.winner };
  const next = award(match, round.winner);
  if (next.stage === 'finished') return { ...next, bonusUnlocked: next.score[next.winner] === ROUNDS };
  const first = match.players.length === 2 ? 0 : nextSeat(next.playing, round.first);
  return { ...next, round: newRound({ total: match.players.length, seats: next.playing, first, mode: match.mode, rng }) };
}

export function startBonus(match, rng = Math.random) {
  if (!match.bonusUnlocked) throw new Error('Bonus not unlocked');
  const seats = match.players.map((_, i) => i);
  const first = seats.length === 2 ? 0 : nextSeat(seats, match.round.first);
  return { ...match, stage: 'bonus', playing: seats, round: newRound({ total: seats.length, seats, first, bonus: true, rng }) };
}

export function matchOk(match) {
  const r = match?.round;
  return tableOk(match) && r?.board?.length === BOARD_SIZE && Array.isArray(r.seats) && Array.isArray(r.out)
    && r.secrets?.length === match.players.length && r.picked?.length === match.players.length
    && ['hiding', 'picking', 'stuck', 'over'].includes(r.phase)
    && ['rounds', 'finished', 'bonus', 'bonusFinished'].includes(match.stage);
}
