/**
 * TGG World — the body in the bed at 6:12 AM.
 *
 * The opening cinematic stages the player lying in the family home's bed. The
 * body's origin sits between the boots, so the old staging rotated a standing
 * figure −90° about x and left its hips on the wall with its legs through the
 * headboard, then cut straight to standing when the player got up.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { CINEMATIC_SEQUENCES } from '../src/world/game/cinematic-sequences.js';

const dom = installDom();
after(() => dom.restore());

// The family home publishes its bed as a solid: centre, size and the mattress.
const BED = { x: -6, z: -5.3, w: 2.2, d: 2.1, mattressTop: 0.66 };

function homeSession({ fresh = false, reduced = false, callbacks = {} } = {}) {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Wake QA' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const save = createCareerSave({ profile, now: 20 }).save;
  save.settings = { ...save.settings, reducedMotion: reduced };
  const harness = createHeadlessSession({ dom, save, callbacks });
  const { session } = harness;
  if (fresh) session.start('family-home', { opening: true });
  else {
    session.start('free-roam');
    session.enterScene('scene-family-home');
  }
  for (let frame = 0; frame < 20; frame += 1) session.debugTick(1 / 60);
  return harness;
}

test('the actual awakening cinematic fits the sleeping actor on the mattress', () => {
  const { session } = homeSession();
  try {
    session.skipCinematic();
    assert.equal(session.playCinematicById('awakening').ok, true);
    assert.equal(session.seekCinematic(1).ok, true);
    const body = session.debugBody();
    assert.ok(body?.visible && body.cinematic);
    assert.ok(Math.abs(body.rx + Math.PI / 2) < 0.001);
    const { min, max } = body.bounds;
    assert.ok([...min, ...max].every(Number.isFinite));
    assert.ok(Math.abs(min[1] - 0.79) < 0.03, 'actual body rests on the bedding');
    assert.ok(Math.abs((min[0] + max[0]) / 2 - BED.x) < 0.03);
    assert.ok(Math.abs((min[2] + max[2]) / 2 - BED.z) < 0.03);
    assert.ok(min[2] >= BED.z - BED.d / 2 - 0.1, 'body does not extend through headboard');
    assert.ok(max[2] <= BED.z + BED.d / 2 + 0.1, 'body remains within the bed');
  } finally { session.destroy(); }
});

test('awakening owns the actor and plays the real bed-exit motion', () => {
  const { session } = homeSession();
  try {
    session.skipCinematic();
    assert.equal(session.playCinematicById('awakening').ok, true);
    session.seekCinematic(0.5);
    for (let frame = 0; frame < 5; frame += 1) session.debugTick(1 / 60);
    assert.ok(session.debugBody().rx < -1.4, 'walking does not stand the cinematic actor up');
    const shots = CINEMATIC_SEQUENCES.awakening.shots;
    const motion = shots.findIndex(shot => shot.motion === 'bed-exit');
    assert.ok(motion >= 0);
    const start = shots.slice(0, motion).reduce((sum, shot) => sum + shot.duration, 0);
    session.seekCinematic(start + 0.05);
    const low = session.debugBody();
    assert.ok(low.y > 0.4 && low.rx < -0.6);
    session.seekCinematic(start + shots[motion].duration * 0.6);
    const rising = session.debugBody();
    assert.ok(rising.y < low.y && rising.rx > low.rx, 'actor actually unfolds');
    session.seekCinematic(start + shots[motion].duration + 0.05);
    const upright = session.debugBody();
    assert.ok(Math.abs(upright.x + 5.6) < 0.05 && Math.abs(upright.z + 3) < 0.05);
    assert.ok(Math.abs(upright.rx) < 0.01 && Math.abs(upright.y) < 0.01);
    session.skipCinematic();
    assert.equal(session.cinematicActive, false);
  } finally { session.destroy(); }
});

test('an idle player spawned against a wall follows the capsule out of collision', () => {
  const { session } = homeSession();
  try {
    const spawn = { x: -3, z: -4.5, heading: Math.PI / 2 };
    session.enterScene('scene-family-home', { spawn });
    session.debugTick(1 / 60);
    const { player } = session.debugPose();
    assert.ok(Math.abs(player.x - spawn.x) > 0.3, 'the visible player moved sideways');
    assert.equal(player.z, spawn.z);
    assert.equal(player.speed, 0);
    assert.equal(session.debugFoot().depenetrated, true);
    assert.equal(session.debugBody().x.toFixed(2), player.x.toFixed(2));
  } finally { session.destroy(); }
});

test('partial touch input approaches a doorway slower than full input', () => {
  const { session, hud } = homeSession();
  try {
    const spawn = { x: -5.6, z: -3, heading: Math.PI / 2 };
    session.enterScene('scene-family-home', { spawn });
    hud.touchState.y = -0.25;
    session.debugTick(0.05);
    const slow = session.debugFoot().x - spawn.x;
    session.enterScene('scene-family-home', { spawn });
    hud.touchState.y = -1;
    session.debugTick(0.05);
    const full = session.debugFoot().x - spawn.x;
    assert.ok(slow > 0.03 && slow < 0.06);
    assert.ok(full > 0.16);
  } finally { session.destroy(); }
});

test('fresh entry waits in bed until ACT, then skipping the rise restores normal walking', () => {
  const actions = [];
  const { session } = homeSession({ fresh: true, callbacks: { onHomeAction: (action) => actions.push(action) } });
  try {
    const spawn = session.debugPose().player;
    let body = session.debugBody();
    assert.ok(body.visible && body.rx < -1.5 && body.bounds.min[1] > 0.74);
    assert.deepEqual(actions, []);
    session.tapInteract();
    session.debugTick(1 / 60);
    assert.equal(session.cinematicActive, true);
    assert.equal(session.debugPose().player.x, spawn.x, 'rise changes the rendered actor only');
    assert.equal(session.debugPose().player.z, spawn.z);
    assert.deepEqual(actions, ['bed']);
    session.debugTick(1);
    assert.ok(session.cinematicActive && session.debugBody().rx < -1,
      'slow render tick must not skip the visible beginning of the rise');
    session.skipCinematic();
    body = session.debugBody();
    assert.ok(body.visible && !body.cinematic && Math.abs(body.rx) < 0.01 && Math.abs(body.y) < 0.01);
    assert.equal(session.debugPose().player.x, spawn.x);
    assert.equal(session.debugPose().player.z, spawn.z);
    assert.deepEqual(actions, ['bed']);
  } finally { session.destroy(); }
});

test('reduced motion rests in bed, cuts to standing on ACT and does not restage a return', () => {
  const { session } = homeSession({ fresh: true, reduced: true });
  try {
    assert.ok(session.debugBody().rx < -1.5);
    session.tapInteract();
    session.debugTick(1 / 60);
    assert.ok(!session.cinematicActive && Math.abs(session.debugBody().rx) < 0.01);
    session.start('family-home');
    session.debugTick(1 / 60);
    assert.ok(Math.abs(session.debugBody().rx) < 0.01);
  } finally { session.destroy(); }
});
