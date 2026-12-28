import assert from 'node:assert/strict';
import test from 'node:test';
import { distribution, resonanceWeights } from '../src/data/resonance.mjs';

test('resonance interpolation and tier offsets at both boundaries', () => {
  for (const [amp, offset, weights] of [
    [9999, 0, [2001, 6499, 1000, 500, 0]],
    [10000, 0, [2000, 6500, 1000, 500, 0]],
    [10001, 0, [2000, 6500, 1001, 500, 0]],
    [10950, 0, [1810, 6073, 1522, 548, 47]],
    [19999, 0, [0, 2000, 6499, 1000, 500]],
    [20000, 1, [2000, 6500, 1000, 500, 0]],
    [20001, 1, [2000, 6500, 1001, 500, 0]],
    [21670, 1, [1666, 5749, 1918, 583, 83]],
  ]) assert.deepEqual(resonanceWeights(amp), { offset, weights });
});

test('inclusive rolls, tail assignment and guide example', () => {
  const rows = distribution(21670, 0);
  assert.equal(rows[0].f, 10000 / 10001);
  assert.equal(rows[1].c, 1667 / 10001);
  assert.equal(rows.at(-1).c, 84 / 10001);
  const mean = distribution(15000, 8000).reduce((sum, v) => sum + v.x * v.f, 0);
  assert.equal(mean.toFixed(6), '2.199910');
});

test('both distributions sum to one over the entire input range', () => {
  for (let amp = 0; amp <= 100000; amp++) {
    const rows = distribution(amp, amp % 10001);
    for (const key of ['c', 'f']) {
      assert.ok(rows.every(row => row[key] >= 0));
      assert.ok(Math.abs(rows.reduce((sum, row) => sum + row[key], 0) - 1) < 1e-12);
    }
  }
});
