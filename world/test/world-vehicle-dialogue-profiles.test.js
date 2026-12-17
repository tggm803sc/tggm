import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { QUALITY_PROFILES, effectivePixelRatio } from '../src/world/game/engine.js';

const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Door Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  return created.save;
}

test('a conversation opened mid-entry cannot freeze the door slide', () => {
  const { session, hud } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  session.debugSetVan(-38, -96.5, Math.PI / 2);
  session.debugEnterVehicle();
  session.debugTick(1 / 60);
  const started = session.debugDriveState();
  assert.equal(started.entering, true, 'the slide has begun');
  assert.ok(started.entryProgress < 0.2, 'and it is still at the door');
  assert.equal(started.canDrive, false);

  // The mission calls while the door is open. Every other paused system stops;
  // the slide has to keep going, because finishing it is what ends the entry.
  hud.dialogueOpen = true;
  for (let frame = 0; frame < 90; frame += 1) session.debugTick(1 / 60);

  const during = session.debugDriveState();
  assert.equal(during.entering, false, 'the slide finished while the conversation was up');
  assert.equal(during.canDrive, true, 'so the seat is usable the moment the call ends');
  assert.equal(during.speed, 0, 'the world, including the van, stayed paused');
  assert.equal(during.z, started.z, 'the van did not roll under the dialogue');

  // Closing the conversation hands the controls straight back.
  hud.dialogueOpen = false;
  hud.touchState.y = -1;
  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  assert.ok(session.debugState.van.speed > 0.2, 'the van drives once the dialogue is gone');
  session.destroy();
});

test('a conversation cannot freeze the exit slide either', () => {
  const { session, hud } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  session.debugSetVan(-38, -96.5, Math.PI / 2);
  session.debugEnterVehicle();
  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDriveState().canDrive, true, 'entered before the call arrives');

  hud.dialogueOpen = true;
  const step = session.debugExitVehicle();
  assert.equal(step.exited, true, 'the exit is allowed while the phone is in use');
  assert.equal(step.exiting, true);

  for (let frame = 0; frame < 90; frame += 1) session.debugTick(1 / 60);
  const out = session.debugDriveState();
  assert.equal(out.exiting, false, 'the step-out finished under the conversation');
  assert.equal(out.mode, 'foot', 'the player is on the kerb, not stranded half out');
  assert.equal(hud.dialogueOpen, true, 'and the conversation was not cancelled by it');

  hud.dialogueOpen = false;
  const before = session.debugState.player;
  hud.touchState.y = -1;
  for (let frame = 0; frame < 45; frame += 1) session.debugTick(1 / 60);
  const after = session.debugState.player;
  assert.ok(
    Math.hypot(after.x - before.x, after.z - before.z) > 0.2,
    'walking input comes back after the call',
  );
  session.destroy();
});

test('the graphics profiles ask the renderer for measurably different work', () => {
  const low = QUALITY_PROFILES['mobile-low'];
  const high = QUALITY_PROFILES['pc-high'];
  assert.ok(low.renderScale < high.renderScale, 'low renders below native, high renders at it');
  assert.equal(low.shadows, false, 'low skips the shadow pass entirely');
  assert.equal(high.shadows, true);
  assert.ok(high.shadowMapSize >= low.shadowMapSize * 4, 'and its shadow map is much larger');
  assert.ok(high.drawDistance > low.drawDistance * 2, 'draw distance differs by more than 2x');
  assert.ok(high.dynamicLights > low.dynamicLights, 'practical lights scale with the profile');
  assert.equal(low.post, false, 'low pays for no post chain');
  assert.equal(high.post, true);
  assert.ok(high.detail !== low.detail, 'street detail tier tracks the profile');

  assert.equal(
    effectivePixelRatio({ native: 1, pixelRatio: low.pixelRatio, renderScale: low.renderScale }),
    0.7,
    'on a 1x screen mobile-low renders 70% of native pixels',
  );
  assert.equal(
    effectivePixelRatio({ native: 1, pixelRatio: high.pixelRatio, renderScale: high.renderScale }),
    1,
    'and pc-high renders native',
  );
  assert.equal(
    effectivePixelRatio({ native: 3, pixelRatio: high.pixelRatio, renderScale: high.renderScale }),
    2,
    'a dense panel is capped instead of supersampled',
  );
  assert.ok(
    effectivePixelRatio({ native: 3, pixelRatio: low.pixelRatio, renderScale: low.renderScale }) < 1,
    'mobile-low still renders below native on a 3x panel',
  );
  assert.equal(
    effectivePixelRatio({ native: 1, pixelRatio: 1, renderScale: 1, scale: 0.6 }),
    0.6,
    'the adaptive floor composes with the profile scale',
  );
});

