import test from 'node:test';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as G from '../poisondrink/js/game.js';
import { DRINK_NAMES, ALL_ART } from '../poisondrink/js/drinks.js';
import { sceneLayout } from '../poisondrink/js/layout.js';
import { seeded, people, COUNTS, near, viaJson } from './helpers.js';

const seats = (n) => people(n).map((_, i) => i);
const ready = (n, rng = seeded(1), starter = 0) => G.startSipping(G.newRound(rng, seats(n), starter));
const safeSpot = (r) => r.drinks.findIndex((_, i) => r.sipped[i] === null && !r.poisons.includes(i));
const poisonSpot = (r) => r.poisons.find((p) => r.sipped[p] === null);

test('every drink has a name', () => assert.deepEqual([...G.DRINKS].sort(), Object.keys(DRINK_NAMES).sort()));

test('every picture exists', () => {
  for (const src of ALL_ART) assert.ok(existsSync(new URL(`../poisondrink/${src}`, import.meta.url)), src);
});

test('the bar: six drinks for every poisoned one, one fewer poisoned than players', () => {
  const rng = seeded(3);
  for (const n of COUNTS) {
    for (let i = 0; i < 200; i++) {
      const r = G.newRound(rng, seats(n), 0);
      assert.equal(r.drinks.length, G.barSize(n));
      assert.equal(new Set(r.drinks).size, r.drinks.length, 'no two the same');
      assert.equal(new Set(r.poisons).size, n - 1);
      assert.deepEqual(G.applySwaps(r.from, r.shuffle), r.drinks);
    }
  }
  assert.deepEqual(COUNTS.map(G.barSize), [6, 12, 18, 24, 30]);
});

test('the bar: any of the 30 drinks can turn up, equally often, whatever the number of players', () => {
  const rng = seeded(5);
  const rounds = 6000;
  for (const n of COUNTS) {
    const seen = Object.fromEntries(G.DRINKS.map((d) => [d, 0]));
    for (let i = 0; i < rounds; i++) for (const d of G.newRound(rng, seats(n), 0).drinks) seen[d]++;
    for (const [d, times] of Object.entries(seen)) assert.ok(near(times / rounds, G.barSize(n) / 30, 0.03), `${n} players: ${d}`);
  }
});

test('the bar changes every round: drinks only come back when there are too few others', () => {
  const rng = seeded(6);
  for (const n of COUNTS) {
    const size = G.barSize(n);
    let m = G.newMatch(rng, people(n));
    const a = m.round.drinks;
    m = { ...m, round: { ...m.round, phase: 'over', winner: 0 } };
    for (const next of [G.recordRound(m, rng), G.newMatch(rng, people(n), a)]) {
      const b = next.round.drinks;
      assert.equal(new Set(b).size, size);
      assert.equal(b.filter((d) => a.includes(d)).length, Math.max(0, 2 * size - 30), `${n} players`);
    }
  }
});

test('no sipping while the sea monster is busy', () => assert.throws(() => G.sip(G.newRound(seeded(1), [0, 1], 0), 0)));

test('a safe sip passes the turn; a sipped drink changes nothing', () => {
  const r = ready(3);
  const at = safeSpot(r);
  const a = G.sip(r, at);
  assert.deepEqual([a.outcome, a.round.turn, a.round.sipped[at]], ['safe', 1, 0]);
  const b = G.sip(a.round, at);
  assert.equal(b.outcome, 'already');
  assert.equal(b.round, a.round);
});

test('two players: one poisoned drink, and sipping it loses the round', () => {
  const r = ready(2);
  assert.equal(r.poisons.length, 1);
  const { round } = G.sip(r, poisonSpot(r));
  assert.deepEqual([round.phase, round.winner], ['over', 1]);
});

test('more players: the poisoned are out, the rest sip on, last one standing wins', () => {
  let r = ready(4);
  r = G.sip(r, poisonSpot(r)).round;
  assert.deepEqual([r.phase, r.out, r.turn, G.poisonsLeft(r)], ['sipping', [0], 1, 2]);
  r = G.sip(r, safeSpot(r)).round; // 1 is safe
  r = G.sip(r, poisonSpot(r)).round; // 2 is out
  r = G.sip(r, safeSpot(r)).round; // 3 is safe, then back round to 1, skipping 0
  assert.equal(r.turn, 1);
  r = G.sip(r, poisonSpot(r)).round;
  assert.deepEqual([r.phase, r.winner, r.out], ['over', 3, [0, 2, 1]]);
});

test('the first sipper moves round the table', () => {
  const rng = seeded(4);
  let m = G.newMatch(rng, people(4));
  const first = m.round.starter;
  m = G.recordRound({ ...m, round: { ...m.round, phase: 'over', winner: 0 } }, rng);
  assert.equal(m.round.starter, (first + 1) % 4);
});

test('whole matches always finish, and every state can be saved', () => {
  const rng = seeded(6);
  for (const n of COUNTS) {
    for (let g = 0; g < 200; g++) {
      let m = G.newMatch(rng, people(n));
      while (m.stage === 'rounds') {
        let r = G.startSipping(m.round);
        while (r.phase !== 'over') r = G.sip(r, Math.floor(rng() * r.drinks.length)).round;
        m = viaJson({ ...m, round: r });
        assert.ok(G.matchOk(m));
        m = G.recordRound(m, rng);
      }
      assert.ok(m.score[m.winner] >= 1 && G.matchOk(m));
    }
  }
});

test('fairness: two players are 50/50 every round; every seat wins about as often over a match', () => {
  const rng = seeded(7);
  let first = 0;
  for (let i = 0; i < 40000; i++) {
    let r = ready(2, rng);
    while (r.phase !== 'over') r = G.sip(r, Math.floor(rng() * 6)).round;
    first += r.winner === 0;
  }
  assert.ok(near(first / 40000, 0.5, 0.01), `${first}`);
  for (const n of [3, 4, 5, 6]) {
    const wins = Array(n).fill(0);
    for (let g = 0; g < 5000; g++) {
      let m = G.newMatch(rng, people(n));
      while (m.stage === 'rounds') {
        let r = G.startSipping(m.round);
        while (r.phase !== 'over') r = G.sip(r, Math.floor(rng() * r.drinks.length)).round;
        m = G.recordRound({ ...m, round: r }, rng);
      }
      wins[m.winner]++;
    }
    for (const w of wins) assert.ok(near(w / 5000, 1 / n, 0.03), `${n} players: ${wins}`);
  }
});

test('the bar fits the screen, and the tap areas are big enough and never overlap', () => {
  for (const count of COUNTS.map(G.barSize)) {
    for (const [w, h] of [[375, 640], [375, 390], [390, 560], [430, 720], [320, 430], [1200, 800]]) {
      const L = sceneLayout(w, h, count);
      assert.equal(L.slots.length, count);
      assert.ok(L.canopy + L.bar <= h, `${count} drinks at ${w}x${h}: ${L.canopy + L.bar}`);
      const boxes = L.slots.map((s) => ({
        l: s.left + s.hit.left, r: s.left + s.hit.left + s.hit.width,
        t: s.top + s.hit.top, b: s.top + s.hit.top + s.hit.height,
      }));
      for (const [i, a] of boxes.entries()) {
        assert.ok(a.r - a.l >= 43 && a.b - a.t >= 43, `${count} at ${w}x${h}: ${a.r - a.l} by ${a.b - a.t}`);
        assert.ok(a.l >= 0 && a.r <= w);
        for (const b of boxes.slice(i + 1)) {
          assert.ok(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1, `${count} at ${w}x${h}: overlap`);
        }
      }
    }
  }
});
