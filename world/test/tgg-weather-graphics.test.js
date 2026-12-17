import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildStudio } from '../src/world/game/studio.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { createWeatherFx } from '../src/world/game/weather-fx.js';
import { validWeatherVolume, rainIntersectsRoof, sceneRainAmount } from '../src/world/game/weather-exclusion.js';
import { applyWetness } from '../src/world/reality/surfaces.js';

const dom = installDom();
after(() => dom.restore());

test('actual residential and studio builders register valid weather volumes', () => {
  const home = buildFamilyHome({ settings: { quality: 'low', dynamicLights: 0 } });
  const apartments = buildApartments({ settings: { quality: 'low' } });
  const studio = buildStudio({ settings: { quality: 'low' } });
  for (const scene of [home, apartments, studio]) {
    assert.ok(scene.weatherExclusions.length > 0);
    assert.ok(scene.weatherExclusions.every(validWeatherVolume));
  }
  const volumes = apartments.weatherExclusions;
  for (const id of ['lobby','office','hall','unit-2b','laundry']) {
    const v = volumes.find(v => v.id === id);
    assert.ok(v);
    assert.ok(apartments.root.getObjectByName('apartment-ceiling-'+id));
    const x = (v.minX+v.maxX)/2, z = (v.minZ+v.maxZ)/2;
    assert.equal(rainIntersectsRoof(x,2,z,x,1,z,volumes), true);
  }
  assert.equal(rainIntersectsRoof(0,2,24,0,1,24,volumes), false, 'parking stays outside');
  assert.equal(rainIntersectsRoof(2,5,-10,2,4,-10,volumes), false, 'roof terrace stays outside');
  assert.equal(sceneRainAmount('scene-apartments',apartments,0.8),0.8);
  assert.equal(sceneRainAmount('scene-apartments',{},0.8),0);
  assert.equal(sceneRainAmount('scene-studio',studio,0.8),0);
  assert.equal(sceneRainAmount('scene-venue-test',{venue:{}},0.8),0);
  assert.equal(sceneRainAmount('scene-corridor',{},0.8,false),0);
  for (const number of ['1A','2A','2B','2C']) {
    assert.ok(apartments.root.getObjectByName('apartment-door-number-'+number)?.material.map);
  }
});

test('rain buffer contains no visible segments crossing roof volume', () => {
  const scene = new THREE.Scene();
  const fx = createWeatherFx({ scene, profile:'mobile' });
  const v = {id:'test-room',minX:-12,maxX:12,minZ:-12,maxZ:12,minY:0,maxY:3};
  let total = 0;
  for(let tick=0; tick<60; tick++) {
    const frame = fx.update({rain:0.8,wind:0.5,delta:0.05,exclusions:[v]});
    const pos = fx.mesh.geometry.attributes.position.array;
    assert.equal(fx.mesh.geometry.drawRange.count,frame.count*2);
    total += frame.count;
    for(let i=0;i<frame.count;i++) {
      const k=i*6;
      assert.equal(rainIntersectsRoof(pos[k],pos[k+1],pos[k+2],pos[k+3],pos[k+4],pos[k+5],[v]),false);
    }
  }
  assert.ok(total>0,'outdoor rain remains visible');
  assert.equal(fx.update({rain:0}).count,0);
  fx.dispose();
});

test('actual Chester and corridor asphalt register shared weather-reactive materials', () => {
  for (const build of [buildNeighbourhood,buildCorridor]) {
    const scene = build({ settings:{quality:'low'} });
    const road = scene.roads[0];
    assert.equal(road.userData.tggTravelRoad,true);
    assert.ok(road.isMeshStandardMaterial);
    const dry = road.roughness;
    let meshes=0;
    scene.root.traverse(node => {
      if(node.isMesh && node.material===road) {
        meshes++;
        assert.ok(node.geometry.attributes.uv.count>0);
      }
    });
    assert.ok(meshes>1);
    applyWetness(scene.roads,1);
    assert.ok(road.roughness<dry);
    applyWetness(scene.roads,0);
    assert.equal(road.roughness,dry);
  }
});
