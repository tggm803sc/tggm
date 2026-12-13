import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { MOVE_IN, UNIT_2B_DETAIL_ANCHORS } from '../src/world/life/apartments.js';

const scene = buildApartments({ settings: { dynamicLights: 0 } });
const meshNames = new Set();
// Named props are merged into batches and kept as zero-draw anchors: the name
// still resolves, and the anchor records the world box its geometry occupies.
const mergedProps = new Map();
scene.root.traverse((node) => {
  if (node.isMesh && node.name) meshNames.add(node.name);
  if (node.userData?.tggMerged) mergedProps.set(node.name, node);
});
function detailMesh(name) {
  const anchor = mergedProps.get(name);
  if (anchor) return anchor.userData.mergedBounds || null;
  return meshNames.has(name) ? {} : null;
}
const anchors = new Map(scene.homeAnchors.map((anchor) => [anchor.id, anchor]));

function blockedAt(x, z, radius = 0.42) {
  return scene.colliders.find(
    (collider) =>
      x + radius > collider.minX &&
      x - radius < collider.maxX &&
      z + radius > collider.minZ &&
      z - radius < collider.maxZ,
  );
}

test('unit 2B has named, visible detail in every room', () => {
  const expected = [
    'apartment-bed-duvet',
    'apartment-bed-headboard',
    'apartment-bed-pillow-left',
    'apartment-dresser',
    'apartment-bedroom-art',
    'apartment-sofa-back',
    'apartment-coffee-table-top',
    'apartment-living-rug',
    'apartment-floor-lamp-shade',
    'apartment-kitchen-worktop',
    'apartment-kitchen-sink',
    'apartment-kitchen-cabinet-left',
    'apartment-fridge-handle',
    'apartment-kitchen-window',
    'apartment-toilet-tank',
    'apartment-bath-vanity',
    'apartment-bath-shower-tray',
    'apartment-bath-screen',
    'apartment-studio-worktop',
    'apartment-studio-mic',
    'apartment-acoustic-panel-0',
    'apartment-studio-window',
    'apartment-living-plant-leaf',
    'apartment-bedroom-plant-leaf',
  ];
  for (const name of expected) {
    const bounds = detailMesh(name);
    assert.ok(bounds, `missing visible detail mesh: ${name}`);
    // A merged prop must carry real geometry, not just a leftover name.
    if (bounds.minX !== undefined) {
      assert.ok(
        bounds.maxX - bounds.minX > 0.01 || bounds.maxY - bounds.minY > 0.01 || bounds.maxZ - bounds.minZ > 0.01,
        `${name} has no geometry in its batch`,
      );
    }
  }
  const named = new Set([...meshNames, ...mergedProps.keys()]);
  assert.ok(named.size >= 40, `the apartment carries real detail (${named.size} named props)`);
});

test('the original anchors are preserved and the new detail anchors are merged', () => {
  const original = ['office', 'unit', 'boxes', 'bed', 'kitchen', 'studio', 'laundry', 'courtyard', 'roof', 'parking', 'exit'];
  for (const id of original) assert.ok(anchors.has(id), `missing original anchor: ${id}`);
  for (const anchor of UNIT_2B_DETAIL_ANCHORS) {
    assert.deepEqual(anchors.get(anchor.id), anchor, `${anchor.id} comes from the pure data layer`);
  }
  assert.equal(MOVE_IN.length, 7, 'the move-in checklist shape is unchanged');
  assert.equal(anchors.get('living').x, 10.5);
  assert.equal(anchors.get('bathroom').x, 8.25);
});

test('the kitchen and bathroom anchors are inside unit 2B, not the hall', () => {
  const kitchen = anchors.get('kitchen');
  const bathroom = anchors.get('bathroom');
  for (const [name, anchor] of [['kitchen', kitchen], ['bathroom', bathroom]]) {
    assert.ok(anchor.x >= 6 && anchor.x <= 26, `${name}.x is inside the unit (${anchor.x})`);
    assert.ok(anchor.z >= -4 && anchor.z <= 8, `${name}.z is inside the unit (${anchor.z})`);
    assert.equal(blockedAt(anchor.x, anchor.z), undefined, `${name} approach is not inside furniture`);
  }
  assert.notEqual(kitchen.x, 4.0, 'the old outside-the-unit kitchen anchor is gone');
  assert.equal(anchors.get('studio').x, 14.8, 'the verified recording-corner anchor stays put');
  assert.equal(anchors.get('bed').x, 15.4, 'the verified bed anchor stays put');
});

test('the unit door, bedroom opening, bath opening and studio aisle stay clear', () => {
  const lanes = [
    ['unit entry', 6.5, -0.5],
    ['unit entry inner', 7.2, -0.5],
    ['bedroom opening', 11.5, 1.6],
    ['bathroom approach', 8.25, 0.35],
    ['kitchen aisle', 10.3, -2.3],
    ['living aisle', 10.5, 4.2],
    ['studio aisle', 14.8, 0.2],
  ];
  for (const [label, x, z] of lanes) {
    assert.equal(blockedAt(x, z), undefined, `${label} is blocked by ${blockedAt(x, z)?.tag || 'geometry'}`);
  }
});


test('the 2B recording desk uses three small batches and preserves the physical interaction', () => {
  const sets = [
    ['apartment-studio-desk-legs',4], ['apartment-studio-white-keys',14], ['apartment-studio-black-keys',10],
  ];
  for (const [name,count] of sets) {
    const item = scene.root.getObjectByName(name);
    assert.ok(item?.isInstancedMesh, name + ' keeps one instance batch');
    assert.equal(item.count,count);
    assert.equal(item.geometry.index.count / 3,12);
  }
  assert.ok(detailMesh('apartment-studio-worktop'));
  assert.ok(detailMesh('apartment-studio-mic'));
  assert.deepEqual(scene.colliders.find(({tag}) => tag==='studio-desk'),{
    minX:14.8-2.2/2,maxX:14.8+2.2/2,minZ:-1.4-.7/2,maxZ:-1.4+.7/2,
    y:0,top:.76,tag:'studio-desk',maxY:.76,
  });
  assert.equal(anchors.get('studio').x,14.8);
  assert.equal(anchors.get('studio').z,-.4);
  assert.equal(blockedAt(14.8,.2),undefined);
});
