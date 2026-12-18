/**
 * Wave 48 — W5-39 jump buffering and W5-40 coyote time.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COYOTE_MS, JUMP_BUFFER_MS, MOVEMENT_SOURCE } from '../src/game/movement.js';

const evaluate = () => new Function(
  `${MOVEMENT_SOURCE}; return { jumpBufferActive, coyoteActive, shouldJump };`,
)();

test('the constraints are the documented values', () => {
  assert.equal(JUMP_BUFFER_MS, 120);
  assert.equal(COYOTE_MS, 100);
});

test('a jump stays buffered for 120 ms', () => {
  const { jumpBufferActive } = evaluate();
  assert.equal(jumpBufferActive(1000, 1000), true);
  assert.equal(jumpBufferActive(1000, 1120), true, 'the boundary is inclusive');
  assert.equal(jumpBufferActive(1000, 1121), false);
  assert.equal(jumpBufferActive(-1e9, 0), false, 'the sentinel is a very old press');
  assert.equal(jumpBufferActive(Number.NaN, 0), false);
});

test('coyote grace lasts 100 ms after leaving the ground', () => {
  const { coyoteActive } = evaluate();
  assert.equal(coyoteActive(500, 500), true);
  assert.equal(coyoteActive(500, 600), true);
  assert.equal(coyoteActive(500, 601), false);
  assert.equal(coyoteActive(Number.NaN, 600), false);
});

test('a buffered press jumps on the ground or inside coyote time', () => {
  const { shouldJump } = evaluate();
  assert.equal(shouldJump(true, 1000, -1e9, 1000), true, 'grounded, fresh press');
  assert.equal(shouldJump(false, 1000, 950, 1000), true, 'airborne but within coyote grace');
  assert.equal(shouldJump(false, 1000, 880, 1000), false, 'grace expired');
  assert.equal(shouldJump(true, 800, -1e9, 1000), false, 'press expired');
  assert.equal(shouldJump(true, -1e9, -1e9, 1000), false, 'no press');
});
