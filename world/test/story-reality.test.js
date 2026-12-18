import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMovingDay } from '../src/world/game/moving-day.js';
import { buildFamilyConversation, familyMember, buildMovingDayConversation } from '../src/world/game/family-conversations.js';
import { shot, buildCinematicSequence, buildMovingDaySequence } from '../src/world/game/cinematic-shots.js';
import { buildCareer, newCareer, CAREER_FLAGS } from '../src/world/game/career-progression.js';
import { storyTrigger, buildTriggerManager, conditions } from '../src/world/game/story-triggers.js';

test('moving day: initial beat is arrival', () => {
  const md = buildMovingDay();
  assert.equal(md.currentBeat().id, 'arrival');
  assert.equal(md.currentBeat().prompt, 'Walk to your new unit');
});

test('moving day: unloadBox advances to unpack', () => {
  const md = buildMovingDay();
  md.setBeat('unload');
  assert.equal(md.currentBeat().id, 'unload');
  md.unloadBox();
  md.unloadBox();
  md.unloadBox();
  md.unloadBox();
  md.unloadBox();
  md.unloadBox(); // 6th box
  assert.equal(md.currentBeat().id, 'unpack');
});

test('moving day: setBeat jumps to beat', () => {
  const md = buildMovingDay();
  assert.ok(md.setBeat('recording'), 'recording beat set');
  assert.equal(md.currentBeat().id, 'recording');
  assert.ok(!md.setBeat('nonexistent'), 'unknown beat returns false');
});

test('moving day: completed flag', () => {
  const md = buildMovingDay();
  assert.ok(!md.completed);
  md.setBeat('first-night');
  md.advance();
  assert.ok(md.completed, 'completed after final advance');
});

test('family conversation: currentLine and options', () => {
  const conv = buildFamilyConversation({
    members: [familyMember({ id: 'mom', name: 'Mom', role: 'Parent' })],
  });
  conv.addBeat({ id: 'b1', speaker: 'mom', text: 'Hello', tone: 'neutral', duration: 3,
    options: [{ id: 'hi', text: 'Hi', memberId: 'mom', delta: 1 }] });
  const line = conv.currentLine();
  assert.equal(line.text, 'Hello');
  assert.equal(line.options.length, 1);
  assert.equal(line.options[0].text, 'Hi');
});

test('family conversation: pick applies relationship delta', () => {
  const conv = buildFamilyConversation({
    members: [familyMember({ id: 'mom', name: 'Mom', role: 'Parent' })],
  });
  conv.addBeat({ id: 'b1', speaker: 'mom', text: 'Hello', tone: 'neutral', duration: 3,
    options: [{ id: 'hi', text: 'Hi', memberId: 'mom', delta: 5 }] });
  assert.equal(conv.relationship('mom'), 0);
  conv.pick('hi');
  assert.equal(conv.relationship('mom'), 5);
});

test('family conversation: pick advances to next beat', () => {
  const conv = buildFamilyConversation({
    members: [familyMember({ id: 'mom', name: 'Mom', role: 'Parent' })],
  });
  conv.addBeat({ id: 'b1', speaker: 'mom', text: 'First', tone: 'neutral', duration: 3,
    options: [{ id: 'next', text: 'Next' }] });
  conv.addBeat({ id: 'b2', speaker: 'mom', text: 'Second', tone: 'neutral', duration: 3 });
  conv.pick('next');
  assert.equal(conv.currentLine().text, 'Second');
});

test('family conversation: ended after last beat', () => {
  const conv = buildFamilyConversation({
    members: [familyMember({ id: 'mom', name: 'Mom', role: 'Parent' })],
  });
  conv.addBeat({ id: 'b1', speaker: 'mom', text: 'Only', tone: 'neutral', duration: 3,
    options: [{ id: 'next', text: 'Next' }] });
  conv.pick('next');
  assert.ok(conv.ended, 'conversation ended');
});

test('building moving day conversation', () => {
  const conv = buildMovingDayConversation();
  assert.ok(conv.currentLine(), 'has starting line');
  assert.equal(conv.members.length, 3, 'three family members');
  const line = conv.currentLine();
  assert.equal(line.speaker, 'mom');
});

test('cinematic shot: poseAt interpolates', () => {
  const s = shot({
    id: 's1', duration: 10, type: 'establishing',
    positions: [
      { x: 0, y: 0, z: 0, aimX: 0, aimY: 0, aimZ: 0 },
      { x: 10, y: 10, z: 10, aimX: 0, aimY: 0, aimZ: 0 },
    ],
  });
  const start = s.poseAt(0);
  assert.equal(start.position.x, 0);
  const mid = s.poseAt(5);
  assert.equal(mid.position.x, 5, 'halfway x');
  assert.equal(mid.position.y, 5, 'halfway y');
  const end = s.poseAt(10);
  assert.equal(end.position.x, 10);
  assert.equal(end.t, 1);
});

