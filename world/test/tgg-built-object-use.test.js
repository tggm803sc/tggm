import test from 'node:test';
import assert from 'node:assert/strict';
import { availableBuiltObjectUse, useBuiltObject, BUILT_USE_COOLDOWN_MS } from '../src/world/game/tgg-built-object-use.js';
import { footprint, PRO_ROOM_FORMAT } from '../src/world/life/furniture-room.js';
import { readNeeds } from '../src/world/life/needs.js';

const placed = (catalogId, rotation = 0) => ({ id: 'example', catalogId, x: -5, z: -2, rotation });
const room = item => ({ unit: 'family-living', items: [item] });

test('actual placed fridge works at its rotated front, not behind a wall or outside reach', () => {
  const fridge = placed('tgg-build-fridge', 90);
  const solids = [footprint(fridge)];
  const user = { x: -4.14, z: -2 };
  const read = availableBuiltObjectUse(room(fridge), user, solids);
  assert.equal(read.kind, 'drink');
  assert.equal(read.itemId, 'example');
  assert.equal(availableBuiltObjectUse(room(fridge), { x: -6, z: -2 }, solids), null);
  assert.equal(availableBuiltObjectUse({ items: [] }, user, solids), null);
  const wall = { minX: -4.16, maxX: -4.10, minZ: -2.9, maxZ: -1.1, tag: 'wall' };
  assert.equal(availableBuiltObjectUse(room(fridge), user, [...solids, wall]), null);
});

test('bed provides the reversible real sleep slot without moving the standing capsule', () => {
  const bed = placed('tgg-build-bed');
  const user = { x: -6, z: -2, y: 0 };
  const found = availableBuiltObjectUse(room(bed), user, [footprint(bed)]);
  assert.equal(found.seat.kind, 'sleep');
  assert.equal(found.seat.colliderTag, 'bought:example');
  assert.ok(found.seat.y > .4 && found.seat.y < .5);
  assert.equal(user.x, -6);
  const decor = placed('framed-floor-art');
  assert.equal(availableBuiltObjectUse(room(decor), user, [footprint(decor)]), null);
});

test('existing needs improve once; another object and a serialized Continue cannot bypass cooldown', () => {
  const record = {...placed('tgg-build-turntable'),z:-1.5};
  const speakers = {...placed('tgg-build-speakers'),id:'other',x:-6.8,z:-1.5};
  const arranged = { ...room(record), format:PRO_ROOM_FORMAT,items:[record,speakers] };
  const selection = availableBuiltObjectUse(arranged, { x: -5, z: -.73 }, arranged.items.map(footprint));
  const old = { profile: { cash: 20 }, world: { garage: { sample: true },life:{familyFurniture:{room:arranged}} } };
  const listened = useBuiltObject(old, selection, { at: 2000 });
  assert.ok(listened.ok);
  assert.equal(readNeeds(listened.save).inspiration, readNeeds(old).inspiration + 4);
  assert.equal(listened.save.profile, old.profile);
  assert.deepEqual(listened.save.world.garage, { sample: true });
  const reloaded = JSON.parse(JSON.stringify(listened.save));
  const again = useBuiltObject(reloaded, { ...selection, itemId: 'other', catalogId: 'tgg-build-speakers' }, { at: 3000 });
  assert.equal(again.ok, false);
  assert.equal(again.save, reloaded);
  assert.equal(useBuiltObject(reloaded, selection, { at: BUILT_USE_COOLDOWN_MS + 2000 }).ok, true);
});
