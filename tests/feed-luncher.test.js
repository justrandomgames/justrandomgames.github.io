import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as G from '../feedluncher/js/game.js';
import { LUNCHES, TITLE_FOOD, picture } from '../feedluncher/js/lunches.js';
import { seeded, people, COUNTS, near, viaJson } from './helpers.js';

const runs = (n, count = 300) => Array.from({ length: count }, (_, i) => G.newMatch(seeded(i * 31 + n), people(n)));
const wrong = ({ foods, wants }) => foods.find((f) => f !== wants);

/** Plays every normal turn. right(seat, order) says whether a guess is right. */
function playTurns(match, right, rng = seeded(5), each = () => {}) {
  let m = G.play(match);
  each(m);
  for (;;) {
    const order = m.stage === 'feeding' && G.currentOrder(m);
    if (m.stage === 'ready') m = G.startFeeding(m);
    else if (order) m = G.launch(m, right(m.seat, m.launched[m.seat].length) ? order.wants : wrong(order));
    else if (m.stage === 'full') m = G.next(m, rng);
    else return m;
    each(m);
  }
}
/** Everyone level after the normal turns. */
const tiedMatch = (n, seed = 3) => playTurns(G.newMatch(seeded(seed), people(n)), (_, k) => k < 2, seeded(seed));

/** A whole game with every choice made by `choose(foods still free)`. */
function playOut(rng, n, choose) {
  let m = G.play(G.newMatch(rng, people(n)));
  while (m.stage !== 'finished') {
    if (m.stage === 'feeding') m = G.launch(m, choose(G.currentOrder(m).foods));
    else if (m.stage === 'bonus') m = G.pick(m, choose(m.bonus.foods.filter((f) => !m.bonus.picks.includes(f))));
    else m = m.stage === 'full' ? G.next(m, rng) : G.startFeeding(m);
  }
  return m;
}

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

test('every order offers three foods and wants one of them, with no food twice in a turn', () => {
  for (const n of COUNTS) {
    for (const m of runs(n, 100)) {
      m.orders.forEach((list, s) => {
        assert.equal(list.length, m.hunger[s]);
        list.forEach((o) => { assert.equal(o.foods.length, 3); assert.ok(o.foods.includes(o.wants)); });
        const offered = list.flatMap((o) => o.foods);
        assert.equal(new Set(offered).size, offered.length);
      });
    }
  }
});

test('each of the three foods is wanted equally often', () => {
  const count = [0, 0, 0];
  for (const m of runs(6, 400)) m.orders.flat().forEach((o) => { count[o.foods.indexOf(o.wants)] += 1; });
  const total = count.reduce((a, b) => a + b);
  count.forEach((c) => assert.ok(near(c / total, 1 / 3, 0.015), `${c / total}`));
});

test('every seat is equally likely to win, however anyone chooses', () => {
  const random = seeded(77);
  const ways = { first: (foods) => foods[0], random: (foods) => foods[Math.floor(random() * foods.length)] };
  for (const [way, choose] of Object.entries(ways)) {
    for (const n of COUNTS) {
      const wins = Array(n).fill(0);
      const games = 4000;
      for (let i = 0; i < games; i++) wins[playOut(seeded(i * 17 + n), n, choose).winner] += 1;
      wins.forEach((w, s) => assert.ok(near(w / games, 1 / n, 0.035), `${way}, ${n} players, seat ${s}: ${w / games}`));
    }
  }
});

test('a wrong guess fills the sphere and scores nothing', () => {
  let m = G.startFeeding(G.play(G.newMatch(seeded(1), people(2))));
  const first = G.currentOrder(m);
  assert.throws(() => G.launch(m, LUNCHES.find((l) => !first.foods.includes(l))));
  m = G.launch(m, wrong(first));
  m = G.launch(m, G.currentOrder(m).wants);
  assert.deepEqual(G.guesses(m, 0), [false, true]);
  assert.deepEqual(G.points(m), [1, 0]);
  while (m.stage === 'feeding') m = G.launch(m, wrong(G.currentOrder(m)));
  assert.equal(m.launched[0].length, m.hunger[0]);
  assert.equal(m.stage, 'full');
  assert.throws(() => G.launch(m, first.wants));
});

test('most right guesses wins', () => {
  for (const n of COUNTS) {
    const end = playTurns(G.newMatch(seeded(n), people(n)), (s, k) => k < (s === 1 ? 4 : 2));
    assert.equal(end.stage, 'finished');
    assert.equal(end.winner, 1);
    assert.equal(end.bonus, null);
  }
});

test('only the players tied for the most play the bonus round', () => {
  const end = playTurns(G.newMatch(seeded(4), people(4)), (s, k) => k < [5, 2, 5, 4][s]);
  assert.equal(end.stage, 'bonusReady');
  assert.deepEqual(end.bonus.seats, [0, 2]);
  assert.equal(G.activeSeat(G.startFeeding(end)), 0);
});

test('bonus round: a different food each, and whoever has the wanted one wins', () => {
  for (const n of COUNTS) {
    for (let seed = 0; seed < 30; seed++) {
      let m = G.startFeeding(tiedMatch(n, seed));
      const { foods, wants } = m.bonus;
      assert.equal(new Set(foods).size, n);
      for (let s = 0; s < n; s++) {
        assert.equal(G.activeSeat(m), s);
        if (s > 0) assert.throws(() => G.pick(m, foods[0]));
        m = G.pick(m, foods[s]);
      }
      assert.equal(m.stage, 'finished');
      assert.equal(m.winner, foods.indexOf(wants));
    }
  }
});

test('the lunch list follows its own rules', () => {
  assert.ok(LUNCHES.length >= G.CHOICES * Math.max(...G.HUNGER));
  for (const l of LUNCHES) {
    assert.match(l, /^[a-z]+( [a-z]+)*$/);
    assert.notEqual(l, G.backwards(l), `${l} reads the same both ways`);
    assert.ok(existsSync(new URL(picture(l), new URL('../feedluncher/', import.meta.url))), picture(l));
  }
  assert.equal(new Set(LUNCHES.map(picture)).size, LUNCHES.length);
  assert.ok(TITLE_FOOD.every((l) => LUNCHES.includes(l)));
});

test('every saved state survives a trip through JSON', () => {
  for (const n of COUNTS) {
    const check = (m) => { assert.deepEqual(viaJson(m), m); assert.ok(G.matchOk(viaJson(m)), m.stage); };
    const start = G.newMatch(seeded(n), people(n));
    check(start);
    check(playTurns(start, (s, k) => k < (s === 1 ? 4 : 2), seeded(2), check)); // won outright
    let m = G.startFeeding(playTurns(start, (_, k) => k < 2, seeded(2), check));
    for (const f of m.bonus.foods) { check(m); m = G.pick(m, f); }
    check(m);
  }
});

test('a broken saved game is turned away, and so is one from the typing version', () => {
  const m = G.newMatch(seeded(1), people(3));
  const typing = { ...m, orders: m.hunger.map((h) => Array(h).fill('taco')), answers: [[], [], []], launched: undefined, clock: 15_000 };
  for (const bad of [null, {}, typing, { ...m, stage: 'x' }, { ...m, seat: 3 }, { ...m, hunger: [6, 7] }, { ...m, stage: 'bonus' }, { ...m, orders: [['x'], [], []] }]) {
    assert.ok(!G.matchOk(bad));
  }
});
