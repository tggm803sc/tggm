import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESTINATIONS,
  SCENE_GATES,
  SCENE_MILESTONES,
  compass,
  corridorTravelDestination,
  createGuidance,
  createJourney,
  formatDistance,
  gateForScene,
  handoffAt,
  journeyChoices,
  milestonesForScene,
  REJOIN_FRAMES,
  polylineCandidates,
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

// What the corridor scene publishes for itself: the sign, the state line, the
// town and the arrival gate it actually built.
const CORRIDOR_SCENE = {
  milestones: [
    { x: 7, z: 486, label: 'Exit 82 · Rock Hill' },
    { x: 7, z: 700, label: 'NC state line' },
    { x: 7, z: 800, label: 'Fort Mill' },
    { x: 7, z: 916, label: '721 East Apartments' },
  ],
};

const guidanceForCorridor = () =>
  createGuidance({
    sceneId: 'scene-corridor',
    map: CORRIDOR_MAP,
    milestones: milestonesForScene('scene-corridor', CORRIDOR_SCENE),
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
  assert.equal(before.next.label, 'Exit 82 · Rock Hill');
  assert.match(before.instruction, /Exit 82 · Rock Hill in \d+ m/);
  const after = guidance.updateAt(7, 520);
  assert.equal(after.next.label, 'NC state line');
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

test('milestones come from the scene that built them, not a duplicate table', () => {
  const published = milestonesForScene('scene-corridor', CORRIDOR_SCENE);
  assert.deepEqual(
    published.map((mark) => mark.label),
    ['Exit 82 · Rock Hill', 'NC state line', 'Fort Mill', '721 East Apartments'],
  );
  // A scene with no landmarks of its own falls back to the table; a scene whose
  // published points are broken loses them instead of naming "undefined".
  assert.equal(milestonesForScene('scene-neighborhood')[0].label, 'Main Street · I-77 on-ramp');
  assert.deepEqual(milestonesForScene('scene-corridor', { milestones: [{ x: NaN, z: 4, label: 'Nowhere' }] }), []);
});

test('the southbound gate only opens at the Chester end of the corridor', () => {
  const home = createGuidance({
    sceneId: 'scene-corridor',
    map: CORRIDOR_MAP,
    milestones: milestonesForScene('scene-corridor', CORRIDOR_SCENE),
    gate: SCENE_GATES['scene-corridor'].inbound,
  });
  // A southbound gate at z 12 must not fire 300 m up the road: that teleported
  // a car the moment the phone picked the drive home.
  assert.equal(home.crossedGate(7, 300), null);
  assert.equal(home.crossedGate(7, 40), null);
  assert.deepEqual(home.crossedGate(7, 10), { scene: 'scene-neighborhood', label: 'Chester' });
});

test('a return drive counts down to Chester and skips the places behind it', () => {
  const home = createGuidance({
    sceneId: 'scene-corridor',
    map: CORRIDOR_MAP,
    milestones: milestonesForScene('scene-corridor', CORRIDOR_SCENE),
    gate: SCENE_GATES['scene-corridor'].inbound,
  });
  const south = home.updateAt(7, 300, Math.PI);
  assert.equal(Math.round(south.remaining), 288);
  assert.match(south.instruction, /Chester in 288 m/);
  assert.equal(south.next, null, 'the exit already passed is not the next instruction');
  // Turning around mid-corridor keeps the journey: the leg still ends at
  // Chester rather than picking the exit back up as if it were ahead.
  const north = home.updateAt(7, 300, 0);
  assert.match(north.instruction, /Chester in 288 m/);
});

test('without a gate the car heading decides which milestones are ahead', () => {
  const guide = createGuidance({
    map: CORRIDOR_MAP,
    milestones: milestonesForScene('scene-corridor', CORRIDOR_SCENE),
  });
  assert.equal(guide.updateAt(7, 300, Math.PI).next, null);
  assert.equal(guide.updateAt(7, 300, 0).next.label, 'Exit 82 · Rock Hill');
});

test('a divided road is followed in the lane the car is in', () => {
  const north = createGuidance({ map: CORRIDOR_MAP, milestones: [] });
  assert.equal(north.updateAt(7, 400, 0).offRoute, false);
  // The southbound carriageway is a polyline of its own, the same length, so
  // driving it is on route and the route line moves with the car.
  const south = north.updateAt(25, 400, Math.PI);
  assert.equal(south.offRoute, false);
  assert.equal(north.routePoints()[0].x, 25);
  assert.equal(polylineCandidates(CORRIDOR_MAP.roads).length, 2);
  assert.equal(polylineFromRoads(CORRIDOR_MAP.roads, { x: 25, z: 400 }).points[0].x, 25);
});

test('standing in the destination scene reads as arrived', () => {
  const guide = createGuidance({
    sceneId: 'scene-neighborhood',
    map: CORRIDOR_MAP,
    destination: createJourney('chester').destination,
  });
  const readout = guide.updateAt(7, 300, 0);
  assert.equal(readout.arrived, true);
  assert.equal(readout.remaining, 0);
  assert.match(readout.instruction, /Arrived · Chester/);
});

test('a sustained stray re-plans onto the nearest road instead of warning forever', () => {
  const map = {
    roads: [
      { from: { x: 0, z: 0 }, to: { x: 0, z: 200 }, width: 10 },
      // A shorter side road is not a spine, but it is a real road to rejoin.
      { from: { x: 60, z: 20 }, to: { x: 60, z: 140 }, width: 9 },
    ],
  };
  const guide = createGuidance({ map, milestones: [] });
  assert.equal(guide.updateAt(2, 100).offRoute, false, 'on the road is not a re-plan');

  // 62 m off the main road: inside the 45 m band that counts as off route, and
  // the side road is 2 m away. One frame is not enough to re-plan.
  assert.equal(guide.updateAt(62, 100).replanned, false);
  let replanned = null;
  for (let frame = 2; frame < REJOIN_FRAMES; frame += 1) replanned = guide.updateAt(62, 100);
  assert.equal(replanned.replanned, false, 'the re-plan waits for the threshold');
  replanned = guide.updateAt(62, 100);
  assert.equal(replanned.replanned, true, 'the route is rebuilt after a sustained stray');
  assert.equal(replanned.offRoute, false, 'the car is on the new road');
  assert.match(replanned.instruction, /^Re-route · /);
  assert.equal(guide.replans, 1, 'one re-plan, not one per frame');
  assert.equal(guide.routePoints()[0].x, 60, 'the phone route now follows the road the car is on');
});

test('the phone offers every destination and knows which one is being driven', () => {
  const choices = journeyChoices(createJourney('chester'), 'scene-neighborhood');
  assert.deepEqual(choices.map((entry) => entry.id), ['charlotte', 'chester', 'meridian']);
  const home = choices.find((entry) => entry.id === 'chester');
  assert.equal(home.active, true);
  assert.equal(home.here, true);
  assert.equal(choices.find((entry) => entry.id === 'charlotte').active, false);
  // Meridian is reached through Charlotte's lot, and the phone must say so
  // rather than pretending there is a direct interstate exit to it.
  const city = choices.find((entry) => entry.id === 'meridian');
  assert.equal(city.via, 'charlotte');
  assert.equal(city.viaLabel, 'Charlotte · 721 East');
  assert.equal(journeyChoices(createJourney('meridian'), 'scene-district').find((entry) => entry.id === 'meridian').here, true);
});
test('a southbound car is announced the next landmark it will reach, not the one behind it', () => {
  // The live round trip found this: driving home past Fort Mill, the HUD said
  // "Fort Mill in 115 m" — behind the car — and kept counting down to the
  // Charlotte exit it had already passed.
  const map = {
    roads: [
      { from: { x: 7, z: 86 }, to: { x: 7, z: 916 }, width: 13 },
    ],
  };
  const milestones = [
    { x: 7, z: 486, label: 'Exit 82 · Rock Hill' },
    { x: 7, z: 800, label: 'Fort Mill' },
  ];
  const home = createGuidance({
    sceneId: 'scene-corridor',
    map,
    milestones,
    gate: SCENE_GATES['scene-corridor'].inbound,
    destination: { id: 'chester', label: 'Chester · family home', finalScene: 'scene-neighborhood' },
  });
  // 60 m past Fort Mill, heading south (down z).
  const behind = home.updateAt(7, 740, Math.PI);
  assert.equal(behind.next.label, 'Exit 82 · Rock Hill', 'the next thing south is Rock Hill');
  assert.match(behind.instruction, /^Exit 82 · Rock Hill in 2\d\d m$/);

  // Past the arrival anchor at z 916 the car is south of both landmarks, so
  // neither is ahead of it: the leg is the gate at z 12, not "Rock Hill in
  // 400 m" behind the car.
  const pastArrival = home.updateAt(7, 930, Math.PI);
  assert.equal(pastArrival.next, null, 'both landmarks are behind the car now');
  assert.match(pastArrival.instruction, /Chester in 9\d\d m/);
  assert.ok(pastArrival.remaining < 1000, 'the trip home is measured to the gate');
  assert.doesNotMatch(pastArrival.instruction, /721 East/);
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
  for (const state of [{...south,speed:0},{...south,speed:-3},{...south,heading:Math.PI/2},{...south,x:16},{...south,z:40},{...south,x:NaN}]) {
    assert.equal(corridorTravelDestination(state), null);
  }
});
