import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleCameraPose, VEHICLE_CAMERA_IDS } from '../src/world/game/vehicle-camera.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { drawHorizonCluster, drawHorizonConsole } from '../src/world/game/horizon-instruments.js';

const profile = vehicleConfig('family-sedan').camera;
const aspect = 390 / 844;
const pose = (overrides = {}) => vehicleCameraPose({ mode: 'cockpit', profile, ...overrides });

test('portrait Horizon uses the near-windshield sight line below the roof', () => {
  const normal = pose();
  const phone = pose({ portraitCockpitAspect: aspect });
  assert.ok(phone.position.y > 1.18 && phone.position.y < 1.29);
  assert.ok(phone.position.z > 0.82 && phone.position.z < 0.90);
  assert.ok(phone.portraitCockpit && phone.target.y > 1.03);
  assert.ok(phone.fov > normal.fov + 25);
  assert.equal(phone.mode, 'cockpit');
  assert.equal(phone.hideBody, true);
  for (const motion of [{ pitch: 0.12, heave: 0.05 }, { pitch: -0.12, heave: -0.05 }]) {
    const response = pose({ portraitCockpitAspect: aspect, orbitPitch: 0.85, motion });
    assert.ok(response.position.y <= 1.29);
    assert.ok(response.position.z < 0.90, 'eye stays within the seat envelope');
  }
});

test('landscape cockpit and all seven alternate camera poses remain identical', () => {
  assert.deepEqual(pose({ portraitCockpitAspect: 844 / 390 }), pose());
  assert.deepEqual(pose({ portraitCockpitAspect: 0.78 }), pose());
  assert.deepEqual(pose({ portraitCockpitAspect: Number.NaN }), pose());
  for (const mode of VEHICLE_CAMERA_IDS.filter(id => id !== 'cockpit')) {
    const input = { mode, speed: 9, orbitYaw: 0.3, orbitPitch: 0.4, motion: { pitch: 0.02 } };
    assert.deepEqual(pose({ ...input, portraitCockpitAspect: aspect }), pose(input), mode);
  }
});

function context(overrides = {}) {
  return new Proxy(overrides, { get(o, key) { return key in o ? o[key] : () => {}; } });
}
test('both live dials repaint whichever upload canvas the quality profile chose', () => {
  for (const painter of [drawHorizonCluster, drawHorizonConsole]) {
    const calls = [];
    const native = { width: 320, height: 160 };
    native.getContext = () => context({ drawImage: () => calls.push(['self']) });
    const screen = { ctx: context(), canvas: native, texture: { image: native, needsUpdate: false } };
    const input = { mph: 9, fuel: 35, direction: 'D', brake: false, engine: 'running' };
    painter(screen, input);
    assert.deepEqual(calls, [], 'no copy when the source is still the upload canvas');
    assert.equal(screen.texture.needsUpdate, true);
    for (const [width, height, direction] of [[256, 128, 'R'], [320, 160, 'D']]) {
      const upload = { width, height, getContext: () => context({ drawImage: (...args) => calls.push(args) }) };
      screen.texture.image = upload;
      screen.texture.needsUpdate = false;
      painter(screen, { ...input, direction });
      assert.deepEqual(calls.at(-1), [native, 0, 0, width, height]);
      assert.equal(screen.texture.image, upload, 'never escapes the active texture budget');
      assert.equal(screen.texture.needsUpdate, true);
    }
  }
});
