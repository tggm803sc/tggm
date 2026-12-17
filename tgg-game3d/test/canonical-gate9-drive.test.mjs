import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { canCargoVanOccupyWithTraffic } from '../src/airport-cargo-navigation.js';
import { createAirportCargoMissionRuntime } from '../src/airport-cargo-mission-runtime.js';
import { isMayaStoryUnlocked, MAYA_STORY_UNLOCK_ID } from '../src/cargo-mission-progress.js';
import { parseProgress, SAVE_KEY } from '../src/progress.js';
import { Traffic } from '../src/traffic.js';

const HQ = { x: 39, z: 39 };
const DT = 0.05;
const ROUTE = [
  [39, -105, 3], [44, -116, 3], [65, -117, 3], [255, -117, 5],
  [315, -120, 5], [410, -120, 3], [535, -120, 5],
  // The apron has room to turn north around the freighter, not south through its wing.
  [550, -124, 4], [548, -141, 4], [512, -143, 4], [503, -126, 4],
  [475, -120, 4], [312, -120, 5], [260, -117, 4], [54, -117, 3],
  [40, -110, 3], [39, -92, 3], [39, 39, 12],
];

test('normal van controls cross the airport, hand over freight, and return before Maya opens', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  const traffic = new Traffic(861307);
  traffic.update(0, HQ, 0);
  const runtime = createAirportCargoMissionRuntime({
    scene: new Scene(),
    hq: HQ,
    hqRadius: 15,
    storage,
    canOccupy: (x, z) => canCargoVanOccupyWithTraffic(x, z, traffic.positions),
  });
  const progress = () => parseProgress(storage.getItem(SAVE_KEY)).progress;

  try {
    assert.equal(runtime.collectVan().state.stage, 'load-cargo');
    assert.deepEqual(progress().journal.completed, ['airport-cargo:van-collected']);
    assert.equal(isMayaStoryUnlocked(progress()), false);

    const van = runtime.van;
    const seen = [];
    let elapsed = 0;
    let distanceDriven = 0;
    for (const [x, z, radius] of ROUTE) {
      let frames = 0;
      while (Math.hypot(x - van.pos.x, z - van.pos.z) > radius && runtime.snapshot().state.stage !== 'complete') {
        assert.ok(frames++ < 2400, `did not reach waypoint ${x}, ${z} from ${van.pos.x}, ${van.pos.z}`);
        const dx = x - van.pos.x;
        const dz = z - van.pos.z;
        const bearing = Math.atan2(dx, dz) - van.heading;
        const error = Math.atan2(Math.sin(bearing), Math.cos(bearing));
        const distance = Math.hypot(dx, dz);
        const targetSpeed = Math.abs(error) > 0.55 || distance < 24 ? 5 : Math.min(20, Math.max(6, distance * 0.2));
        const input = {
          throttle: van.speed < targetSpeed,
          brake: van.speed > targetSpeed + 2,
          left: error > 0.04,
          right: error < -0.04,
          handbrake: Math.abs(error) > 1.2 && van.speed > 3,
        };
        const previousX = van.pos.x;
        const previousZ = van.pos.z;
        elapsed += DT;
        traffic.update(DT, van.pos, elapsed);
        van.update(DT, input);
        distanceDriven += Math.hypot(van.pos.x - previousX, van.pos.z - previousZ);
        const change = runtime.updateInteraction();
        if (!change.changed) continue;
        const saved = progress();
        seen.push(change.state.stage);
        assert.equal(isMayaStoryUnlocked(saved), change.state.stage === 'complete');
        assert.equal(saved.journal.completed.includes(MAYA_STORY_UNLOCK_ID), change.state.stage === 'complete');
      }
    }

    assert.ok(distanceDriven > 1200, 'checkpoint placements cannot count as the whole drive');
    assert.deepEqual(seen, ['deliver-to-airport', 'return-van', 'complete']);
    assert.ok(Math.hypot(van.pos.x - HQ.x, van.pos.z - HQ.z) <= 15);
    assert.deepEqual(progress().journal.completed, [
      'airport-cargo:van-collected',
      'airport-cargo:cargo-loaded',
      'airport-cargo:cargo-delivered',
      'airport-cargo:van-returned',
      MAYA_STORY_UNLOCK_ID,
    ]);
  } finally {
    runtime.dispose();
  }
});
