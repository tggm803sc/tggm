import test from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();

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

test('district reverse from speed=16.35 northbound', () => {
  const listeners = new Map();
  const originalAdd = dom.window.addEventListener;
  dom.window.addEventListener = (type, action) => listeners.set(type, action);
  const { session } = createHeadlessSession({ dom, save: saveWithVan() });
  dom.window.addEventListener = originalAdd;

  try {
    session.start('scene-district');
    session.debugSetVan(0, -137, 0);
    session.debugEnterVehicle();

    // Build up northbound speed to match browser entry (16.35)
    listeners.get('keydown')({ key: 'w' });
    for (let frame = 0; frame < 120; frame += 1) session.debugTick(1 / 60);
    listeners.get('keyup')({ key: 'w' });
    console.log('after northbound build:', JSON.stringify(session.debugDriveState()));

    // Now hold 's' to reverse
    listeners.get('keydown')({ key: 's' });

    let reached = false;
    let minZ = 0;
    let maxZ = 0;
    let samples = [];
    for (let frame = 0; frame < 600; frame += 1) {
      session.debugTick(1 / 60);
      const state = session.debugDriveState();
      minZ = Math.min(minZ, state.z);
      maxZ = Math.max(maxZ, state.z);
      if (frame % 30 === 0) samples.push({ z: state.z.toFixed(2), speed: state.speed.toFixed(2) });
      if (state.z < -142) { reached = true; break; }
    }

    listeners.get('keyup')({ key: 's' });

    // eslint-disable-next-line no-console
    console.log('minZ:', minZ.toFixed(2), 'maxZ:', maxZ.toFixed(2), 'reached:', reached);
    samples.forEach((s, i) => {
      // eslint-disable-next-line no-console
      console.log(`  t=${(i * 30 / 60).toFixed(1)}s z=${s.z} speed=${s.speed}`);
    });
    assert.ok(reached, `van should reverse past z=-142, minZ was ${minZ.toFixed(2)}`);
  } finally {
    session.destroy();
  }
});
