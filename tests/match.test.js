import test from 'node:test';
import assert from 'node:assert/strict';
import { newTable, award, nextSeat, tableOk } from '../js/shared/match.js';
import { people } from './helpers.js';

const play = (n, winners) => winners.reduce(award, newTable(people(n)));

test('turns go round the table and skip missing seats', () => {
  assert.equal(nextSeat([0, 1], 0), 1);
  assert.equal(nextSeat([0, 1], 1), 0);
  assert.equal(nextSeat([0, 2, 5], 2), 5);
  assert.equal(nextSeat([0, 2, 5], 5), 0);
  assert.equal(nextSeat([1, 4], 2), 4); // seat 2 just went out
});

test('2 to 6 players only', () => {
  assert.throws(() => newTable(people(1)));
  assert.throws(() => newTable(people(7)));
});

test('three rounds, all played, 1 point each', () => {
  const two = play(2, [0, 0]);
  assert.equal(two.stage, 'rounds');
  assert.equal(two.roundNumber, 3);
  const done = award(two, 1);
  assert.deepEqual([done.stage, done.winner, done.score], ['finished', 0, [2, 1]]);
});

test('three different winners play a decider, and only they play it', () => {
  const m = play(5, [4, 0, 2]);
  assert.deepEqual([m.stage, m.decider, m.playing, m.roundNumber], ['rounds', true, [0, 2, 4], 4]);
  const done = award(m, 2);
  assert.deepEqual([done.stage, done.winner, done.score], ['finished', 2, [1, 0, 2, 0, 1]]);
  assert.ok(tableOk(done));
});

test('two wins out of three needs no decider, however many play', () => {
  assert.equal(play(6, [5, 1, 5]).winner, 5);
});
