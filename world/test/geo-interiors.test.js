import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKitchen, buildBedroom, buildBathroom, buildStudio, buildLivingRoom,
  buildApartmentInteriors,
} from '../src/world/geo/interiors.js';

const KITS = [
  ['kitchen', buildKitchen, { width: 3.8, depth: 3.0 }],
  ['bedroom', buildBedroom, { width: 4.0, depth: 3.4 }],
  ['bathroom', buildBathroom, { width: 2.6, depth: 2.3 }],
  ['studio', buildStudio, { width: 3.4, depth: 3.0 }],
  ['living-room', buildLivingRoom, { width: 4.2, depth: 3.4 }],
];

test('every kit builds a furnished group with real geometry', () => {
  for (const [name, build, room] of KITS) {
    const kit = build({ x: 0, z: 0, rotation: 0, floorY: 0 });
    assert.ok(kit.group.children.length > 0, `${name}: no children`);
    assert.ok(kit.stats.triangles > 400, `${name}: only ${kit.stats.triangles} triangles`);
    assert.ok(kit.stats.parts > 20, `${name}: only ${kit.stats.parts} parts`);
    // Merging is the whole point: repeated parts collapse into few draws.
    assert.ok(kit.stats.meshes < kit.stats.parts, `${name}: ${kit.stats.meshes} meshes for ${kit.stats.parts} parts`);
    assert.ok(kit.stats.meshes <= 28, `${name}: ${kit.stats.meshes} draws is too many for one room`);
    assert.ok(kit.stats.colliders >= 1, `${name}: no colliders`);
    kit.dispose();
  }
});

test('dense kits collapse hundreds of parts into a handful of draws', () => {
  for (const build of [buildKitchen, buildStudio]) {
    const kit = build({});
    if (kit.stats.parts > 120) {
      assert.ok(kit.stats.parts > kit.stats.meshes * 3, `${kit.stats.parts} parts in ${kit.stats.meshes} meshes`);
    }
    kit.dispose();
  }
});

test('kits are furnished to real furniture sizes', () => {
  const kitchen = buildKitchen({});
  const fridge = kitchen.colliders.find(c => c.tag === 'fridge');
  assert.ok(fridge, 'kitchen has a fridge collider');
  assert.ok(fridge.maxY > 1.7 && fridge.maxY < 2.1, `fridge height ${fridge.maxY}`);
  kitchen.dispose();

  const bedroom = buildBedroom({});
  const bed = bedroom.colliders.find(c => c.tag === 'bed');
  const bedW = bed.maxX - bed.minX;
  const bedD = bed.maxZ - bed.minZ;
  assert.ok(Math.abs(bedW - 1.79) < 0.2, `bed width ${bedW}`);
  assert.ok(Math.abs(bedD - 2.15) < 0.25, `bed depth ${bedD}`);
  bedroom.dispose();

  const bathroom = buildBathroom({});
  const tub = bathroom.colliders.find(c => c.tag === 'tub');
  assert.ok(Math.abs((tub.maxZ - tub.minZ) - 1.7) < 0.25, `bath length ${tub.maxZ - tub.minZ}`);
  bathroom.dispose();

  const studio = buildStudio({});
  assert.ok(studio.anchors.seat, 'studio exposes a seat anchor');
  assert.ok(studio.anchors.console, 'studio exposes a console anchor');
  studio.dispose();
});

test('every collider stays inside its room footprint', () => {
  for (const [name, build, room] of KITS) {
    const kit = build({ x: 12, z: -8, rotation: 0, floorY: 3.5 });
    const halfW = room.width / 2 + 0.15;
    const halfD = room.depth / 2 + 0.15;
    for (const collider of kit.colliders) {
      assert.ok(collider.maxX > collider.minX, `${name}: inverted X`);
      assert.ok(collider.maxZ > collider.minZ, `${name}: inverted Z`);
      assert.ok(collider.minX >= 12 - halfW, `${name}: ${collider.tag} escapes -x (${collider.minX})`);
      assert.ok(collider.maxX <= 12 + halfW, `${name}: ${collider.tag} escapes +x (${collider.maxX})`);
      assert.ok(collider.minZ >= -8 - halfD, `${name}: ${collider.tag} escapes -z (${collider.minZ})`);
      assert.ok(collider.maxZ <= -8 + halfD, `${name}: ${collider.tag} escapes +z (${collider.maxZ})`);
      // Upper floors: nothing may report a collider below its own floor.
      assert.ok(collider.maxY > 3.5, `${name}: ${collider.tag} below floor`);
    }
    kit.dispose();
  }
});

