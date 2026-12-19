import test from 'node:test';
import assert from 'node:assert/strict';
import { CORRIDOR_LANDMARKS } from '../src/world/game/corridor-scene.js';
import {
  SCENE_GATES,
  SCENE_MILESTONES,
  compass,
  corridorTravelDestination,
  createGuidance,
  createJourney,
  formatDistance,
  gateForScene,
  handoffAt,
  polylineFromRoads,
  polylineLength,
  projectOnPolyline,
} from '../src/world/geo/guidance.js';

const CORRIDOR_MAP = {
  roads: [
    { from: { x: 0, z: 0 }, to: { x: 0, z: 86 }, width: 10 },
    { from: { x: 7, z: 86 }, to: { x: 7, z: 916 }, width: 13 },
    { from: { x: 25, z: 86 }, to: { x: 25, z: 916 }, width: 13 },
  ],
};

const guidanceForCorridor = () =>
  createGuidance({
    sceneId: 'scene-corridor',
    map: CORRIDOR_MAP,
    milestones: Object.values(CORRIDOR_LANDMARKS),
    arrival: { x: 7, z: 916, radius: 18 },
    gate: SCENE_GATES['scene-corridor'].outbound,
  });

test('the spine is the longest road, not the first one listed', () => {
  const spine = polylineFromRoads(CORRIDOR_MAP.roads);
  assert.equal(spine.points.length, 2);
  assert.equal(spine.points[1].z, 916);
  assert.ok(spine.length > 800);
});

test('a scene with only rectangles publishes no spine instead of guessing', () => {
  assert.equal(polylineFromRoads([{ x: 0, z: 0, w: 10, d: 10 }]), null);
  assert.equal(createGuidance({ map: { roads: [] } }).hasSpine, false);
});

test('remaining distance counts down as the car drives north', () => {
  const guidance = guidanceForCorridor();
  const start = guidance.updateAt(7, 100);
  const later = guidance.updateAt(7, 600);
  assert.ok(start.remaining > later.remaining);
  assert.equal(start.remainingLabel, '816 m');
});

test('the next milestone is the one ahead, with its distance', () => {
  const guidance = guidanceForCorridor();
  const before = guidance.updateAt(7, 400);
  assert.equal(before.next.label, 'Exit 79 · Dave Lyle Boulevard');
  assert.match(before.instruction, /Exit 79 · Dave Lyle Boulevard in \d+ m/);
  const after = guidance.updateAt(7, 520);
  assert.equal(after.next.label, 'Exit 85 · Fort Mill');
});

test('a car standing on a milestone is not told to reach it', () => {
  const guidance = guidanceForCorridor();
  const onIt = guidance.updateAt(7, 486);
  assert.notEqual(onIt.next.label, 'Exit 82 · Rock Hill');
});

test('arrival fires inside the radius and not outside it', () => {
  const guidance = guidanceForCorridor();
  assert.equal(guidance.updateAt(7, 700).arrived, false);
  const arrived = guidance.updateAt(8, 902);
  assert.equal(arrived.arrived, true);
  assert.match(arrived.instruction, /Arrived/);
});

test('straying far off the carriageway is reported as off route', () => {
  const guidance = guidanceForCorridor();
  assert.equal(guidance.updateAt(9, 300).offRoute, false);
  assert.equal(guidance.updateAt(80, 300).offRoute, true);
});

test('an off-route driver is told which way back, not just that they are lost', () => {
  const guidance = guidanceForCorridor();
  // Car at x 80 facing north (+z): the carriageway is behind-left at x 7.
  const facingNorth = guidance.updateAt(80, 300, 0);
  assert.match(facingNorth.instruction, /^Off route · turn /);
  assert.match(facingNorth.instruction, /\d+ m/);
  // Facing west (toward the carriageway) it is straight ahead, not a turn.
  const facingWest = guidance.updateAt(80, 300, -Math.PI / 2);
  assert.match(facingWest.instruction, /Off route · straight ahead/);
  // West of the carriageway facing north puts it on the driver's right.
  const westOfRoad = guidance.updateAt(-80, 300, 0);
  assert.match(westOfRoad.instruction, /Off route · turn right/);
  // Back on the carriageway the instruction returns to the next milestone.
  assert.equal(guidance.updateAt(9, 300, 0).offRoute, false);
});

test('the outbound gate opens once and only past its threshold', () => {
  const guidance = guidanceForCorridor();
  assert.equal(guidance.crossedGate(7, 700), null);
  assert.deepEqual(guidance.crossedGate(7, 910), { scene: 'scene-apartments', label: '721 East Apartments' });
  // Held down: a second frame in the same gate must not reload the scene.
  assert.equal(guidance.crossedGate(7, 911), null);
  // Backing up re-arms it.
  guidance.crossedGate(7, 400);
  assert.deepEqual(guidance.crossedGate(7, 915), { scene: 'scene-apartments', label: '721 East Apartments' });
});

test('driving home uses the inbound gate, not the outbound one', () => {
  assert.equal(gateForScene('scene-corridor', { destination: 'charlotte' }).scene, 'scene-apartments');
  assert.equal(gateForScene('scene-corridor', { destination: 'chester' }).scene, 'scene-neighborhood');
  assert.equal(gateForScene('scene-neighborhood', { destination: 'charlotte' }).scene, 'scene-corridor');
  assert.equal(gateForScene('scene-apartments', {}), null);
});

