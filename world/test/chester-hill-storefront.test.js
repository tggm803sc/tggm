import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { buildHillStorefront, buildHillStorefrontStudy } from '../src/world/builder/chester-hill-storefront.js';

test('original storefront has stable orientation and bounded procedural geometry', () => {
 const front = buildHillStorefront({variant:'tan',x:5,z:12,heading:Math.PI/2});
 assert.deepEqual(front.position.toArray(),[5,0,12]);
 const direction = new Vector3(0,0,1).applyQuaternion(front.quaternion);
 assert.ok(direction.x > .99);
 assert.equal(front.userData.status,'historically-inspired-not-surveyed');
 assert.equal(front.children.filter(node=>node.name==='upper-sash').length,3);
 assert.ok(front.children.length < 30);
 assert.throws(()=>buildHillStorefront({variant:'__proto__'}));
 assert.throws(()=>buildHillStorefront({heading:NaN}));
});
test('sample row keeps the three authored facades from intersecting', () => {
 const row = buildHillStorefrontStudy();
 const bounds=row.children.map(building=>new Box3().setFromObject(building));
 assert.equal(bounds.length,3);
 assert.ok(bounds[0].max.x < bounds[1].min.x && bounds[1].max.x < bounds[2].min.x);
});
