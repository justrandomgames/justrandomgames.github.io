import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../snack-picker/js/game.js';
import { SNACKS_BY_MODE } from '../snack-picker/js/snacks.js';
import { seeded, people, COUNTS, near, viaJson } from './helpers.js';

const round = (n, spots, opts = {}) => {
  let r = G.newRound({ total: n, seats: people(n).map((_, i) => i), first: 0, mode: 'candy', rng: seeded(1), ...opts });
  for (const s of spots) r = G.hide(r, s).round;
  return r;
};
const picks = (r, list) => list.reduce((acc, i) => G.pick(acc.round, i), { round: r });

test('boards: 21 different snacks, and a mixed board has every kind', () => {
  const rng = seeded(2);
  for (const mode of [...Object.keys(SNACKS_BY_MODE), G.MIXED]) assert.equal(new Set(G.makeBoard(mode, rng)).size, 21);
  assert.equal(new Set(G.makeBoard(G.MIXED, rng).map((k) => k.split('/')[0])).size, 8);
});

test('everyone hides in turn, then the first player picks', () => {
  let r = round(4, [1, 2, 3], { first: 2 });
  assert.equal(r.phase, 'hiding');
  assert.equal(r.hider, 1);
  const last = G.hide(r, 4);
  assert.equal(last.outcome, 'ready');
  assert.deepEqual([last.round.phase, last.round.turn], ['picking', 2]);
});

test('the bonus board: two snacks each, never the same one twice', () => {
  const r = round(3, [], { bonus: true });
  const a = G.hide(r, 5);
  assert.equal(a.outcome, 'hidden');
  assert.equal(G.hide(a.round, 5).outcome, 'duplicate');
  assert.equal(G.hide(a.round, 6).outcome, 'handoff');
});

// ---- Two players: the rules from the original game, unchanged ----

test('two players: own pick lists, and your own snack is a safe pick', () => {
  const r = round(2, [0, 1]);
  const a = picks(r, [5, 5]); // both pick the same snack
  assert.equal(a.outcome, 'safe');
  assert.equal(G.pick(a.round, 5).outcome, 'again');
  assert.equal(G.pick(a.round, 0).outcome, 'safe');
});

test('two players: picking the other snack ends the round', () => {
  const { round: r, outcome } = G.pick(round(2, [0, 1]), 1);
  assert.equal(outcome, 'caught');
  assert.deepEqual([r.phase, r.winner, r.out], ['over', 1, [0]]);
});

test('two players on the same snack: whoever picks it first loses', () => {
  const { round: r } = G.pick(round(2, [7, 7]), 7);
  assert.deepEqual([r.phase, r.winner], ['over', 1]);
});

// ---- Three or more ----

test('three or more: each snack can be picked once, and never your own', () => {
  const r = G.pick(round(3, [0, 1, 2]), 5).round;
  assert.equal(G.pick(r, 5).outcome, 'taken');
  assert.equal(G.pick(r, 1).outcome, 'own');
  assert.equal(G.pick(r, 1).round.turn, 1); // keeps the turn
});

test('three or more: caught players are out and the rest play on, last one standing wins', () => {
  let { round: r, outcome } = G.pick(round(3, [0, 1, 2]), 1);
  assert.equal(outcome, 'caught');
  assert.deepEqual([r.phase, r.out, r.turn, r.last.owners], ['picking', [0], 1, [1]]);
  assert.equal(G.pick(r, 1).outcome, 'taken'); // the found snack is gone
  r = G.pick(r, 0).round; // player 1 is out, but their snack still catches people
  assert.deepEqual([r.phase, r.winner, r.out], ['over', 2, [0, 1]]);
});

test('a snack two players share catches everyone else', () => {
  const r = G.pick(round(4, [9, 3, 3, 8]), 3).round;
  assert.deepEqual(r.last.owners, [1, 2]);
});

