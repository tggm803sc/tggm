import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeededRandom } from '../src/random.js';

test('seeded world generation is repeatable', () => {
  const first = createSeededRandom(861306);
  const second = createSeededRandom(861306);
  assert.deepEqual(Array.from({ length: 64 }, first), Array.from({ length: 64 }, second));
});

test('seeded generators are independent and produce values in [0, 1)', () => {
  const a = createSeededRandom(7);
  const b = createSeededRandom(8);
  const aFirst = a();
  b();
  assert.equal(aFirst, createSeededRandom(7)());
  for (let i = 0; i < 100; i += 1) {
    const value = a();
    assert.ok(value >= 0 && value < 1);
  }
});
