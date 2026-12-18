import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleTurnSignal } from '../src/turn-signal.js';

test('turn signals remain dark when not requested', () => {
  assert.equal(sampleTurnSignal(0.1, false), false);
  assert.equal(sampleTurnSignal(0.4, false), false);
});

test('turn signals blink with a stable duty cycle', () => {
  assert.equal(sampleTurnSignal(0.1, true), true);
  assert.equal(sampleTurnSignal(0.5, true), false);
  assert.equal(sampleTurnSignal(0.9, true), true);
  assert.equal(sampleTurnSignal(1.3, true), false);
});

test('turn signal sampling handles invalid time and bounds frequency', () => {
  assert.equal(sampleTurnSignal(Number.NaN, true), false);
  assert.equal(sampleTurnSignal(-1, true), false);
  assert.equal(sampleTurnSignal(0.1, true, Number.NaN), true);
  assert.equal(sampleTurnSignal(0.1, true, 100), true);
});

test('the player vehicle has front and rear amber indicators on both sides', async () => {
  const car = await readFile(new URL('../src/car.js', import.meta.url), 'utf8');
  assert.ok(car.includes("import { sampleTurnSignal } from './turn-signal.js'"));
  assert.ok(car.includes("[['left', -1], ['right', 1]]"));
  assert.ok(car.includes('for (const [z, y] of [[2.2, 0.72], [-2.2, 0.77]])'));
  assert.ok(car.includes('this.turnSignalMaterials.left.emissiveIntensity = leftSignal ? 3.2 : 0.08'));
  assert.ok(car.includes('this.turnSignalMaterials.right.emissiveIntensity = rightSignal ? 3.2 : 0.08'));
  assert.ok(car.includes('sampleTurnSignal(this.signalClock, Boolean(input.signalLeft ?? input.left))'));
  assert.ok(car.includes('sampleTurnSignal(this.signalClock, Boolean(input.signalRight ?? input.right))'));
});