test('nobody left to catch: the players still in hide again', () => {
  const r = round(3, [4, 4, 4]); // all on one snack, so nobody can be caught
  assert.equal(r.phase, 'stuck');
  const again = G.hideAgain(r, 'candy', seeded(3));
  assert.deepEqual([again.phase, again.out, again.seats], ['hiding', [], [0, 1, 2]]);

  let q = round(4, [4, 4, 4, 9]);
  q = G.pick(q, 9).round; // player 1 finds player 4's snack: only the shared one is left
  q = G.pick(q, 0).round;
  q = G.pick(q, 1).round;
  assert.equal(G.pick(q, 4).outcome ?? 'caught', 'caught'); // player 4 is still in danger from it
  q = G.pick(q, 4).round;
  assert.deepEqual([q.phase, q.out], ['stuck', [0, 3]]);
  const h = G.hideAgain(q, 'candy', seeded(3));
  assert.ok(!h.out.includes(h.hider));
  assert.equal(G.hide(h, 0).outcome, 'handoff');
  assert.equal(G.hide(G.hide(h, 0).round, 1).outcome, 'ready'); // only the two still in hide
});

test('bonus clock: running out puts you out, and the others carry on', () => {
  const r = round(3, [0, 1, 2, 3, 4, 5], { bonus: true });
  assert.equal(G.spendClock(r, 1000).outcome, 'ticking');
  const t = G.spendClock(r, G.BONUS_CLOCK_MS);
  assert.equal(t.outcome, 'timeout');
  assert.deepEqual([t.round.phase, t.round.out, t.round.turn, t.round.last.reason], ['picking', [0], 1, 'timeout']);
});

test('winning all three rounds unlocks the bonus, at any player count', () => {
  for (const n of COUNTS) {
    let m = G.newMatch(people(n), 'fruit', seeded(n));
    for (let i = 0; i < 3; i++) m = G.finishRound({ ...m, round: { ...m.round, phase: 'over', winner: 1 } }, seeded(i));
    assert.deepEqual([m.stage, m.winner, m.bonusUnlocked], ['finished', 1, true]);
    const b = G.startBonus(m, seeded(4));
    assert.equal(b.round.seats.length, n);
    assert.equal(G.finishRound({ ...b, round: { ...b.round, phase: 'over', winner: 0 } }).bonusWinner, 0);
  }
});

test('whole matches of random play always finish, and every state can be saved', () => {
  const rng = seeded(9);
  for (const n of COUNTS) {
    for (let g = 0; g < 60; g++) {
      let m = G.newMatch(people(n), 'random', rng);
      const playRound = () => {
        for (let step = 0; m.round.phase !== 'over'; step++) {
          assert.ok(step < 2000, 'a round got stuck');
          const r = m.round;
          const at = Math.floor(rng() * 21);
          const next = r.phase === 'stuck' ? G.hideAgain(r, m.mode, rng) : (r.phase === 'hiding' ? G.hide(r, at) : G.pick(r, at)).round;
          m = viaJson({ ...m, round: next });
          assert.ok(G.matchOk(m));
          if (next.phase === 'picking') assert.ok(!next.out.includes(next.turn));
        }
        assert.equal(m.round.out.length, m.round.seats.length - 1);
        m = G.finishRound(m, rng);
      };
      while (m.stage === 'rounds') playRound();
      if (g < 10) { m = G.startBonus({ ...m, bonusUnlocked: true }, rng); playRound(); assert.equal(m.stage, 'bonusFinished'); }
    }
  }
});

test('fairness: over whole matches every seat wins about as often (3 to 6 players)', () => {
  const rng = seeded(5);
  for (const n of [3, 6]) {
    const wins = Array(n).fill(0);
    const games = 2500;
    for (let g = 0; g < games; g++) {
      let m = G.newMatch(people(n), 'candy', rng);
      while (m.stage === 'rounds') {
        const at = Math.floor(rng() * 21);
        const r = m.round;
        if (r.phase === 'over') m = G.finishRound(m, rng);
        else m = { ...m, round: r.phase === 'stuck' ? G.hideAgain(r, m.mode, rng) : (r.phase === 'hiding' ? G.hide(r, at) : G.pick(r, at)).round };
      }
      wins[m.winner]++;
    }
    for (const w of wins) assert.ok(near(w / games, 1 / n, 0.04), `${n} players: ${wins}`);
  }
});
