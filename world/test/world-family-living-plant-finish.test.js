import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLivingPlant,LIVING_PLANT} from '../src/world/game/home-living-finish.js';

test('the authored living plant stays one texture-free PBR mesh with the same mobile geometry budget', () => {
  const plant=buildLivingPlant();
  assert.equal(plant.name,'family-living-plant');
  assert.ok(plant.isMesh && plant.material.isMeshStandardMaterial && !Array.isArray(plant.material));
  assert.equal(plant.children.length,0);
  assert.equal(plant.material.map,null);
  assert.equal(plant.position.x,LIVING_PLANT.x);
  assert.equal(plant.position.z,LIVING_PLANT.z);
  assert.equal(plant.geometry.attributes.position.count,2664);
  assert.equal(plant.geometry.attributes.color.count,plant.geometry.attributes.position.count);
  assert.equal(plant.geometry.attributes.normal.count,plant.geometry.attributes.position.count);
  plant.geometry.computeBoundingBox();
  assert.ok(plant.geometry.boundingBox.max.y<1.4 && plant.geometry.boundingBox.min.y> -1e-5);
});
