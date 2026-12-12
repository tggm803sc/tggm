import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene, MeshStandardMaterial} from 'three';
import {weatherAt,weatherBlock} from '../src/world/weather.js';
import {createSnowFx} from '../src/world/game/weather-fx.js';
import {applyRoadPbr} from '../src/world/upgrade-2027/threejs-3d-adapter.mjs';

test('snow requires opt-in and carries from block 3 into midnight',()=>{
 assert.equal(weatherBlock(1,3,3).snow,0);
 assert.equal(weatherBlock(1,3,3,{allowSnow:true}).snow,0.7);
 assert.equal(weatherAt({day:2,hour:0,seed:3,allowSnow:true}).snow,0.7);
});
test('all block boundaries have finite, continuous precipitation',()=>{
 for(let seed=0;seed<128;seed++)for(const hour of [6,12,18,24]){
  const a=weatherAt({day:1,hour:hour-0.0001,seed,allowSnow:true});
  const b=weatherAt({day:hour===24?2:1,hour:hour%24,seed,allowSnow:true});
  for(const key of ['rain','snow'])assert.ok(Math.abs(a[key]-b[key])<0.02);
 }
});
test('plain and textured roads restore after snow clears',()=>{
 for(const textured of [false,true]){
 const m=new MeshStandardMaterial({color:0x424242,roughness:0.7,metalness:0.2});
 m.userData.tggTravelRoad=textured;
 const read=()=>[m.color.getHex(),m.roughness,m.metalness];
 applyRoadPbr([m],0); const dry=read();
 applyRoadPbr([m],0,0.7);assert.notDeepEqual(read(),dry);
 applyRoadPbr([m],0,0);assert.deepEqual(read(),dry);
 }
});
test('mobile snow respects budget, toggle and disposal',()=>{
 const scene=new Scene(),fx=createSnowFx({scene,profile:'mobile'});
 assert.equal(fx.update({snow:1,delta:0.02}).count,240);
 assert.equal(fx.update({snow:1,enabled:false}).visible,false);
 fx.dispose();assert.equal(scene.children.length,0);
});
