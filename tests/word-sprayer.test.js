import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../wordsprayer/js/game.js';
import { SAYINGS } from '../wordsprayer/js/sayings.js';
import { seeded, people, COUNTS, near, viaJson } from './helpers.js';

const fresh = (n, seed = 1) => ({ ...G.newMatch(seeded(seed), people(n)), allowed: Array(n).fill(8) }); // never sprays early
const wrong = ({ options, said }) => options.find((o) => o !== said);

/** Plays every normal turn. right(seat, eighth) says whether a guess is right. */
function playTurns(match, right, rng = seeded(5), each = () => {}) {
  let m = match;
  each(m);
  for (;;) {
    const q = m.stage === 'drinking' && G.currentQuestion(m);
    if (m.stage === 'ready') m = G.start(m);
    else if (q) m = G.guess(m, right(m.seat, m.guessed[m.seat].length) ? q.said : wrong(q));
    else if (m.stage === 'done') m = G.next(m, rng);
    else return m;
    each(m);
  }
}
const tiedMatch = (n, seed = 3) => playTurns(fresh(n, seed), (_, k) => k < 2, seeded(seed));

test('every question has three choices and one is right, with nothing offered twice in a turn', () => {
  for (const n of COUNTS) {
    for (let seed = 0; seed < 50; seed++) {
      for (const list of fresh(n, seed).questions) {
        assert.equal(list.length, 8);
        list.forEach((q) => { assert.equal(q.options.length, 3); assert.ok(q.options.includes(q.said)); });
        assert.equal(new Set(list.flatMap((q) => q.options)).size, 24);
      }
    }
  }
});

test('each of the three choices is right equally often', () => {
  const count = [0, 0, 0];
  for (let seed = 0; seed < 500; seed++) fresh(6, seed).questions.flat().forEach((q) => { count[q.options.indexOf(q.said)] += 1; });
  const total = count.reduce((a, b) => a + b);
  count.forEach((c) => assert.ok(near(c / total, 1 / 3, 0.015), `${c / total}`));
});

test('right or wrong, it drinks the next eighth, and only right guesses score', () => {
  let m = G.start(fresh(2));
  assert.throws(() => G.guess(m, SAYINGS.find((s) => !G.currentQuestion(m).options.includes(s))));
  m = G.guess(m, wrong(G.currentQuestion(m)));
  m = G.guess(m, G.currentQuestion(m).said);
  assert.deepEqual(G.results(m, 0), [false, true]);
  assert.deepEqual(G.points(m), [1, 0]);
  while (m.stage === 'drinking') m = G.guess(m, wrong(G.currentQuestion(m)));
  assert.equal(m.guessed[0].length, 8);
  assert.equal(m.stage, 'done');
});

test('the clock ends a turn early, keeps the points, and starts again for the next player', () => {
  let m = G.start(fresh(2));
  m = G.guess(m, G.currentQuestion(m).said);
  m = G.spend(m, 29_000);
  assert.equal(G.endTurn(m), m);
  m = G.endTurn(G.spend(m, 5000));
  assert.equal(m.clock, 0);
  assert.equal(m.stage, 'done');
  assert.deepEqual(G.points(m), [1, 0]);
  assert.equal(G.spend(m, 10), m);
  m = G.next(m, seeded(1));
  assert.deepEqual([m.seat, m.clock, m.stage], [1, G.TURN_MS, 'ready']);
});

test('it can spray early after any drink but the first, about 1 time in 8', () => {
  const count = Array(9).fill(0);
  for (let seed = 0; seed < 3000; seed++) G.newMatch(seeded(seed), people(6)).allowed.forEach((k) => { count[k] += 1; });
  assert.equal(count[0], 0);
  let left = 18000;
  for (let k = 1; k < 8; k++) {
    assert.ok(near(count[k] / left, G.SPRAY_CHANCE, 0.015), `after ${k}: ${count[k] / left}`);
    left -= count[k];
  }
});