test('a quality id reaches the renderer instead of normalising to auto', () => {
  const { session, engine } = createHeadlessSession({ dom, save: careerSave(), displayProfile: 'mobile' });
  session.applyDisplayProfile('mobile-low', { silent: true });
  assert.equal(engine.appliedProfiles.at(-1), 'mobile-low', 'the low profile is applied by name');
  session.applyDisplayProfile('pc-high', { silent: true });
  assert.equal(engine.appliedProfiles.at(-1), 'pc-high', 'and so is the high one');
  assert.notEqual(
    engine.appliedProfiles.at(-1),
    engine.appliedProfiles.at(-2),
    'the two requests are not the same request',
  );
  session.applyDisplayProfile('desktop', { silent: true });
  assert.equal(engine.appliedProfiles.at(-1), 'pc', 'display profiles still resolve to an engine profile');
  session.applyDisplayProfile('performance', { silent: true });
  assert.equal(engine.appliedProfiles.at(-1), 'performance');
  session.destroy();
});

test('normal accelerator input leaves Chester even with the home destination selected', () => {
  const events = [];
  const save = careerSave();
  // Stage a player who has already driven the starter car out.
  save.world.entry.starterGaragePending = false;
  const { session, hud } = createHeadlessSession({
    dom, save,
    callbacks: { onHomeAction: (action, context) => events.push({ action, linkId: context.linkId }) },
  });
  try {
    session.enterScene('scene-neighborhood');
    // Arrange a car on the signed approach, then use the real simulation input
    // and collision/transition loop. No debug scene jump during the drive.
    session.debugSetVan(TOWN_EXIT.triggerX-12, TOWN_EXIT.from.z, Math.PI / 2);
    session.setJourney('chester');
    session.debugEnterVehicle();
    for (let frame = 0; frame < 120; frame++) session.debugTick(1 / 60);
    assert.equal(session.debugDriveState().canDrive, true);
    hud.touchState.y = -1;
    for (let frame = 0; frame < 600 && session.debugPose().scene === 'scene-neighborhood'; frame++) {
      session.debugTick(1 / 60);
    }
    assert.equal(session.debugPose().scene, 'scene-corridor');
    const arriving = session.debugDriveState();
    assert.equal(arriving.canDrive, true, 'no second seat-entry animation at the road boundary');
    assert.ok(arriving.speed > 0);
    assert.ok(Math.abs(arriving.x - 2.6) < 1);
    assert.equal(events.filter(e => e.action === 'road-link' && e.linkId === 'chester-i77').length, 1);
  } finally {
    session.destroy();
  }
});


test('westbound accelerator input from 721 East enters I-77 South with the driver seated', () => {
  const { session, hud } = createHeadlessSession({ dom, save: careerSave() });
  try {
    session.enterScene('scene-apartments');
    session.debugSetVan(-18,24,-Math.PI/2);
    session.debugEnterVehicle();
    for(let frame=0;frame<120;frame++)session.debugTick(1/60);
    hud.touchState.y=-1;
    for(let frame=0;frame<600 && session.debugPose().scene==='scene-apartments';frame++)session.debugTick(1/60);
    assert.equal(session.debugPose().scene,'scene-corridor');
    const arriving=session.debugDriveState();
    assert.equal(arriving.canDrive,true);
    assert.ok(Math.abs(arriving.x-25.4)<1);
    assert.ok(arriving.z>880);
    assert.ok(arriving.speed>0);
  } finally { session.destroy(); }
});

test('721 East and Meridian connect in both directions through the actual driving loop', () => {
  const { session, hud } = createHeadlessSession({ dom, save: careerSave() });
  const advanceUntil = (destination) => {
    for (let frame = 0; frame < 900 && session.debugPose().scene !== destination; frame += 1) {
      session.debugTick(1 / 60);
    }
    assert.equal(session.debugPose().scene, destination, JSON.stringify(session.debugDriveState()));
    assert.equal(session.debugDriveState().canDrive, true);
  };
  try {
    session.enterScene('scene-apartments');
    session.debugEnterVehicle();
    hud.touchState.y = -1;
    advanceUntil('scene-district');
    hud.touchState.y = 1;
    advanceUntil('scene-apartments');
  } finally {
    session.destroy();
  }
});

test('releasing the accelerator while using the phone does not keep it held', () => {
  const listeners = new Map();
  const originalAdd = dom.window.addEventListener;
  dom.window.addEventListener = (type, action) => listeners.set(type, action);
  const { session, hud } = createHeadlessSession({ dom, save: careerSave() });
  dom.window.addEventListener = originalAdd;
  try {
    session.enterScene('scene-neighborhood');
    session.debugEnterVehicle();
    for (let frame = 0; frame < 120; frame += 1) session.debugTick(1 / 60);
    listeners.get('keydown')({ key: 'w' });
    hud.phoneOpen = true;
    listeners.get('keyup')({ key: 'w' });
    hud.phoneOpen = false;
    for (let frame = 0; frame < 60; frame += 1) session.debugTick(1 / 60);
    assert.equal(session.debugDriveState().speed, 0);
  } finally {
    session.destroy();
  }
});
