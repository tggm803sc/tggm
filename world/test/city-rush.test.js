import test from 'node:test';
import assert from 'node:assert/strict';
import {
  endRush,
  readRush,
  recordRushFare,
  rushGrade,
  rushSummary,
  rushUnlocked,
  scoreFare,
  startRush,
} from '../src/world/city-rush.js';
import { completeRide, readTransport } from '../src/world/transportation.js';

function makeSave(xp = 0) {
  const transport = { ...readTransport({}), xp };
  return {
    format: 'tgg-world-save',
    version: 1,
    slot: 'slot-1',
    profile: { id: 'p-1', name: 'Test Driver', careerId: 'music-producer', cash: 5000, reputation: 0, xp: 0 },
    progress: { level: 1, xp: 0, missionsCompleted: [], missionsUnlocked: [], districtsUnlocked: [] },
    world: { day: 1, hour: 12, phone: {}, transport },
    settings: {},
    releases: [],
    createdAt: 0,
    modified: 0,
    playSeconds: 0,
  };
}

test('City Rush is playable on a brand-new career instead of at level 10', () => {
  assert.equal(rushUnlocked(makeSave(0)), true);
  assert.equal(rushUnlocked(makeSave(120000)), true);
  const started = startRush(makeSave(0), { day: 1, hour: 12 });
  assert.equal(started.ok, true);
  assert.equal(started.active.fares, 0);
  assert.equal(startRush(started.save).ok, false, 'still one run at a time');
});

test('a run starts with the clock, a target and no previous score', () => {
  const started = startRush(makeSave(2600), { day: 2, hour: 20, at: 1000 });
  assert.equal(started.ok, true);
  assert.equal(started.active.remaining, 210);
  assert.equal(started.active.target, 5);
  assert.equal(started.active.streak, 0);
  assert.equal(started.active.score, 0);
  assert.equal(startRush(started.save).ok, false);
});

test('a clean early delivery outscores a late dirty one', () => {
  const fast = scoreFare({ elapsedSeconds: 60, estimateSeconds: 200, collisions: 0, satisfaction: 95, streak: 0 });
  const slow = scoreFare({ elapsedSeconds: 400, estimateSeconds: 200, collisions: 3, satisfaction: 60, streak: 0 });
  assert.ok(fast.points > slow.points);
  assert.equal(fast.onTime, true);
  assert.equal(slow.onTime, false);
  assert.equal(fast.clean, 150);
  assert.equal(fast.multiplier, 1);
  assert.ok(scoreFare({ elapsedSeconds: 60, estimateSeconds: 200, satisfaction: 95, streak: 3 }).multiplier > 1);
});

test('fares accumulate the run score and grow the streak', () => {
  const started = startRush(makeSave(2600), { day: 2, hour: 20, at: 1000 }).save;
  const first = recordRushFare(started, { elapsedSeconds: 60, estimateSeconds: 200, collisions: 0, satisfaction: 95, at: 2000 });
  assert.equal(first.ok, true);
  assert.equal(first.finished, false);
  assert.equal(first.streak, 1);
  assert.equal(first.fares, 1);
  assert.ok(first.score > 0);
  assert.equal(first.remaining, 150);
  const second = recordRushFare(first.save, { elapsedSeconds: 60, estimateSeconds: 200, collisions: 0, satisfaction: 95, at: 2100 });
  assert.equal(second.streak, 2);
  assert.ok(second.points > first.points);
  assert.ok(second.score > first.score);
});

test('a late fare breaks the streak but still scores', () => {
  const started = startRush(makeSave(2600), { day: 2, hour: 20, at: 1000 }).save;
  const first = recordRushFare(started, { elapsedSeconds: 30, estimateSeconds: 200, satisfaction: 95, at: 2000 });
  const late = recordRushFare(first.save, { elapsedSeconds: 900, estimateSeconds: 100, satisfaction: 90, at: 3000 });
  assert.equal(first.streak, 1);
  assert.equal(late.streak, 0);
  assert.ok(late.points > 0);
});

test('the run finishes after the target number of fares and banks the best score', () => {
  let save = startRush(makeSave(2600), { day: 2, hour: 20, at: 1000 }).save;
  let last = null;
  for (let i = 0; i < 5; i += 1) {
    last = recordRushFare(save, { elapsedSeconds: 20, estimateSeconds: 200, satisfaction: 95, at: 2000 + i });
    save = last.save;
  }
  assert.equal(last.finished, true);
  assert.equal(readRush(save).active, null);
  assert.ok(readRush(save).best > 0);
  assert.equal(readRush(save).runs, 1);
  assert.equal(last.grade.length, 1);
  assert.equal(rushGrade(0), '—');
  assert.equal(rushGrade(12000), 'S');
});

test('ending a run early keeps the score toward the best', () => {
  const started = startRush(makeSave(2600), { day: 2, hour: 20 }).save;
  const scored = recordRushFare(started, { elapsedSeconds: 60, estimateSeconds: 200, satisfaction: 90 }).save;
  const ended = endRush(scored, { reason: 'Player quit' });
  assert.equal(ended.ok, true);
  assert.equal(readRush(ended.save).active, null);
  assert.equal(readRush(ended.save).best, ended.score);
  assert.equal(readRush(ended.save).history[0].reason, 'Player quit');
});

test('arcade scoring never touches the realistic fare economy', () => {
  const save = makeSave(2600);
  const paid = completeRide(save, { fromId: 'studio-808', toId: 'the-crown', satisfaction: 90, at: 1000 });
  assert.equal(paid.ok, true);
  assert.equal(paid.save.world.cityRush, undefined);
  assert.equal(readRush(paid.save).best, 0);
  // …and a rush run never moves the driver's rating or earnings.
  const started = startRush(save, { day: 2, hour: 20 }).save;
  const rushed = recordRushFare(started, { elapsedSeconds: 30, estimateSeconds: 200, satisfaction: 99 });
  assert.equal(readTransport(rushed.save).rides, 0);
  assert.equal(rushed.save.profile.cash, 5000);
});

test('the arcade card reports the live run or the best run when idle', () => {
  const save = makeSave(2600);
  const idle = rushSummary(save);
  assert.equal(idle.unlocked, true);
  assert.equal(idle.active, null);
  assert.equal(idle.target, 5);
  const live = rushSummary(startRush(save, { day: 2, hour: 20 }).save);
  assert.equal(live.active.remaining, 210);
  assert.equal(live.remaining, 210);
});