test('an early spray ends the turn with no question, and keeps the points', () => {
  let m = G.start({ ...fresh(2), allowed: [2, 8] });
  for (let k = 0; k < 2; k++) {
    assert.equal(G.endTurn(m), m);
    m = G.guess(m, G.currentQuestion(m).said);
  }
  assert.ok(G.spraysEarly(m) && G.matchOk(viaJson(m)));
  assert.throws(() => G.guess(m, G.currentQuestion(m).said));
  m = G.endTurn(m);
  assert.deepEqual([m.stage, G.points(m)], ['done', [2, 0]]);
  assert.ok(G.matchOk(viaJson(m)));
  assert.equal(G.next(m, seeded(1)).seat, 1);
});

test('most right guesses wins', () => {
  for (const n of COUNTS) {
    const end = playTurns(fresh(n), (s, k) => k < (s === 1 ? 4 : 2));
    assert.deepEqual([end.stage, end.winner, end.bonus], ['finished', 1, null]);
  }
});

test('only the players tied for the most play the bonus drink, and one of them wins it', () => {
  const some = playTurns(fresh(4), (s, k) => k < [5, 2, 5, 4][s]);
  assert.equal(some.stage, 'bonusReady');
  assert.deepEqual(some.bonus.seats, [0, 2]);
  for (const n of COUNTS) {
    for (let seed = 0; seed < 30; seed++) {
      let m = G.start(tiedMatch(n, seed));
      const { options, said } = m.bonus;
      assert.equal(new Set(options).size, n);
      for (let s = 0; s < n; s++) {
        assert.equal(G.activeSeat(m), s);
        if (s > 0) assert.throws(() => G.pick(m, options[0]));
        m = G.pick(m, options[s]);
      }
      assert.deepEqual([m.stage, m.winner], ['finished', options.indexOf(said)]);
    }
  }
});

test('every seat is equally likely to win', () => {
  for (const n of COUNTS) {
    const wins = Array(n).fill(0);
    const games = 4000;
    for (let i = 0; i < games; i++) {
      const rng = seeded(i * 17 + n);
      let m = G.newMatch(rng, people(n));
      while (m.stage !== 'finished') {
        if (G.turnOver(m)) m = G.endTurn(m);
        else if (m.stage === 'drinking') m = G.guess(m, G.currentQuestion(m).options[0]);
        else if (m.stage === 'bonus') m = G.pick(m, m.bonus.options[m.bonus.picks.length]);
        else m = m.stage === 'done' ? G.next(m, rng) : G.start(m);
      }
      wins[m.winner] += 1;
    }
    wins.forEach((w, s) => assert.ok(near(w / games, 1 / n, 0.035), `${n} players, seat ${s}: ${w / games}`));
  }
});

test('the sayings follow their own rules', () => {
  assert.ok(SAYINGS.length >= G.EIGHTHS * G.CHOICES);
  assert.equal(new Set(SAYINGS).size, SAYINGS.length);
  SAYINGS.forEach((s) => assert.ok(s.length <= 24, `${s} is ${s.length} long`));
});

test('every saved state survives a trip through JSON, and a broken one is turned away', () => {
  for (const n of COUNTS) {
    const check = (m) => { assert.deepEqual(viaJson(m), m); assert.ok(G.matchOk(viaJson(m)), m.stage); };
    playTurns(fresh(n), (s, k) => k < (s === 1 ? 4 : 2), seeded(2), check); // won outright
    let m = G.start(playTurns(fresh(n), (_, k) => k < 2, seeded(2), check));
    for (const o of m.bonus.options) { check(m); m = G.pick(m, o); }
    check(m);
    check(G.endTurn(G.spend(G.start(fresh(n)), 30_000)));
  }
  const m = fresh(3);
  for (const bad of [null, {}, { ...m, stage: 'x' }, { ...m, seat: 3 }, { ...m, clock: -1 }, { ...m, clock: undefined }, { ...m, stage: 'bonus' }, { ...m, questions: [[], [], []] }, { ...m, allowed: undefined }, { ...m, allowed: [0, 8, 8] }]) {
    assert.ok(!G.matchOk(bad));
  }
});