test('cinematic sequence: plays shots in order', () => {
  const seq = buildCinematicSequence({
    shots: [
      shot({ id: 'a', duration: 1 }),
      shot({ id: 'b', duration: 1 }),
      shot({ id: 'c', duration: 1 }),
    ],
  });
  assert.equal(seq.currentShot().id, 'a');
  seq.update(1.5); // advances past 'a'
  assert.equal(seq.currentShot().id, 'b');
  seq.update(1.5); // advances past 'b'
  assert.equal(seq.currentShot().id, 'c');
  seq.update(1.5); // completes
  assert.ok(seq.completed);
});

test('cinematic sequence: skip completes', () => {
  const seq = buildCinematicSequence({
    shots: [shot({ id: 'a', duration: 100 }), shot({ id: 'b', duration: 100 })],
  });
  seq.skip();
  assert.ok(seq.completed);
});

test('career: newCareer has starting money and flags', () => {
  const c = newCareer();
  assert.equal(c.money, 500);
  assert.ok(c.hasFlag(CAREER_FLAGS.APARTMENT_UNLOCKED));
  assert.ok(!c.hasFlag(CAREER_FLAGS.LABEL_CONTRACT));
});

test('career: completeMission adds money', () => {
  const c = buildCareer();
  const result = c.completeMission('m1-01', 200);
  assert.equal(result.reward, 200);
  assert.equal(result.totalMoney, 200);
  assert.equal(c.money, 200);
  assert.ok(c.isMissionCompleted('m1-01'));
});

test('career: changeRep', () => {
  const c = buildCareer();
  assert.equal(c.repFor('tariq'), 0);
  c.changeRep('tariq', 15);
  assert.equal(c.repFor('tariq'), 15);
  c.changeRep('tariq', -50);
  assert.equal(c.repFor('tariq'), -35);
});

test('career: vehicle ownership', () => {
  const c = buildCareer();
  assert.ok(!c.hasVehicle('suv'));
  c.addVehicle('suv');
  assert.ok(c.hasVehicle('suv'));
});

test('career: snapshot and restore', () => {
  const c = buildCareer();
  c.setFlag(CAREER_FLAGS.FIRST_MISSION);
  c.changeRep('maya', 20);
  const snap = c.snapshot();
  assert.ok(snap.flags.includes(CAREER_FLAGS.FIRST_MISSION));
  assert.ok(snap.reputation.some(([k, v]) => k === 'maya' && v === 20));
  const c2 = buildCareer(snap);
  assert.ok(c2.hasFlag(CAREER_FLAGS.FIRST_MISSION));
  assert.equal(c2.repFor('maya'), 20);
});

test('story trigger: fires when condition met', () => {
  let fired = false;
  const t = storyTrigger({
    id: 'arrival-trigger',
    condition: (state) => state.atApartment,
    onFire: () => { fired = true; },
  });
  assert.ok(!t.ready({ atApartment: false }, 0));
  assert.ok(t.ready({ atApartment: true }, 0));
  t.fire({ atApartment: true }, 100);
  assert.ok(fired);
  assert.ok(t.fired);
});

test('story trigger: once-only does not refire', () => {
  let count = 0;
  const t = storyTrigger({
    id: 'once-trigger',
    once: true,
    condition: () => true,
    onFire: () => { count += 1; },
  });
  t.fire({}, 0);
  t.fire({}, 1);
  assert.equal(count, 1, 'fired only once');
});

test('story trigger: cooldown prevents refire within window', () => {
  let count = 0;
  const t = storyTrigger({
    id: 'cooldown-trigger',
    once: false,
    condition: () => true,
    cooldownSeconds: 10,
    onFire: () => { count += 1; },
  });
  t.fire({}, 0);
  t.fire({}, 5); // within cooldown - should NOT fire
  assert.equal(count, 1, 'fired once before cooldown');
  t.fire({}, 15); // past cooldown - should fire
  assert.equal(count, 2, 'fired again after cooldown');
});

test('trigger manager: check fires triggers', () => {
  const mgr = buildTriggerManager();
  const fired = [];
  mgr.add(storyTrigger({
    id: 't1',
    condition: (s) => s.x > 10,
    onFire: () => fired.push('t1'),
  }));
  const result = mgr.check({ x: 5 }, 0);
  assert.deepEqual(result, []);
  const result2 = mgr.check({ x: 15 }, 0);
  assert.deepEqual(result2, ['t1']);
});

test('conditions: nearPosition', () => {
  const cond = conditions.nearPosition({ x: 0, z: 0, radius: 4 });
  assert.ok(cond({ playerPos: { x: 0, z: 0 } }));
  assert.ok(cond({ playerPos: { x: 3, z: 0 } }));
  assert.ok(!cond({ playerPos: { x: 10, z: 0 } }));
});

test('conditions: missionCompleted', () => {
  const cond = conditions.missionCompleted('m1-01');
  const career = { isMissionCompleted: (id) => id === 'm1-01' };
  assert.ok(cond({ career }));
  assert.ok(!cond({ career: { isMissionCompleted: () => false } }));
});

test('conditions: atHour', () => {
  const cond = conditions.atHour(8);
  assert.ok(cond({ hour: 8 }));
  assert.ok(cond({ hour: 12 }));
  assert.ok(!cond({ hour: 6 }));
});
