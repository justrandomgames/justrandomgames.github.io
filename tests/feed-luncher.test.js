import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../feedluncher/js/game.js';
import { LUNCHES, TITLE_FOOD } from '../feedluncher/js/lunches.js';
import { existsSync } from 'node:fs';
import { seeded, people, COUNTS, viaJson } from './helpers.js';

const ALL = Object.values(LUNCHES).flat();
const levelOf = (l) => Object.keys(LUNCHES).find((k) => LUNCHES[k].includes(l));
const runs = (n, count = 300) => Array.from({ length: count }, (_, i) => G.newMatch(seeded(i * 31 + n), people(n)));

/** Plays every normal turn. right(seat, order) says whether an answer is right. */
function playTurns(match, right, rng = seeded(5), each = () => {}) {
  let m = G.play(match);
  each(m);
  for (;;) {
    if (m.stage === 'ready') m = G.startFeeding(m);
    else if (m.stage === 'feeding') m = G.answer(m, right(m.seat, m.answers[m.seat].length) ? G.currentLunch(m) : 'nope', rng);
    else if (m.stage === 'full') m = G.next(m, rng);
    else return m;
    each(m);
  }
}
const bonusAnswer = (m, ok, ms, rng = seeded(9)) => {
  const s = G.startFeeding(m);
  return G.answer({ ...s, clock: G.CLOCK - ms }, ok ? G.currentLunch(s) : 'nope', rng);
};
/** Everyone level after the normal turns. */
const tiedMatch = (n, seed = 3) => playTurns(G.newMatch(seeded(seed), people(n)), (_, k) => k < 5);

test('hunger is 6 to 10, and different for everyone with 2 to 5 players', () => {
  for (const n of COUNTS) {
    const seen = new Set();
    for (const { hunger } of runs(n)) {
      assert.equal(hunger.length, n);
      hunger.forEach((h) => { assert.ok(h >= 6 && h <= 10); seen.add(h); });
      assert.equal(new Set(hunger).size, Math.min(n, 5));
    }
    assert.equal(seen.size, 5);
  }
});

test('with 6 players no seat is likelier to be the hungriest', () => {
  const total = Array(6).fill(0);
  for (const { hunger } of runs(6, 6000)) hunger.forEach((h, s) => { total[s] += h; });
  total.forEach((t) => assert.ok(Math.abs(t / 6000 - 8) < 0.08, `average hunger ${t / 6000}`));
});

test('no lunch repeats in a game, and there is always a fresh bonus round left', () => {
  for (const n of COUNTS) {
    for (const m of runs(n)) {
      const had = m.orders.flat();
      assert.equal(new Set(had).size, had.length);
      const end = playTurns(m, (_, k) => k < 5);
      assert.equal(end.stage, 'bonusReady');
      assert.equal(end.bonus.orders.length, n);
      assert.ok(end.bonus.orders.every((l) => !had.includes(l)));
    }
  }
});

test('every player gets 3 short, 3 medium, then long orders', () => {
  for (const n of COUNTS) {
    for (const m of runs(n, 50)) {
      m.orders.forEach((list, s) => {
        assert.equal(list.length, m.hunger[s]);
        assert.deepEqual(list.map(levelOf), list.map((_, k) => (k < 3 ? 'short' : k < 6 ? 'medium' : 'long')));
      });
    }
  }
});

test('capitals and spaces are ignored; a missing letter is wrong', () => {
  assert.equal(G.backwards('cheese crackers'), 'srekcarc eseehc');
  for (const ok of ['cheese crackers', 'Cheese Crackers', 'CHEESECRACKERS', ' cheese  crackers ', 'cheese. crackers']) assert.ok(G.isRight(ok, 'cheese crackers'), ok);
  for (const no of ['cheese cracker', 'chese crackers', 'crackers cheese', 'srekcarc eseehc', '', '   ']) assert.ok(!G.isRight(no, 'cheese crackers'), no);
});

test('a miss fills the sphere and scores nothing', () => {
  let m = G.startFeeding(G.play(G.newMatch(seeded(1), people(2))));
  m = G.answer(m, 'nope');
  m = G.answer(m, null);
  assert.deepEqual(m.answers[0], [{ said: 'nope', right: false }, { said: null, right: false }]);
  assert.equal(G.points(m)[0], 0);
  assert.equal(m.clock, G.CLOCK);
  while (m.stage === 'feeding') m = G.answer(m, null);
  assert.equal(m.answers[0].length, m.hunger[0]);
  assert.equal(m.stage, 'full');
  assert.throws(() => G.answer(m, 'taco'));
});

