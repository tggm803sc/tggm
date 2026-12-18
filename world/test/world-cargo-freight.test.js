/**
 * Chapter 6 — the airport freight run.
 *
 * The run is staged at the airport, where the van, crate 808 and the air-cargo
 * hall actually are. These tests hold that line: the mission is a real chapter,
 * its five legs use events the runtime dispatches, the geometry and triggers it
 * drives to exist, and nothing claims to unlock a storyline.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionAvailable, missionPrerequisites } from '../src/world/progression.js';
import { applyMissionResult, createCareerSave, validateSave } from '../src/world/save.js';
import { buildAirport } from '../src/world/game/airport.js';
import {
  CARGO_FREIGHT_CHAPTER,
  CARGO_FREIGHT_STORY_MISSIONS,
  FREIGHT_MISSION_ID,
  freightCompletion,
  freightVanAtCurb,
} from '../src/world/cargo-freight.js';

const LEG_EVENTS = ['enter-vehicle', 'cargo-loaded', 'arrive-delivery', 'route-complete', 'studio-handover'];

/**
 * Node has no canvas, and the airport paints its signage and departures board
 * into one. Give the scene builders a 2D context that accepts every call: these
 * tests assert geometry and placement, not pixels.
 */
function installCanvasShim() {
  const makeContext = (canvas) => new Proxy({}, {
    get(target, prop) {
      if (prop === 'canvas') return canvas;
      if (prop === 'measureText') return () => ({ width: 12 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return { style: {}, dataset: {}, appendChild() {}, setAttribute() {} };
      const canvas = { width: 1, height: 1, style: {} };
      canvas.getContext = () => makeContext(canvas);
      return canvas;
    },
  };
}

if (typeof globalThis.document === 'undefined') installCanvasShim();

function careerSave() {
  const created = createCareerSave({
    profile: { id: 'p-freight', name: 'Ade', careerId: 'artist', districtId: 'runway' },
    now: 10,
  });
  assert.equal(created.ok, true, created.message);
  return created.save;
}

function named(root, name) {
  let found = null;
  root.traverse((object) => {
    if (!found && object.name === name) found = object;
  });
  return found;
}

function inCollider(collider, point) {
  return point.x >= collider.minX && point.x <= collider.maxX
    && point.z >= collider.minZ && point.z <= collider.maxZ;
}

test('the freight mission runs at the airport, not on the Midtown block', () => {
  const mission = missionById(FREIGHT_MISSION_ID);
  assert.ok(mission, 'the freight mission is in the story catalogue');
  assert.equal(mission.status, 'implemented');
  assert.equal(mission.playableSceneId, 'scene-airport');
  assert.equal(mission.branches.length, 0);
  // The copy the player reads must name places that exist in this scene.
  const copy = JSON.stringify(CARGO_FREIGHT_STORY_MISSIONS);
  assert.match(copy, /curb three/);
  assert.match(copy, /shed two|cargo shed/);
  assert.match(copy, /air-cargo hall/);
  assert.equal(/Neon Room|night market|Salt Flats/i.test(copy), false, 'the copy still names a place the run never visits');
});

test('the run advances only through the five legs the runtime dispatches', () => {
  const created = createMissionRun({ missionId: FREIGHT_MISSION_ID, now: 1 });
  assert.equal(created.ok, true, created.message);
  assert.deepEqual(
    created.run.steps.map((step) => step.event),
    LEG_EVENTS,
    'a leg is waiting for an event the runtime does not dispatch',
  );
  assert.deepEqual(
    created.run.steps.map((step) => step.objectiveId),
    ['cf-collect-van', 'cf-load-cargo', 'cf-deliver-airport', 'cf-return-van', 'cf-master-to-studio'],
  );

  let current = created.run;
  let final = null;
  for (const event of LEG_EVENTS) {
    final = dispatchMissionEvent(current, { type: event, elapsed: 1 });
    assert.equal(final.ok, true, final.reason);
    current = final.run;
  }
  assert.equal(Boolean(final?.completed) || current?.status === 'complete', true, 'the mission never closed');

  // The return leg cannot be claimed before the freight is delivered.
  const early = dispatchMissionEvent(createMissionRun({ missionId: FREIGHT_MISSION_ID }).run, { type: 'route-complete' });
  assert.equal(early.ok, false);
  assert.match(early.reason, /Expected/);
});

test('the run ends by handing the master in at the Studio 808 loading bay', () => {
  const mission = missionById(FREIGHT_MISSION_ID);
  const last = mission.objectives.at(-1);
  assert.equal(last.id, 'cf-master-to-studio');
  assert.equal(MISSION_EVENTS['cf-master-to-studio'], 'studio-handover');
  assert.match(last.label, /Studio 808/);
  assert.match(last.detail, /loading bay/);

  const scene = buildAirport({ settings: { propDensity: 1, dynamicLights: 0 } });
  const bay = scene.triggers.delivery;
  assert.ok(bay, 'the freight run has no Studio 808 bay trigger');
  // The bay door in studioExterior() is at x 105.8, z 90; the trigger has to
  // reach it and stay out of the building it belongs to.
  assert.ok(Math.hypot(bay.x - 105.8, bay.z - 90) <= 2.5, 'the bay trigger is not at the loading bay');
  const studio = scene.colliders.find((collider) => collider.tag === 'studio-808');
  assert.ok(studio, 'the studio has no collider');
  assert.equal(inCollider(studio, bay), false, 'the bay trigger is inside the studio building');

  const completion = freightCompletion();
  assert.match(completion.subtitle, /Studio 808/);
  assert.ok(completion.rows.some((row) => /Studio 808/.test(row)), 'the completion card does not name the handover');
});

test('the airport builds the van, crate, freight hall, dock and freighter the run drives to', () => {
  const scene = buildAirport({ settings: { propDensity: 1, dynamicLights: 0 } });
  assert.ok(named(scene.root, 'air-cargo-hall'), 'the freight hall is not in the airport');
  assert.ok(named(scene.root, 'freight-dock'), 'the hall has no dock');
  assert.ok(named(scene.root, 'freighter'), 'no freighter is parked on the apron');
  assert.ok(named(scene.root, 'crate-808'), 'crate 808 is missing');
  assert.ok(scene.crate, 'the crate is not returned for the loading interaction');

  // Every leg of the run has a real trigger, and the hall trigger is on the
  // apron outside the building rather than inside it.
  assert.deepEqual(
    Object.keys(scene.rings).sort(),
    ['crate', 'curb', 'delivery', 'hall', 'pickup'],
  );
  assert.ok(scene.triggers.hall && scene.triggers.curb);
  const hall = scene.colliders.find((collider) => collider.tag === 'air-cargo-hall');
  const freighter = scene.colliders.find((collider) => collider.tag === 'freighter');
  assert.ok(hall, 'the hall has no collider');
  assert.ok(freighter, 'the freighter has no collider');
  assert.equal(inCollider(hall, scene.triggers.hall), false, 'the dock trigger is inside the hall');
  assert.equal(inCollider(freighter, scene.triggers.hall), false, 'the dock trigger is inside the freighter');
  assert.ok(scene.triggers.hall.x < hall.minX, 'the dock trigger sits on the apron side of the hall');

  // Curb three is where the van is actually parked.
  const gap = Math.hypot(scene.triggers.curb.x - scene.vanSpawn.x, scene.triggers.curb.z - scene.vanSpawn.z);
  assert.ok(gap <= scene.triggers.curb.radius, `curb three is ${gap.toFixed(1)} m from the van spawn`);
  // The loading leg parks at the crate the interaction uses.
  const crateDistance = Math.hypot(scene.triggers.pickup.x - (-53.5), scene.triggers.pickup.z - 53);
  assert.ok(crateDistance <= scene.triggers.pickup.radius, 'the pickup trigger cannot reach crate 808');
});

test('a phone profile still builds the freight hall and freighter', () => {
  const mobile = buildAirport({ settings: { propDensity: 0.4, dynamicLights: 0 } });
  assert.ok(named(mobile.root, 'air-cargo-hall'));
  assert.ok(named(mobile.root, 'freighter'));
  assert.ok(named(mobile.root, 'freight-dock'));
});

test('the authored chapter number remains, but actual freight is an early Gate 9 leg', () => {
  assert.ok(CHAPTERS.some((chapter) => chapter.id === CARGO_FREIGHT_CHAPTER.id));
  assert.equal(
    CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0),
    MISSIONS.length,
    'a chapter and the mission catalogue disagree',
  );
  assert.deepEqual(CARGO_FREIGHT_CHAPTER.missionIds, [FREIGHT_MISSION_ID]);
  assert.deepEqual(missionPrerequisites(missionById(FREIGHT_MISSION_ID), MISSIONS), ['m1-01-deadline-gate-9']);
  assert.deepEqual(missionPrerequisites(missionById('m5-02-night-market'), MISSIONS), ['m5-01-block-walk']);

  const ready = {
    ...careerSave(),
    progress: { ...careerSave().progress, missionsCompleted: ['m1-01-deadline-gate-9'] },
  };
  assert.equal(missionAvailable(ready, missionById(FREIGHT_MISSION_ID), MISSIONS).available, true);
  assert.equal(missionAvailable(careerSave(), missionById(FREIGHT_MISSION_ID), MISSIONS).available, false);
});

test('every freight objective is dispatchable', () => {
  const mission = missionById(FREIGHT_MISSION_ID);
  assert.equal(mission.objectives.length, 5);
  mission.objectives.forEach((objective) => {
    assert.ok(MISSION_EVENTS[objective.id], `${objective.id} has no dispatchable event`);
    assert.ok(objective.detail, `${objective.id} has no detail`);
  });
  assert.deepEqual(mission.objectives.map((objective) => MISSION_EVENTS[objective.id]), LEG_EVENTS);
});

test('finishing the run is persisted with the save and survives a reload', () => {
  let save = careerSave();
  const { mission, save: started } = { mission: missionById(FREIGHT_MISSION_ID), save };
  const applied = applyMissionResult(started, { missionId: mission.id, rewards: mission.rewards });
  assert.equal(applied.ok, true, applied.message);
  save = applied.save;

  const reloaded = JSON.parse(JSON.stringify(save));
  assert.ok(reloaded.progress.missionsCompleted.includes(FREIGHT_MISSION_ID));
  assert.equal(validateSave(reloaded).ok, true);

  // A replay is allowed but cannot pay the run twice.
  const replay = applyMissionResult(reloaded, { missionId: mission.id, rewards: mission.rewards });
  const cash = replay.save.profile.cash;
  assert.equal(cash, reloaded.profile.cash, 'replaying the freight run paid the reward twice');
});

test('the run claims no storyline unlock', async () => {
  const module = await import('../src/world/cargo-freight.js');
  assert.equal(module.canStartMayaStory, undefined, 'a Maya gate nothing honours is back');
  assert.deepEqual(missionById(FREIGHT_MISSION_ID).unlocks, []);
  const completion = freightCompletion();
  assert.equal(/maya|unlock/i.test(JSON.stringify(completion)), false, 'the completion card promises an unlock');
  assert.ok(completion.rows.length >= 4);
});

test('a career saved before this chapter still loads and lists the run as locked', () => {
  const save = careerSave();
  assert.equal(validateSave(save).ok, true);
  assert.equal(missionAvailable(save, missionById(FREIGHT_MISSION_ID), MISSIONS).available, false);
  const reason = missionAvailable(save, missionById(FREIGHT_MISSION_ID), MISSIONS).reason;
  assert.match(reason, /^Finish .+ first\.$/);
});

test('the real curb stop rejects driving through, a rolling pickup and stale transforms',()=>{
  const curb={x:4,z:-26.5,radius:6};
  assert.equal(freightVanAtCurb({x:4,z:-26.5,speed:2.1},curb),false);
  assert.equal(freightVanAtCurb({x:104,z:90,speed:0},curb),false);
  assert.equal(freightVanAtCurb({x:4,z:-26.5,speed:NaN},curb),false);
  assert.equal(freightVanAtCurb({x:4.4,z:-26.7,speed:0.2},curb),true);
});
