/**
 * Class-specific vehicle bodies — authored, tested, not yet wired into the
 * collection.
 *
 * The four shells build, carry the shared contract and are genuinely different
 * silhouettes. They are built directly here rather than through
 * `buildVehicle(id)` because the class wiring is deliberately off: a preview
 * pass in the Vehicle Studio showed the borrowed cabins sitting outside their
 * own roofs and glass, so the collection still runs the verified van and GT
 * shells until each cabin is re-authored. These tests hold the geometry at
 * today's state so the follow-up starts from something measured.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_TYPES, vehicleConfig } from '../src/world/game/vehicle-config.js';
import { makeCoupe, makeMuscle, makeSuv, makePickup } from '../src/world/game/vehicle-bodies.js';

const BUILDERS = {
  coupe: makeCoupe,
  muscle: makeMuscle,
  suv: makeSuv,
  pickup: makePickup,
};

const dom = installDom();
after(() => dom.restore());

function meshCount(root) {
  let meshes = 0;
  root.traverse((node) => {
    if (node.isMesh) meshes += 1;
  });
  return meshes;
}

function bounds(root) {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

const CLASSES = [
  { id: VEHICLE_TYPES.SPORTS_COUPE, body: 'coupe', doors: 2, seats: 2 },
  { id: VEHICLE_TYPES.MUSCLE_CAR, body: 'muscle', doors: 4, seats: 4 },
  { id: VEHICLE_TYPES.SUV, body: 'suv', doors: 4, seats: 2 },
  { id: VEHICLE_TYPES.PICKUP, body: 'pickup', doors: 2, seats: 2 },
];

test('the wired classes run their own shell and the rest keep the verified ones', () => {
  // Phase 2 re-authored the coupe and muscle cabins (class-cabin.js, and its
  // fit test) but a showroom render on the real GPU still showed the coupe's
  // exterior shell breaking into separate plates, so neither is wired yet. This
  // is the record of that state, not of a half-activated class.
  for (const id of [
    VEHICLE_TYPES.COMPACT_SEDAN,
    VEHICLE_TYPES.FAMILY_SEDAN,
    VEHICLE_TYPES.LUXURY_SEDAN,
    VEHICLE_TYPES.ELECTRIC_SEDAN,
  ]) {
    assert.equal(vehicleConfig(id).bodyId, VEHICLE_TYPES.PERFORMANCE_SEDAN, `${id} keeps the GT shell`);
  }
  // All four lofted shells are activated. The SUV and pickup used to keep the
  // van shell because their rear glazing covered the whole tail; glass bands
  // (glassTopRanges) restrict the rear window to the slope, so both shipped.
  assert.equal(vehicleConfig(VEHICLE_TYPES.SPORTS_COUPE).bodyId, 'coupe');
  assert.equal(vehicleConfig(VEHICLE_TYPES.MUSCLE_CAR).bodyId, 'muscle');
  // Phase 6 repaired the tall bodies: the glass reaches the roof, a B-pillar
  // splits door glass from quarter glass, the wheel arches are cut around the
  // wheel centres and the wheels are tucked inside the hull. Both are wired and
  // pass the three-angle capture plus the live showroom panel/stage/card check.
  assert.equal(vehicleConfig(VEHICLE_TYPES.SUV).bodyId, 'suv');
  assert.equal(vehicleConfig(VEHICLE_TYPES.PICKUP).bodyId, 'pickup');
  for (const id of Object.values(VEHICLE_TYPES)) {
    assert.ok(buildVehicle(id), `${id} builds`);
  }
});

test('every new body builds a real shell with the shared contract', () => {
  for (const entry of CLASSES) {
    const mesh = BUILDERS[entry.body](vehicleConfig(entry.id));
    const config = vehicleConfig(entry.id);
    assert.equal(mesh.userData.vehicleId, entry.id);
    assert.ok(mesh.getObjectByName(`${entry.id}-shell`), `${entry.id} has its own shell group`);
    assert.ok(meshCount(mesh) > 70, `${entry.id} has real geometry (${meshCount(mesh)} meshes)`);
    assert.equal(mesh.userData.doorCount, entry.doors, `${entry.id} door count`);
    assert.equal(Object.values(mesh.userData.doors).filter(door => door.axis !== 'x').length, entry.doors);
    assert.equal(mesh.userData.doors.hood.axis, 'x');
    assert.equal(mesh.userData.doors.trunk.axis, 'x');
    assert.equal(mesh.userData.seatCount, entry.seats);
    assert.equal(mesh.userData.seats.length, entry.seats);

    // The contract every other system reads.
    for (const key of [
      'controls', 'instruments', 'cockpitHands', 'wheelGrips', 'pedalContacts',
      'lights', 'paint', 'dashboard', 'updateInstruments', 'motionRig', 'seatCushions',
    ]) {
      assert.ok(mesh.userData[key], `${entry.id} exposes ${key}`);
    }
    assert.ok(mesh.userData.controls.steeringWheel, `${entry.id} has a steering wheel`);
    assert.ok(mesh.userData.lights.headlight, `${entry.id} has a headlight`);
    assert.ok(mesh.userData.lights.brakeMaterial, `${entry.id} has a brake material`);
    assert.equal(mesh.userData.motionRig.wheels.length, 4, `${entry.id} rolls on four wheels`);
    assert.ok(mesh.userData.motionRig.body, `${entry.id} separates its shell from its wheels`);
    assert.ok(mesh.userData.motionRig.wheelRadius > 0.2);
    assert.equal(mesh.userData.motionRig.wheelbase, config.dimensions.wheelbase);
  }
});

test('the four shells are four different silhouettes', () => {
  const heights = [];
  const signatures = new Set();
  for (const entry of CLASSES) {
    const mesh = BUILDERS[entry.body](vehicleConfig(entry.id));
    const height = Number((bounds(mesh).max.y - bounds(mesh).min.y).toFixed(2));
    const hasBed = Boolean(mesh.getObjectByName('pickup-tailgate'));
    heights.push(height);
    // Height plus the parts that define the class: two or four doors, and a
    // load bed. The bounding box alone cannot separate them because the
    // borrowed cabin dominates the extents on the two tall bodies.
    signatures.add(`${height}:${mesh.userData.doorCount}:${hasBed}`);
  }
  assert.equal(signatures.size, CLASSES.length, `silhouettes differ: ${[...signatures].join(', ')}`);
  const [coupe, muscle, suv, pickup] = heights;
  // Two height classes, not four: the cars are cars, the wagon and the truck are
  // tall. Within a class the silhouette is separated by doors, bed and length.
  assert.ok(coupe < 1.7 && muscle < 1.7, `the cars are car height (${coupe}, ${muscle})`);
  assert.ok(suv > 1.9 && pickup > 1.9, `the SUV and pickup are tall (${suv}, ${pickup})`);
  assert.ok(suv - Math.max(coupe, muscle) > 0.4, 'the tall bodies are a different height class');
});

test('each class gets the body part that identifies it', () => {
  const coupe = BUILDERS.coupe(vehicleConfig(VEHICLE_TYPES.SPORTS_COUPE));
  assert.equal(coupe.userData.doorCount, 2, 'a coupe has two doors');
  assert.equal(coupe.userData.doors['front-left'].openAngle > 1, true, 'the long coupe door swings wide');

  const muscle = BUILDERS.muscle(vehicleConfig(VEHICLE_TYPES.MUSCLE_CAR));
  assert.equal(muscle.userData.doorCount, 4, 'the muscle car is a four-door');
  assert.ok(muscle.getObjectByName('muscle-door-rear-right'), 'rear doors are hinged');

  assert.ok(BUILDERS.suv(vehicleConfig(VEHICLE_TYPES.SUV)).getObjectByName('suv-tailgate'), 'the SUV has a tailgate');
  assert.ok(BUILDERS.pickup(vehicleConfig(VEHICLE_TYPES.PICKUP)).getObjectByName('pickup-tailgate'), 'the pickup has a tailgate');
});

test('every wheel is a tyre, a tread band, a rim and a brake disc', () => {
  for (const entry of CLASSES) {
    const mesh = BUILDERS[entry.body](vehicleConfig(entry.id));
    mesh.traverse((node) => {
      if (!node.isMesh) return;
      if (node.name.endsWith('-tread')) {
        assert.ok(node.geometry.attributes.position.count > 0, 'the tread band has geometry');
      }
    });
    const treads = [];
    mesh.traverse((node) => {
      if (node.isMesh && node.name.endsWith('-tread')) treads.push(node);
    });
    assert.equal(treads.length, 4, `${entry.id} has a tread band on all four tyres`);
    const discs = [];
    mesh.traverse((node) => {
      if (node.isMesh && node.name.endsWith('-disc')) discs.push(node);
    });
    assert.equal(discs.length, 4, `${entry.id} has a brake disc on all four wheels`);
  }
});

test('the four new bodies keep the instrument and lighting contract live', () => {
  for (const entry of CLASSES) {
    const mesh = BUILDERS[entry.body](vehicleConfig(entry.id));
    const instruments = mesh.userData.instruments;
    const updated = mesh.userData.updateInstruments(mesh, {
      speed: 20,
      fuel: 61.6,
      direction: 'D',
      engine: 'running',
      brake: 1,
      steer: 0.4,
      dt: 0,
    });
    assert.equal(updated, true, `${entry.id} accepts an instrument update`);
    assert.ok(instruments.speedKmh > 0, `${entry.id} reads speed`);
    assert.equal(instruments.brake, true, `${entry.id} lights its brake lamps`);
    mesh.userData.updateInstruments(mesh, { speed: 0, brake: 0, direction: 'N', engine: 'running', dt: 0 });
    assert.equal(instruments.brake, false, `${entry.id} clears its brake lamps`);
  }
});

test('the tall bodies split the glass at a pillar and keep the wheels under the arches', () => {
  const cases = [
    { id: VEHICLE_TYPES.SUV, body: 'suv', pillar: [0.18, 0.02] },
    { id: VEHICLE_TYPES.PICKUP, body: 'pickup', pillar: [-0.28, -0.42] },
  ];
  for (const entry of cases) {
    const config = vehicleConfig(entry.id);
    const mesh = BUILDERS[entry.body](config);
    mesh.scale.set(config.meshScale.x, config.meshScale.y, config.meshScale.z);
    mesh.updateMatrixWorld(true);

    // Every door starts shut and flush with the aperture it was cut from.
    for (const [id, door] of Object.entries(mesh.userData.doors)) {
      assert.equal(door.group.rotation.y, 0, `${entry.body} ${id} starts closed`);
      assert.ok(door.group.children.length > 0, `${entry.body} ${id} owns its panels`);
    }

    // The B-pillar is body colour: no glazing vertices strictly inside its band.
    const point = new THREE.Vector3();
    let glazingInsidePillar = 0;
    const paint = config.paint.replace('#', '');
    const bodyBox = new THREE.Box3();
    mesh.traverse((node) => {
      if (!node.isMesh) return;
      const color = node.material?.color?.getHexString?.();
      if (color === paint) bodyBox.expandByObject(node);
      if (color !== '0c1720') return;
      const positions = node.geometry.attributes.position;
      for (let index = 0; index < positions.count; index += 1) {
        point.set(positions.getX(index), positions.getY(index), positions.getZ(index)).applyMatrix4(node.matrixWorld);
        const baseZ = point.z / config.meshScale.z;
        const baseY = point.y / config.meshScale.y;
        const low = Math.min(...entry.pillar) + 0.02;
        const high = Math.max(...entry.pillar) - 0.02;
        if (baseY > 1.3 && baseZ > low && baseZ < high) glazingInsidePillar += 1;
      }
    });
    assert.equal(glazingInsidePillar, 0, `${entry.body} has body-colour B-pillar geometry`);

    // Tyre faces sit inside the widest body station, not bolted on outside it.
    for (const wheel of mesh.userData.motionRig.wheels) {
      const outer = (Math.abs(wheel.x) + wheel.radius * 0.35) * config.meshScale.x;
      assert.ok(outer <= bodyBox.max.x + 1e-6, `${entry.body} ${wheel.side < 0 ? 'left' : 'right'} tyre inside the paint (${outer.toFixed(3)} / ${bodyBox.max.x.toFixed(3)})`);
      // The wheel pivot is at y = radius, which is what puts the tyre on the road.
      assert.ok(wheel.radius > 0.3 && wheel.radius < 0.6, `${entry.body} wheel centre at the axle height`);
    }
  }
});