test('the handoff preserves a sane speed and the heading', () => {
  const guidance = guidanceForCorridor();
  const journey = createJourney('charlotte');
  const handoff = handoffAt('scene-corridor', guidance, { x: 7, z: 909, speed: 18, heading: 0 }, journey);
  assert.equal(handoff.to, 'scene-apartments');
  assert.equal(handoff.speed, 18);
  assert.equal(handoff.destination, 'charlotte');
  // A crawl stays a crawl, on a fresh approach (the first gate is latched).
  const slow = handoffAt('scene-corridor', guidanceForCorridor(), { x: 7, z: 909, speed: 0.4, heading: 0 }, journey);
  assert.ok(slow.speed >= 0 && slow.speed < 1);
});

test('no handoff without a gate crossing or a car', () => {
  const guidance = guidanceForCorridor();
  assert.equal(handoffAt('scene-corridor', guidance, { x: 7, z: 300, speed: 12 }, createJourney()), null);
  assert.equal(handoffAt('scene-corridor', guidance, null, createJourney()), null);
});

test('distances read the way a driver expects', () => {
  assert.equal(formatDistance(0), '0 m');
  assert.equal(formatDistance(420.4), '420 m');
  assert.equal(formatDistance(999), '999 m');
  assert.equal(formatDistance(1400), '1.4 km');
  assert.equal(formatDistance(63800), '64 km');
  assert.equal(formatDistance(NaN), '—');
});

test('the corridor polyline measures its own length', () => {
  const spine = polylineFromRoads(CORRIDOR_MAP.roads);
  assert.equal(Math.round(spine.length), 830);
  assert.equal(Math.round(polylineLength(spine.points)), 830);
});

test('a projection reports lateral offset and heading', () => {
  const hit = projectOnPolyline([{ x: 0, z: 0 }, { x: 0, z: 100 }], 5, 40);
  assert.equal(hit.lateral, 5);
  assert.equal(Math.round(hit.along), 40);
  assert.equal(Math.round(hit.remaining), 60);
  assert.equal(compass(hit.heading), 'N');
});

test('selecting Chester mid-corridor does not trigger the southbound exit', () => {
  const journey = createJourney('chester');
  const guidance = createGuidance({ sceneId: 'scene-corridor', map: CORRIDOR_MAP,
    gate: gateForScene('scene-corridor', { destination: 'chester' }) });
  for (const z of [908, 700, 300, 86, 12.01]) {
    assert.equal(handoffAt('scene-corridor', guidance, { x: 25, z, speed: 8, heading: Math.PI }, journey), null);
  }
  const hop = handoffAt('scene-corridor', guidance, { x: 0, z: 12, speed: 8, heading: Math.PI }, journey);
  assert.equal(hop.to, 'scene-neighborhood');
  assert.equal(hop.destination, 'chester');
  assert.equal(hop.speed, 8);
  assert.equal(guidance.crossedGate(0, 11), null);
  assert.equal(guidance.crossedGate(0, NaN), null);
  assert.equal(guidance.crossedGate(0, 10), null);
  assert.equal(guidance.crossedGate(0, 13), null);
  assert.equal(guidance.crossedGate(0, 12).scene, 'scene-neighborhood');
});

test('the junction is not a handoff: the player turns there and keeps this scene', () => {
  // The apartments junction is the outbound gate's scene, but the drive home
  // comes back to the corridor and does not re-enter the apartments.
  const journey = createJourney('chester');
  const guidance = createGuidance({ sceneId: 'scene-corridor', map: CORRIDOR_MAP,
    gate: gateForScene('scene-corridor', { destination: 'chester' }) });
  assert.equal(handoffAt('scene-corridor', guidance, { x: 25.4, z: 908, speed: 5, heading: 0 }, journey), null);
});

test('the Chester on-ramp milestone is on Main Street', () => {
  assert.equal(SCENE_MILESTONES['scene-neighborhood'][0].z, 12);
});

test('physical direction of travel selects the Chester return before the exit gate', () => {
  const south = { x: 25, z: 860, heading: Math.PI, speed: 8 };
  const destination = corridorTravelDestination(south);
  assert.equal(destination, 'chester');
  const journey = createJourney(destination);
  const guidance = createGuidance({ sceneId: 'scene-corridor', map: CORRIDOR_MAP,
    gate: gateForScene('scene-corridor', { destination }) });
  assert.equal(handoffAt('scene-corridor', guidance, south, journey), null);
  assert.equal(handoffAt('scene-corridor', guidance, {...south, x: 0, z: 12}, journey).to, 'scene-neighborhood');
  assert.equal(corridorTravelDestination({x:7,z:500,heading:0,speed:8}), 'charlotte');
  // A committed forward direction is valid throughout the corridor, including
  // the crossover, the opposite carriageway and the southbound exit ramp.
  for (const state of [{...south,x:16},{...south,x:7},{...south,z:40},{...south,z:12},{...south,z:910}]) {
    assert.equal(corridorTravelDestination(state), 'chester');
    assert.equal(corridorTravelDestination({...state,heading:0}), 'charlotte');
  }
  for (const state of [
    {...south,speed:0}, {...south,speed:1.49}, {...south,speed:-3},
    {...south,heading:Math.PI/2}, {...south,heading:Math.PI/2+0.1},
    {...south,heading:Math.PI/2-0.1}, {...south,heading:-Math.PI/2},
    {...south,x:NaN}, {...south,z:Infinity}, {...south,heading:NaN}, {...south,speed:Infinity},
  ]) {
    assert.equal(corridorTravelDestination(state), null);
  }
});
