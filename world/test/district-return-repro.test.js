import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

function saveWithVan() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Test' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  const save = created.save;
  return {
    ...save,
    world: {
      ...save.world,
      garage: {
        vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82 }],
        activeVehicleId: 'cargo-van',
      },
      entry: { ...save.world.entry, vehicleId: 'cargo-van' },
    },
  };
}

test('district reverse crosses the physical north gate into 721 East with the same driver', () => {
  const listeners = new Map();
  const originalAdd = dom.window.addEventListener;
  dom.window.addEventListener = (type, action) => listeners.set(type, action);
  const crossings = [];
  const { session } = createHeadlessSession({ dom, save: saveWithVan(), callbacks: {
    onHomeAction(action, context) {
      if (action === 'road-link') crossings.push({ ...session.debugDriveState(), link:context.linkId });
    },
  } });
  dom.window.addEventListener = originalAdd;

  try {
    session.start('scene-district');
    session.debugSetVan(0, -137, 0);
    session.debugEnterVehicle();

    listeners.get('keydown')({ key: 'w' });
    for (let frame = 0; frame < 240 && session.debugDriveState().speed < 16.35; frame++) {
      session.debugTick(1 / 60);
    }
    listeners.get('keyup')({ key: 'w' });
    assert.ok(session.debugDriveState().speed >= 16.35);
    listeners.get('keydown')({ key: 's' });
    for (let frame = 0; frame < 600 && !crossings.length; frame++) session.debugTick(1 / 60);
    listeners.get('keyup')({ key: 's' });

    // The road callback runs before the scene swap. By the end of that same
    // tick the car already has 721 East coordinates.
    assert.equal(crossings.length, 1);
    assert.equal(crossings[0].link, 'meridian-apartments');
    assert.ok(crossings[0].z < -142 && crossings[0].speed < 0);
    assert.equal(session.debugPose().scene,'scene-apartments');
    assert.equal(session.debugVehicle().id,'cargo-van');
    assert.equal(session.debugDriveState().canDrive,true);
    assert.ok(session.debugDriveState().speed > 0);
  } finally {
    session.destroy();
  }
});
