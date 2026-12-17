import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildAirport } from '../src/world/game/airport.js';
import { dressRoadLinks } from '../src/world/game/road-link-dressing.js';
import { validWeatherVolume,rainIntersectsRoof } from '../src/world/game/weather-exclusion.js';
import { HOUSES, STORES } from '../src/world/life/neighborhood.js';
import { readableSignMaterial, roadSignTexture } from '../src/world/game/meshes.js';
import { auditSceneSigns } from '../src/world/reality/graphics-supervisor.js';

const dom = installDom();
after(() => dom.restore());

test('Chester has authored sign textures for every house, business, bus and exit', () => {
  const { root } = buildNeighbourhood({ settings: { quality: 'low' } });
  const required = [...HOUSES, ...STORES].map(row => 'chester-sign-' + row.id);
  required.push('chester-sign-bus-stop', 'sign-sc9-east');
  const result = auditSceneSigns(root, { required });
  assert.deepEqual(result.issues, []);
  assert.ok(result.checked >= required.length);
  assert.equal(root.getObjectByName('chester-highway-exit-sign'),undefined);
});

test('I-77 guide signs have complete text, textures and geometry', () => {
  const { root } = buildCorridor({ settings: { quality: 'low' } });
  const result = auditSceneSigns(root, { required: [
    'i77-exit-65-north-gantry',
    'corridor-sign-exit-82-rock-hill',
    'corridor-sign-welcome-to-north-carolina',
    'corridor-sign-721-east-apartments',
  ] });
  assert.deepEqual(result.issues, []);
  assert.ok(result.checked >= 8);
});

test('graphics gate detects blank, missing and hidden required signs', () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), readableSignMaterial('OFFICE'));
  mesh.name = 'office';
  mesh.userData.tggSignText = 'OFFICE';
  root.add(mesh);
  assert.deepEqual(auditSceneSigns(root, { required: ['office'] }).issues, []);
  mesh.userData.tggSignText = '';
  mesh.visible = false;
  mesh.material.map = null;
  const codes = auditSceneSigns(root, { required: ['office', 'exit'] }).issues.map(issue => issue.code);
  for (const code of ['blank-sign', 'hidden-sign', 'missing-sign-texture', 'missing-required-sign']) assert.ok(codes.includes(code));
  assert.equal(roadSignTexture('   '), null);
  assert.equal(roadSignTexture('OFFICE', { width: 0 }), null);
});

test('connected airport has an audited return sign, paved exit and roof exclusions',()=>{
  const airport=buildAirport({settings:{dynamicLights:0,propDensity:0.5}});
  dressRoadLinks('scene-airport',airport);
  assert.deepEqual(auditSceneSigns(airport.root,{required:['road-link-direction-sign-meridian-main-city']}).issues,[]);
  assert.ok(airport.map.roads.some(road=>road.x-road.w/2<=159 && road.x+road.w/2>=162 && Math.abs(road.z-80)<=road.d/2));
  assert.ok(airport.weatherExclusions.every(validWeatherVolume));
  assert.ok(airport.weatherExclusions.some(volume=>volume.id==='airport-terminal'));
  assert.equal(rainIntersectsRoof(0,5,-52,0,4,-52,airport.weatherExclusions),true);
  assert.equal(rainIntersectsRoof(151,5,80,151,4,80,airport.weatherExclusions),false);
});
