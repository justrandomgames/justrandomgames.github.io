// Meal Survivor rules, for 2-6 players. Pure functions over plain objects: no DOM, no timers, no storage.
//
// Everyone picks a different thing, then some get knocked out at random. If your pick goes, you're
// out. One player left wins the round. Otherwise the survivors play a bonus board, and if everyone
// went out together, they all come back and play one.

import { nextSeat, shuffle, randInt, newTable, award, tableOk } from '../../js/shared/match.js';

/** The ten things on the main board, always in this order, so favourites are easy to find. */
export const ITEMS = ['taco', 'cat', 'goat', 'cheese', 'pizza', 'burger', 'dog', 'cow', 'bacon', 'bread'];
export const OUT = { main: 3, bonus: 2 }; // how many get knocked out
/** A bonus board always has three more things than players: 5 for two players, up to 9 for six. */
export const bonusSize = (players) => players + 3;
const boardSize = (kind, players) => (kind === 'main' ? ITEMS.length : bonusSize(players));

/** `total` is how many players the match has; `seats` are the ones still in; `first` picks first. */
export function newRound(rng, kind, { total, seats, first }) {
  if (!(kind in OUT)) throw new Error(`Unknown round kind: ${kind}`);
  return {
    kind,
    items: kind === 'main' ? [...ITEMS] : shuffle(ITEMS, rng).slice(0, bonusSize(seats.length)),
    seats: [...seats],
    first,
    picks: Array(total).fill(null), // item id per seat
    out: null, // knocked-out ids in reveal order; set (and saved) before the countdown
    shown: 0, // how many knockouts have been revealed so far, so a reload resumes mid-reveal
    result: null, // { safe: [seats], lost: [seats], winner: seat or null }
  };
}

/** Whose pick it is, or null once every pick is in. */
export function picker(round) {
  let seat = round.first;
  for (let i = 0; i < round.seats.length; i++) {
    if (round.picks[seat] === null) return seat;
    seat = nextSeat(round.seats, seat);
  }
  return null;
}

/** Who picked `itemId`, or -1. */
export const ownerOf = (round, itemId) => round.picks.indexOf(itemId);

/** Outcomes: 'ok'; 'taken' (nothing changes, pick again); 'not-your-turn'. Picks are final. */
export function pick(round, seat, itemId) {
  if (!round.items.includes(itemId)) throw new Error(`${itemId} isn't on the board`);
  if (round.out !== null || picker(round) !== seat) return { round, outcome: 'not-your-turn' };
  if (ownerOf(round, itemId) !== -1) return { round, outcome: 'taken' };
  return { round: { ...round, picks: round.picks.map((p, i) => (i === seat ? itemId : p)) }, outcome: 'ok' };
}

export function resultOf({ seats, picks }, out) {
  const lost = seats.filter((s) => out.includes(picks[s]));
  const safe = seats.filter((s) => !lost.includes(s));
  return { safe, lost, winner: safe.length === 1 ? safe[0] : null };
}

/**
 * Knocks things out at random without looking at the picks, and settles the result now. The app
 * saves this before the countdown, so a reload can't re-roll. Calling it again changes nothing.
 */
export function knockOut(rng, round) {
  if (picker(round) !== null) throw new Error('Everyone picks before the knockouts');
  if (round.out !== null) return round;
  const out = shuffle(round.items, rng).slice(0, OUT[round.kind]); // shuffled, so this is the reveal order too
  return { ...round, out, result: resultOf(round, out) };
}

/** One more knockout has been shown. */
export function revealNext(round) {
  if (round.out === null) throw new Error('Nothing knocked out yet');
  return { ...round, shown: Math.min(round.shown + 1, round.out.length) };
}

// ---- Match ----
// Stages: 'rounds' (playing `round`) -> 'result' (showing how `last` ended; the next play is ready
// in `round`) -> back to 'rounds', until the match has a winner: 'finished'.

export function newMatch(rng, players) {
  const table = newTable(players);
  const total = players.length;
  return { ...table, round: newRound(rng, 'main', { total, seats: table.playing, first: randInt(rng, total) }), last: null };
}

/** Call once a play's knockouts are in. The first pick moves round the table every play. */
export function recordRound(match, rng) {
  const r = match.round;
  if (match.stage !== 'rounds' || !r?.result) throw new Error('Round not over');
  const total = match.players.length;
  const { winner, safe } = r.result;
  if (winner === null) {
    const seats = safe.length ? safe : r.seats;
    return { ...match, last: r, round: newRound(rng, 'bonus', { total, seats, first: nextSeat(seats, r.first) }), stage: 'result' };
  }
  const next = { ...award(match, winner), last: r };
  if (next.stage === 'finished') return { ...next, round: null };
  const round = newRound(rng, 'main', { total, seats: next.playing, first: nextSeat(next.playing, r.first) });
  return { ...next, round, stage: 'result' };
}

/** The players have seen the result: on to the next play. */
export const nextRound = (match) => (match.stage === 'result' ? { ...match, stage: 'rounds' } : match);

// ---- Saved games ----

function roundOk(r, total) {
  if (!r || !(r.kind in OUT) || !Array.isArray(r.seats) || !r.seats.includes(r.first)) return false;
  const size = boardSize(r.kind, r.seats.length);
  if (r.items?.length !== size || new Set(r.items).size !== size || !r.items.every((id) => ITEMS.includes(id))) return false;
  if (r.picks?.length !== total) return false;
  if (r.out === null) return r.result === null && r.shown === 0;
  return r.out.length === OUT[r.kind] && r.out.every((id) => r.items.includes(id))
    && JSON.stringify(r.result) === JSON.stringify(resultOf(r, r.out))
    && r.shown >= 0 && r.shown <= r.out.length;
}

export function matchOk(match) {
  if (!tableOk(match)) return false;
  const n = match.players.length;
  if (match.stage === 'rounds') return roundOk(match.round, n);
  if (match.stage === 'result') return roundOk(match.last, n) && match.last.result !== null && roundOk(match.round, n);
  return match.stage === 'finished' && roundOk(match.last, n) && match.last.result !== null;
}
