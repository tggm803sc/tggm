import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildAirport } from '../src/world/game/airport.js';
import { dressRoadLinks } from '../src/world/game/road-link-dressing.js';
import { validWeatherVolume,rainIntersectsRoof } from '../src/world/game/weather-exclusion.js';
import { blockedByCapsule,buildSurfaceIndex,stepFoot } from '../src/world/game/foot-physics.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { availableFurnitureSeat } from '../src/world/game/furniture-seating.js';
import { HOUSES, STORES } from '../src/world/life/neighborhood.js';
import { readableSignMaterial, roadSignTexture } from '../src/world/game/meshes.js';
import { auditSceneSigns } from '../src/world/reality/graphics-supervisor.js';

const dom = installDom();
after(() => dom.restore());

test('Chester has authored sign textures for every house, business, bus and exit', () => {
  const { root } = buildNeighbourhood({ settings: { quality: 'low' } });
  const required = [...HOUSES, ...STORES].map(row => 'chester-sign-' + row.id);
  required.push('chester-sign-bus-stop', 'sign-sc9-east', 'chester-highway-exit-sign');
  const result = auditSceneSigns(root, { required });
  assert.deepEqual(result.issues, []);
  assert.ok(result.checked >= required.length);
});

test('I-77 guide signs have complete text, textures and geometry', () => {
  const { root } = buildCorridor({ settings: { quality: 'low' } });
  const result = auditSceneSigns(root, { required: [
    'corridor-sign-i-77-north-charlotte',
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

test('airport terminal doors physically open into the same world and benches are usable',()=>{
  const airport=buildAirport({settings:{dynamicLights:0,propDensity:0.5}});
  assert.equal(airport.doors.length,4);
  assert.equal(airport.furnitureSeats.length,8);
  assert.ok(airport.root.getObjectByName('terminal-roof'));
  assert.ok(airport.root.getObjectByName('terminal-floor'));
  assert.deepEqual(auditSceneSigns(airport.root,{required:[
    'airport-interior-information','airport-interior-arrivals','airport-interior-exit'
  ]}).issues,[]);
  const surfaces=buildSurfaceIndex(airport.grounds);
  const closed=[...airport.colliders,...doorPanels(airport.doors)];
  const open=[...airport.colliders,...doorPanels(airport.doors.map(d=>({...d,open:1})))];
  for(const x of [-26,-9,9,26]){
    assert.ok(blockedByCapsule(closed,x,-37,0),'closed door blocks the threshold');
    assert.equal(blockedByCapsule(open,x,-37,0),null,'open door is not a solid slab');
    let state={x,y:0,z:-34,vy:0,grounded:true};
    for(let i=0;i<240;i++) state=stepFoot(state,{dirX:0,dirZ:-1,speed:2.6},{colliders:open,surfaces,floorY:0},1/60);
    assert.ok(state.z < -43,'walk into the terminal with normal physics');
    for(let i=0;i<240;i++) state=stepFoot(state,{dirX:0,dirZ:1,speed:2.6},{colliders:open,surfaces,floorY:0},1/60);
    assert.ok(state.z > -35,'walk back to the same apron');
  }
  for(const seat of airport.furnitureSeats){
    assert.equal(availableFurnitureSeat(airport.furnitureSeats,{x:seat.approachX,z:seat.approachZ},airport.colliders)?.id,seat.id);
  }
  assert.ok(airport.weatherExclusions.every(validWeatherVolume));
  assert.equal(rainIntersectsRoof(9,2,-42,9,1,-42,airport.weatherExclusions),true);
  assert.equal(rainIntersectsRoof(9,2,-29,9,1,-29,airport.weatherExclusions),true);
  assert.equal(rainIntersectsRoof(9,2,-15,9,1,-15,airport.weatherExclusions),false);
});
