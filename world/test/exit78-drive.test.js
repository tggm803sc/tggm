import test from 'node:test';
import assert from 'node:assert/strict';
import { startTrial, driveTrial } from '../src/world/game/exit78-drive.js';
import { exit78Receipt, EXIT78_TRIAL } from '../src/world/exit78-race.js';

const delta = 1 / 60;
const advance = (attempt, controls, frames) => {
  for (let i = 0; i < frames; i++) attempt = driveTrial(attempt, controls, delta);
  return attempt;
};
const race = (options) => advance(advance(startTrial(options), { flash: true }, 1),
  { accelerate: true, boost: options?.nitrous }, 1000);

test('actual driving cannot start without a flash and stock and tuned use the same spawn', () => {
  const stock = startTrial(), tuned = startTrial({ tuned: true });
  assert.deepEqual(stock.car, tuned.car);
  assert.equal(advance(stock, { accelerate: true, boost: true }, 90), stock);
  const a = exit78Receipt(race({ tuned: false }).race), b = exit78Receipt(race({ tuned: true }).race);
  assert.equal(a.checkpointCount, 3);
  assert.equal(a.cashAward, 0);
  assert.ok(a.milliseconds > b.milliseconds);
});

test('trial nitrous is opt-in and limited; restart restores timer, car and gates', () => {
  const stock = startTrial(), options = { nitrous: true };
  const nos = race(options);
  assert.ok(nos.race.remaining < EXIT78_TRIAL.nitrousSeconds);
  assert.ok(exit78Receipt(nos.race).milliseconds < exit78Receipt(race({}).race).milliseconds);
  assert.deepEqual(startTrial(options).car, stock.car);
  assert.equal(startTrial(options).race.gate, 0);
  assert.equal(startTrial(options).race.seconds, 0);
});

test('leaving the course aborts with no payout or finish', () => {
  let attempt = advance(startTrial(), { flash: true }, 1);
  attempt = advance(attempt, { accelerate: true, left: true }, 600);
  assert.equal(attempt.race.phase, 'aborted');
  assert.equal(exit78Receipt(attempt.race), null);
});
