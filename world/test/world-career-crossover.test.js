import assert from 'node:assert/strict';
import test from 'node:test';
import { careerCrossoverBoard } from '../src/world/career-crossover.js';
import { switchCareer } from '../src/world/careers.js';
import { missionById } from '../src/world/data/story.js';
import { missionAvailable } from '../src/world/progression.js';

const festival = 'm4-04-meridian-festival';
const producer = 'm4-22-producer-room';
const dj = 'm4-23-dj-booth';

function career({ completed = [], open = false, xp = 0 } = {}) {
  return {
    profile: { careerId: 'producer', cash: 1100 },
    progress: { missionsCompleted: completed },
    world: { day: 7, career: { careerId: 'producer', xp }, careers: { dj: { xp: 121 } }, story: { flags: { 'festival-open': open } } },
  };
}

test('the board shows the seven authored roles without writing or opening the festival early', () => {
  const save = career();
  const before = structuredClone(save);
  const board = careerCrossoverBoard(save);
  assert.equal(board.rows.length, 7);
  assert.equal(new Set(board.rows.map((row) => row.id)).size, 7);
  assert.ok(board.rows.every((row) => row.status === 'locked'));
  assert.equal(board.rows.find((row) => row.active).id, producer);
  const parked = board.rows.find((row) => row.id === dj);
  assert.equal(parked.xp, 121);
  assert.equal(parked.active, false);
  assert.equal(parked.status, 'locked');
  assert.equal(parked.reason, missionAvailable(save, missionById(dj)).reason);
  assert.equal(board.finale.title, 'The Last Twenty');
  assert.equal(board.finale.status, 'locked');
  assert.deepEqual(save, before);
});

test('XP, story opening, active career and the authored shared finale are distinct gates', () => {
  const work = career({ completed: [festival], open: true, xp: 119 });
  const row = (save, id) => careerCrossoverBoard(save).rows.find((entry) => entry.id === id);
  assert.equal(row(work, producer).status, 'locked');
  assert.equal(row(work, producer).requiredXp, 120);
  assert.match(row(work, producer).reason, /Earn 120/);
  const noFlag = career({ completed: [festival], open: false, xp: 121 });
  assert.equal(row(noFlag, producer).status, 'locked');
  const ready = career({ completed: [festival], open: true, xp: 121 });
  assert.equal(row(ready, producer).status, 'ready');
  assert.equal(row(ready, dj).status, 'locked');
  assert.match(row(ready, dj).reason, /Switch to DJ/);
  const switched = switchCareer(ready, 'dj', { at: 1 }).save;
  assert.equal(row(switched, producer).status, 'locked');
  assert.equal(row(switched, dj).status, 'ready');
  assert.equal(row(switched, dj).xp, 121);
  assert.equal(careerCrossoverBoard(switched).finale.status, 'locked');
  assert.match(careerCrossoverBoard(switched).finale.reason, /one Act 4 career chapter/);
  const won = career({ completed: [festival, dj], open: true });
  const board = careerCrossoverBoard(won);
  assert.equal(board.completed, 1);
  assert.equal(board.rows.find((entry) => entry.id === dj).status, 'complete');
  assert.equal(board.finale.status, 'ready');
  assert.equal(careerCrossoverBoard({ ...won, progress: { missionsCompleted: [festival, dj, 'm4-28-last-twenty'] } }).finale.status, 'complete');
});
