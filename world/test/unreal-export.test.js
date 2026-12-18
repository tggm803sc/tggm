import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { buildUnrealModel, portableMeshTree } from '../src/world/studio/unreal-export.js';
import { createCareerSave } from '../src/world/save.js';
import { changeRoom, FAMILY_BUILD_UNIT, PRO_ROOM_FORMAT } from '../src/world/life/furniture-room.js';

import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

const room = id => ({
  unit: FAMILY_BUILD_UNIT, format: PRO_ROOM_FORMAT,
  items: [{ id, catalogId: 'flat-screen-tv', x: -2.25, z: 6.25, rotation: 180 }],
});

test('the export uses the saved Chester furniture or the unapplied draft without mutating the save', () => {
  const career = createCareerSave({ profile: { id: 'world-qa', name: 'Jordan', cash: 1100 }, now: 10 }).save;
  const saved = changeRoom(career, room('saved-tv'), { unit: FAMILY_BUILD_UNIT });
  assert.equal(saved.ok, true, saved.reason);
  const before = structuredClone(saved.save);
  const house = buildUnrealModel('house', { save: saved.save });
  assert.ok(house.getObjectByName('bought:saved-tv'));
  const draft = buildUnrealModel('house', { save: saved.save, draft: { unit: FAMILY_BUILD_UNIT, room: room('draft-tv') } });
  assert.ok(draft.getObjectByName('bought:draft-tv'));
  assert.equal(draft.getObjectByName('bought:saved-tv'), undefined);
  assert.deepEqual(saved.save, before);
  assert.ok(new Box3().setFromObject(draft).getSize(new Vector3()).x < 100, 'no Chester street or highway geometry');
});

test('the Horizon uses the actual sedan wheels and omits the flat runtime shadow', () => {
  const car = buildUnrealModel('car');
  for (const corner of ['lf', 'rf', 'lr', 'rr']) assert.ok(car.getObjectByName('performance-sedan-wheel-' + corner + '-spin'));
  assert.equal(car.getObjectByName('vehicle-contact-shadow'), undefined);
  assert.equal(car.getObjectByName('brake-spill'), undefined);
  const size = new Box3().setFromObject(car).getSize(new Vector3());
  assert.ok(size.x > 1 && size.x < 3 && size.z > 3 && size.z < 6);
});

test('the portable tree preserves instance transforms but strips invisible, shadow and runtime data', () => {
  const source = new Group();
  const geometry = new BoxGeometry();
  const material = new MeshStandardMaterial();
  const tile = new InstancedMesh(geometry, material, 1);
  tile.name = 'tile';
  tile.setMatrixAt(0, new Matrix4().makeTranslation(5, 0, 0));
  const hidden = new Mesh(geometry, material);
  hidden.name = 'hidden';
  hidden.visible = false;
  source.userData.runtime = source;
  source.add(tile, hidden);
  const result = portableMeshTree(source);
  assert.equal(result.getObjectByName('tile-1').matrix.elements[12], 5);
  assert.equal(result.getObjectByName('hidden'), undefined);
  assert.deepEqual(result.userData, {});
});
