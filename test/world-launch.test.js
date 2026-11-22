import assert from 'node:assert/strict';
import test from 'node:test';
import { isFullscreenLaunch, launchMissionId } from '../src/world/launch.js';

test('TV launch routes recognize play.html and launch query variants', () => {
  assert.equal(isFullscreenLaunch('/play.html', ''), true);
  assert.equal(isFullscreenLaunch('/tgg/play.html', ''), true);
  assert.equal(isFullscreenLaunch('/play.html/', ''), true);
  assert.equal(isFullscreenLaunch('/world.html', '?launch=full'), true);
  assert.equal(isFullscreenLaunch('/world.html', '?play=1'), true);
  assert.equal(isFullscreenLaunch('/world.html', ''), false);
  assert.equal(isFullscreenLaunch('/world.html', '?launch=windowed'), false);
});

test('direct play routes to the first unfinished implemented mission', () => {
  const missions = [
    { id: 'm1-02', chapterId: 'ch1', order: 2, status: 'implemented' },
    { id: 'm1-01', chapterId: 'ch1', order: 1, status: 'implemented' },
    { id: 'm2-01', chapterId: 'ch2', order: 1, status: 'implemented' },
    { id: 'm9-01', chapterId: 'ch9', order: 1, status: 'designed' },
  ];
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m1-01'] } }, missions), 'm1-02');
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m1-01', 'm1-02'] } }, missions), 'm2-01');
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m1-01', 'm1-02', 'm2-01'] } }, missions), 'm2-01');
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m2-01', 'm1-01', 'm1-02'] } }, missions), 'm2-01');
  assert.equal(launchMissionId(null, missions), 'm1-01');
});

test('a completed career resumes its latest mission instead of the opening', () => {
  const missions = [
    { id: 'm1-01', chapterId: 'ch1', order: 1, status: 'implemented' },
    { id: 'm1-02', chapterId: 'ch1', order: 2, status: 'implemented' },
    { id: 'm2-01', chapterId: 'ch2', order: 1, status: 'implemented' },
    { id: 'm2-02', chapterId: 'ch2', order: 2, status: 'implemented' },
  ];
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m1-01', 'm1-02', 'm2-01', 'm2-02'] } }, missions), 'm2-02');
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m2-02', 'm1-01', 'm2-01', 'm1-02'] } }, missions), 'm2-02');
  // A career that skipped the opening must not route backward to it.
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m2-01', 'm2-02'] } }, missions), 'm2-02');
  // One currently completed mission still advances to the next one.
  assert.equal(launchMissionId({ progress: { missionsCompleted: ['m1-01'] } }, missions), 'm1-02');
});
