import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../meal-survivor/js/game.js';
import { seeded, people, COUNTS, near, viaJson } from './helpers.js';

const seats = (n) => people(n).map((_, i) => i);
const main = (n, first = 0) => G.newRound(seeded(1), 'main', { total: n, seats: seats(n), first });
const pickAll = (r) => {
  for (let p = G.picker(r); p !== null; p = G.picker(r)) r = G.pick(r, p, r.items.find((id) => G.ownerOf(r, id) === -1)).round;
  return r;
};
const settled = (r, out) => ({ ...r, out, shown: out.length, result: G.resultOf(r, out) });

test('boards: ten things, or three more than the players on a bonus board', () => {
  assert.deepEqual(main(4).items, G.ITEMS);
  for (const n of COUNTS) {
    const r = G.newRound(seeded(n), 'bonus', { total: n, seats: seats(n), first: 0 });
    assert.equal(new Set(r.items).size, n + 3);
  }
  assert.equal(G.bonusSize(2), 5);
});

test('everyone picks something different, in turn', () => {
  let r = main(3, 2);
  assert.equal(G.picker(r), 2);
  assert.equal(G.pick(r, 0, 'taco').outcome, 'not-your-turn');
  r = G.pick(r, 2, 'taco').round;
  assert.equal(G.picker(r), 0);
  assert.equal(G.pick(r, 0, 'taco').outcome, 'taken');
  r = G.pick(G.pick(r, 0, 'cat').round, 1, 'dog').round;
  assert.equal(G.picker(r), null);
});

test('knockouts: 3 of 10 or 2 on a bonus board, and never re-rolled', () => {
  const rng = seeded(8);
  assert.throws(() => G.knockOut(rng, main(3)));
  const r = G.knockOut(rng, pickAll(main(3)));
  assert.equal(new Set(r.out).size, 3);
  assert.equal(G.knockOut(rng, r), r);
  assert.equal(G.knockOut(rng, pickAll(G.newRound(rng, 'bonus', { total: 5, seats: [1, 3, 4], first: 1 }))).out.length, 2);
});

const matchWith = (n, out) => {
  const m = G.newMatch(seeded(2), people(n));
  const round = { ...m.round, first: 0, picks: G.ITEMS.slice(0, n) }; // seat 0 taco, 1 cat, 2 goat, 3 cheese...
  return G.recordRound({ ...m, round: settled(round, out) }, seeded(3));
};

test('two players, as before: one out wins it, a tie goes to a bonus board of five', () => {
  const won = matchWith(2, ['taco', 'dog', 'cow']);
  assert.deepEqual([won.score, won.stage, won.round.kind, won.roundNumber, won.round.first], [[0, 1], 'result', 'main', 2, 1]);
  for (const out of [['dog', 'cow', 'bacon'], ['taco', 'cat', 'cow']]) {
    const tie = matchWith(2, out);
    assert.deepEqual([tie.score, tie.round.kind, tie.round.items.length, tie.round.seats, tie.roundNumber], [[0, 0], 'bonus', 5, [0, 1], 1]);
  }
});

test('more players: the survivors go on to the bonus board', () => {
  const m = matchWith(5, ['taco', 'goat', 'cow']);
  assert.deepEqual([m.last.result.lost, m.round.seats, m.round.items.length, m.round.first], [[0, 2], [1, 3, 4], 6, 1]);
});

test('more players: a lone survivor wins, and if everyone goes, everyone comes back', () => {
  const one = matchWith(4, ['taco', 'cat', 'goat']);
  assert.deepEqual([one.last.result.winner, one.score], [3, [0, 0, 0, 1]]);
  const all = matchWith(3, ['taco', 'cat', 'goat']);
  assert.deepEqual([all.last.result.winner, all.round.kind, all.round.seats], [null, 'bonus', [0, 1, 2]]);
});

const playMatch = (n, rng, check = () => {}) => {
  let m = G.newMatch(rng, people(n));
  let plays = 0;
  while (m.stage !== 'finished') {
    m = G.nextRound(m);
    const r = G.knockOut(rng, pickAll(m.round));
    m = G.recordRound({ ...m, round: { ...r, shown: r.out.length } }, rng);
    plays++;
    check(m);
  }
  return { m, plays };
};

test('whole matches always finish, and every state can be saved', () => {
  const rng = seeded(10);
  for (const n of COUNTS) for (let g = 0; g < 200; g++) playMatch(n, rng, (m) => assert.ok(G.matchOk(viaJson(m))));
});

test('fairness: every seat wins equally often, and match length is as worked out', () => {
  const rng = seeded(11);
  for (const n of COUNTS) {
    const wins = Array(n).fill(0);
    let plays = 0;
    const games = 5000;
    for (let g = 0; g < games; g++) { const r = playMatch(n, rng); wins[r.m.winner]++; plays += r.plays; }
    for (const w of wins) assert.ok(near(w / games, 1 / n, 0.03), `${n} players: ${wins}`);
    if (n === 2) assert.ok(near(plays / games, 5.7, 0.15), `${plays / games} plays`);
  }
});
