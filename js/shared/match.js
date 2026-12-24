// What every game's match has in common: seats, scoring, and the decider. Pure functions, no DOM.
//
// Players are numbered by seat, 0 to n-1, and keep that number (and its colour) all match. A match is
// three rounds, all played. The last one standing wins a round and gets 1 point. Two players can't
// be level after three rounds. With 3-6 they can (three rounds, three different winners), and then
// the tied players play one decider.

export const ROUNDS = 3;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** The next seat in `seats` (ascending) after `seat`, going round the table. */
export const nextSeat = (seats, seat) => seats.find((s) => s > seat) ?? seats[0];

export const randInt = (rng, n) => Math.floor(rng() * n);

/** A shuffled copy (Fisher-Yates). */
export function shuffle(items, rng) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newTable(players) {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) throw new Error(`${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  return {
    players, // [{ name, icon }]
    score: players.map(() => 0),
    history: [], // winner of each finished round, for the round dots
    roundNumber: 1,
    playing: players.map((_, i) => i), // seats in this round: everyone, or the tied players in a decider
    decider: false,
    stage: 'rounds', // rounds -> finished (games may add their own stages)
    winner: null,
  };
}

/** `seat` wins the round: score it, then set up the next round, a decider, or the end of the match. */
export function award(table, seat) {
  const score = table.score.map((s, i) => (i === seat ? s + 1 : s));
  const history = [...table.history, seat];
  const next = { ...table, score, history };
  if (!table.decider && table.roundNumber < ROUNDS) return { ...next, roundNumber: table.roundNumber + 1 };
  const top = Math.max(...score);
  const tied = score.flatMap((s, i) => (s === top ? [i] : []));
  if (tied.length > 1) return { ...next, roundNumber: table.roundNumber + 1, playing: tied, decider: true };
  return { ...next, stage: 'finished', winner: tied[0] };
}

/** The players still in this round. */
export const alive = (round) => round.seats.filter((s) => !round.out.includes(s));

/** Checks the shared part of a saved match. */
export function tableOk(m) {
  const n = m?.players?.length;
  return n >= MIN_PLAYERS && n <= MAX_PLAYERS
    && m.score?.length === n && Array.isArray(m.history) && Array.isArray(m.playing)
    && m.playing.every((s) => Number.isInteger(s) && s >= 0 && s < n)
    && m.score.every((s, i) => s === m.history.filter((w) => w === i).length);
}