test('rotation turns the furniture with the room', () => {
  const plain = buildBedroom({ x: 0, z: 0, rotation: 0, width: 4.0, depth: 3.4 });
  const turned = buildBedroom({ x: 0, z: 0, rotation: Math.PI / 2, width: 4.0, depth: 3.4 });
  const a = plain.colliders.find(c => c.tag === 'bed');
  const b = turned.colliders.find(c => c.tag === 'bed');
  // A quarter turn swaps the footprint axes.
  assert.ok(Math.abs((a.maxX - a.minX) - (b.maxZ - b.minZ)) < 0.05);
  assert.ok(Math.abs((a.maxZ - a.minZ) - (b.maxX - b.minX)) < 0.05);
  plain.dispose();
  turned.dispose();
});

test('builds are deterministic', () => {
  for (const [name, build] of KITS) {
    const first = build({ x: 3, z: 4, rotation: 0.4 });
    const second = build({ x: 3, z: 4, rotation: 0.4 });
    assert.equal(first.stats.triangles, second.stats.triangles, `${name} triangles differ`);
    assert.equal(first.stats.meshes, second.stats.meshes, `${name} meshes differ`);
    assert.equal(first.stats.parts, second.stats.parts, `${name} parts differ`);
    assert.deepEqual(
      first.colliders.map(c => [c.tag, c.minX, c.maxX, c.minZ, c.maxZ]),
      second.colliders.map(c => [c.tag, c.minX, c.maxX, c.minZ, c.maxZ]),
      `${name} colliders differ`,
    );
    first.dispose();
    second.dispose();
  }
});

test('dispose releases geometry without throwing', () => {
  for (const [name, build] of KITS) {
    const kit = build({});
    assert.equal(kit.group.children.length > 0, true);
    assert.doesNotThrow(() => kit.dispose(), `${name} dispose threw`);
    // A second dispose is the caller's mistake, but must not crash the frame.
    assert.doesNotThrow(() => kit.dispose());
  }
});

test('a whole apartment floor assembles every room', () => {
  const floor = buildApartmentInteriors({ floorY: 4.2 });
  assert.equal(floor.rooms.length, 5);
  assert.ok(floor.group.children.length === 5);
  assert.ok(floor.stats.triangles > 5000, `floor triangles ${floor.stats.triangles}`);
  assert.ok(floor.colliders.length > 10, 'floor colliders');
  for (const collider of floor.colliders) {
    assert.ok(collider.maxY > 4.2, 'floor collider below the floor');
  }
  const again = buildApartmentInteriors({ floorY: 4.2 });
  assert.equal(floor.stats.triangles, again.stats.triangles);
  floor.dispose();
  again.dispose();
});

test('kitchen parts read as cupboards, sink, range and hood', () => {
  const kitchen = buildKitchen({ width: 3.8, depth: 3.0 });
  assert.ok(kitchen.stats.parts > 60, `kitchen parts ${kitchen.stats.parts}`);
  assert.ok(kitchen.anchors.sink && kitchen.anchors.range && kitchen.anchors.fridge);
  const sink = kitchen.anchors.sink;
  const fridge = kitchen.anchors.fridge;
  assert.ok(sink.x < fridge.x, 'sink sits left of the fridge');
  kitchen.dispose();
});

test('studio carries the equipment the brief asks for', () => {
  const studio = buildStudio({ width: 3.4, depth: 3.0 });
  // desk + chair are colliders; monitors, controller, mics and foam are parts.
  const tags = studio.colliders.map(c => c.tag);
  assert.ok(tags.includes('desk'));
  assert.ok(tags.includes('chair'));
  assert.ok(studio.stats.parts > 100, `studio parts ${studio.stats.parts}`);
  studio.dispose();
});
