import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CINEMATIC_VERSION,
  addShot,
  cinematicSeen,
  createTimeline,
  creditsTimeline,
  fromJSON,
  missionCompleteTimeline,
  missionIntroTimeline,
  moveShot,
  normalizeShot,
  openingTimeline,
  playCinematic,
  removeShot,
  shotAt,
  timelineDuration,
  toJSON,
  updateShot,
  validateTimeline,
} from '../src/world/ui/cinematics.js';

const save = {
  profile: {
    name: 'Interface QA',
    careerLabel: 'Music Producer',
    level: 3,
    createdAt: 1700000000000,
  },
  origin: { hometown: 'Chester', state: 'SC', destination: 'Charlotte, NC' },
};

test('a shot is normalised rather than trusted', () => {
  const shot = normalizeShot({ title: 'TGG World', hold: 10, transition: 'hologram', camera: { move: 'orbit' } }, 0);
  assert.equal(shot.hold, 600, 'a hold below the floor is lifted to it');
  assert.equal(shot.transition, 'dissolve', 'an unknown transition falls back');
  assert.equal(shot.camera.move, 'push', 'an unknown camera move falls back');
  assert.equal(shot.id, 'shot-1');

  const long = normalizeShot({ hold: 999999 });
  assert.equal(long.hold, 12000, 'a hold above the ceiling is clamped');
});

test('a timeline reports its own structural problems', () => {
  const empty = createTimeline({ id: '', shots: [] });
  const problems = validateTimeline(empty);
  assert.ok(problems.some((line) => /id/.test(line)));
  assert.ok(problems.some((line) => /at least one shot/.test(line)));
  assert.deepEqual(validateTimeline(null), ['Not a timeline.']);

  const good = createTimeline({ id: 'ok', title: 'Ok', shots: [{ title: 'A', hold: 1400 }] });
  assert.deepEqual(validateTimeline(good), []);
});

test('the timeline reports duration and which shot is on screen', () => {
  const timeline = createTimeline({
    id: 'timing',
    shots: [
      { title: 'One', hold: 1000 },
      { title: 'Two', hold: 2000 },
    ],
  });
  assert.equal(timelineDuration(timeline), 3000);
  assert.equal(timeline.version, CINEMATIC_VERSION);

  const first = shotAt(timeline, 0);
  assert.equal(first.index, 0);
  assert.equal(first.progress, 0);

  const middle = shotAt(timeline, 1000);
  assert.equal(middle.index, 1, 'the boundary belongs to the next shot');
  assert.equal(middle.progress, 0);

  const late = shotAt(timeline, 2500);
  assert.equal(late.index, 1);
  assert.equal(late.progress, 0.75);

  assert.equal(shotAt(timeline, 999999).index, 1, 'the last shot holds the end');
  assert.equal(shotAt(createTimeline({ id: 'x' }), 10), null);
});

test('the opening is built from the save and opens on the studio signature', () => {
  const timeline = openingTimeline(save);
  assert.equal(timeline.id, 'opening');
  assert.equal(timeline.kind, 'opening');
  assert.ok(timeline.shots.length >= 4);
  assert.match(timeline.shots[0].kicker, /Tru Go Getta Productions/i);
  assert.equal(timeline.shots[0].title, 'TGG World');

  const titles = timeline.shots.map((shot) => shot.title);
  assert.ok(titles.includes('Interface QA'), 'the player name appears');
  assert.ok(titles.includes('Chester, SC'), 'the real origin appears');
  assert.ok(titles.includes('Studio 808'), 'the career card is specific to the career');
  assert.ok(timeline.shots.some((shot) => shot.voice), 'at least one beat carries a spoken line');
  assert.deepEqual(validateTimeline(timeline), []);
});

test('an unknown career still gets a card instead of an empty beat', () => {
  const timeline = openingTimeline({ profile: { name: 'Nobody', careerLabel: 'Deep Sea Diver' } });
  const card = timeline.shots.find((shot) => shot.kicker === 'Your craft');
  assert.equal(card.title, 'Deep Sea Diver');
  assert.ok(card.sub.length > 0);
});

test('credits, mission intro and mission completion are all valid timelines', () => {
  const credits = creditsTimeline();
  assert.equal(credits.kind, 'credits');
  assert.deepEqual(validateTimeline(credits), []);

  const intro = missionIntroTimeline(
    { id: 'm1-01', title: 'Deadline at Gate 9', chapter: 'Chapter one', objectives: [1, 2, 3], location: 'Gate 9' },
    save,
  );
  assert.equal(intro.shots.length, 1);
  assert.equal(intro.shots[0].title, 'Deadline at Gate 9');
  assert.match(intro.shots[0].sub, /3 objectives/);

  const complete = missionCompleteTimeline({
    mission: { id: 'm1-01', title: 'Deadline at Gate 9' },
    rewards: { cash: 1450 },
  });
  assert.equal(complete.shots[0].title, 'Cleared');
  assert.match(complete.shots[0].sub, /\$1,450/);
});

test('the editor edits the same data the player plays', () => {
  let timeline = createTimeline({ id: 'edit', shots: [{ title: 'One', hold: 1000 }, { title: 'Two', hold: 1000 }] });
  timeline = addShot(timeline, { title: 'Three', hold: 1200 });
  assert.equal(timeline.shots.length, 3);
  assert.equal(timeline.shots[2].title, 'Three');

  timeline = updateShot(timeline, 2, { title: 'Three (edited)', hold: 1500 });
  assert.equal(timeline.shots[2].title, 'Three (edited)');
  assert.equal(timeline.shots[2].hold, 1500);

  timeline = moveShot(timeline, 2, 0);
  assert.equal(timeline.shots[0].title, 'Three (edited)');
  assert.equal(timeline.shots[1].title, 'One');

  timeline = removeShot(timeline, 1);
  assert.deepEqual(timeline.shots.map((shot) => shot.title), ['Three (edited)', 'Two']);

  const round = fromJSON(toJSON(timeline));
  assert.deepEqual(round, timeline, 'export and import are lossless');
  assert.equal(fromJSON('{ not json'), null);
});

test('a cinematic mark is per profile and safe without storage', () => {
  // Node has no localStorage: nothing may throw, and nothing is claimed as seen.
  assert.equal(cinematicSeen(save, 'opening'), false);
  assert.equal(cinematicSeen(null, 'opening'), false);
  assert.equal(cinematicSeen(save, null), false);
});

test('the player is inert without a document', () => {
  assert.equal(playCinematic({ timeline: openingTimeline(save) }), null);
});