test('if everyone gets everything right, the hungriest sphere wins', () => {
  for (const n of [2, 3, 4, 5]) {
    for (const m of runs(n, 40)) {
      const end = playTurns(m, () => true);
      assert.equal(end.stage, 'finished');
      assert.equal(end.winner, m.hunger.indexOf(Math.max(...m.hunger)));
    }
  }
});

test('only the players tied for the most play the bonus round', () => {
  const end = playTurns(G.newMatch(seeded(4), people(4)), (s, k) => k < [5, 2, 5, 4][s]);
  assert.equal(end.stage, 'bonusReady');
  assert.deepEqual(end.bonus.seats, [0, 2]);
  assert.equal(G.activeSeat(end), 0);
});

test('bonus round: equal letter counts, and the fastest right answer wins', () => {
  for (const n of COUNTS) {
    let m = tiedMatch(n);
    assert.equal(new Set(m.bonus.orders.map(G.letters)).size, 1);
    assert.ok(m.bonus.orders.every((l) => LUNCHES.long.includes(l)));
    assert.equal(G.timeToBeat(m), null);
    for (let s = 0; s < n; s++) {
      assert.equal(G.activeSeat(m), s);
      m = bonusAnswer(m, s !== 0, 9000 - s * 100); // seat 0 is wrong; the last seat is fastest
      if (s > 0 && s < n - 1) assert.equal(G.timeToBeat(m), 9000 - s * 100);
    }
    assert.equal(m.stage, 'finished');
    assert.equal(m.winner, n - 1);
  }
});

test('bonus round: all misses means the same players go again, with new orders', () => {
  for (const n of COUNTS) {
    let m = tiedMatch(n);
    for (let round = 0; round < 8; round++) {
      const before = m.bonus.orders;
      for (let s = 0; s < n; s++) m = bonusAnswer(m, false, 3000);
      assert.equal(m.stage, 'bonusReady');
      assert.ok(m.bonus.again);
      assert.equal(m.bonus.seats.length, n);
      assert.equal(new Set(m.bonus.orders.map(G.letters)).size, 1);
      assert.equal(new Set(m.bonus.orders).size, n);
      if (n < 6) assert.ok(m.bonus.orders.every((l) => !before.includes(l)));
    }
  }
});

test('bonus round: a dead heat is replayed by the players in it', () => {
  let m = tiedMatch(3);
  m = bonusAnswer(m, true, 4000);
  m = bonusAnswer(m, true, 5000);
  m = bonusAnswer(m, true, 4000);
  assert.equal(m.stage, 'bonusReady');
  assert.deepEqual(m.bonus.seats, [0, 2]);
});

test('the lunch list follows its own rules', () => {
  assert.equal(new Set(ALL).size, ALL.length);
  for (const l of ALL) {
    assert.match(l, /^[a-z]+( [a-z]+)*$/);
    assert.notEqual(G.clean(l), G.backwards(G.clean(l)), `${l} reads the same both ways`);
  }
  assert.ok(LUNCHES.short.length >= 18 && LUNCHES.medium.length >= 18 && LUNCHES.long.length >= 14 + 6);
  const sizes = LUNCHES.long.map(G.letters);
  assert.ok(sizes.some((x) => sizes.filter((y) => y === x).length >= 6));
  const most = (k) => Math.max(...LUNCHES[k].map(G.letters));
  const least = (k) => Math.min(...LUNCHES[k].map(G.letters));
  assert.ok(most('short') < least('medium') && most('medium') <= least('long'));
});

test('the title screen’s pictures exist', () => {
  for (const src of TITLE_FOOD) assert.ok(existsSync(new URL(src, new URL('../feedluncher/', import.meta.url))), src);
});

test('every saved state survives a trip through JSON', () => {
  for (const n of COUNTS) {
    const check = (m) => { assert.deepEqual(viaJson(m), m); assert.ok(G.matchOk(viaJson(m)), m.stage); };
    const start = G.newMatch(seeded(n), people(n));
    check(start);
    let m = playTurns(start, (_, k) => k < 5, seeded(2), check);
    for (let s = 0; s < n; s++) { check(G.startFeeding(m)); m = bonusAnswer(m, s === 1, 4000); check(m); }
    assert.equal(m.winner, 1);
  }
});

test('a broken saved game is turned away', () => {
  const m = G.newMatch(seeded(1), people(3));
  for (const bad of [null, {}, { ...m, stage: 'x' }, { ...m, seat: 3 }, { ...m, hunger: [6, 7] }, { ...m, clock: 0 }, { ...m, stage: 'bonus' }, { ...m, orders: [['x'], [], []] }]) {
    assert.ok(!G.matchOk(bad));
  }
});
