import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {cappedBackBufferRatio} from '../src/world/game/device-quality-targets.js';
import {QUALITY_PROFILES} from '../src/world/game/engine.js';
import {sodiumNightWeight,mountSodiumLenses,SODIUM_COLOR} from '../src/world/game/street-sodium.js';
import {createAudio} from '../src/world/game/audio.js';

test('effective render profiles preserve 220 m PC, 130 m balanced mobile and a 90 m low fallback',()=>{
  const [p,b,l]=['pc-high','mobile-balanced','mobile-low'].map(k=>QUALITY_PROFILES[k]);
  assert.deepEqual([p.drawDistance,p.frameRate,p.shadows],[220,60,true]);
  assert.deepEqual([b.drawDistance,b.frameRate,b.shadows],[130,30,false]);
  assert.deepEqual([l.drawDistance,l.frameRate,l.shadows],[90,30,false]);
});
test('pixel ceilings bound both orientations and do not force a larger buffer',()=>{
  assert.equal(cappedBackBufferRatio({width:2560,height:1440,ratio:2}),1);
  assert.equal(cappedBackBufferRatio({width:1536,height:864,ratio:2}),2560/1536);
  assert.equal(cappedBackBufferRatio({width:1080,height:1920,ratio:3,mobile:true}),1);
  assert.equal(cappedBackBufferRatio({width:1920,height:1080,ratio:3,mobile:true}),1);
  assert.equal(cappedBackBufferRatio({width:360,height:800,ratio:2,mobile:true}),2);
  assert.equal(cappedBackBufferRatio({width:720,height:1600,ratio:.9,mobile:true}),.9);
});
test('sodium fades on the city clock without adding mobile lights or cross-scene bleed',()=>{
  assert.equal(sodiumNightWeight(12),0);
  assert.equal(sodiumNightWeight(2),1);
  assert.ok(sodiumNightWeight(19)>0&&sodiumNightWeight(19)<1);
  assert.ok(sodiumNightWeight(7)>0&&sodiumNightWeight(7)<1);
  const original=new THREE.MeshStandardMaterial({emissive:'#ffffff',emissiveIntensity:.4});
  const group=()=>{const g=new THREE.Group();const lens=new THREE.Mesh(new THREE.BoxGeometry(),original);
    lens.name='sodium';g.add(lens);return {g,lens};};
  const mobile=group(),desktop=group();
  const a=mountSodiumLenses(mobile.g,['sodium']);
  const b=mountSodiumLenses(desktop.g,['sodium'],{light:true,practicals:[{x:0,y:3,z:0}]});
  a.update(23,{x:0,z:0});b.update(12,{x:0,z:0});
  assert.notEqual(mobile.lens.material,desktop.lens.material);
  assert.equal(mobile.lens.material.emissive.getHexString(),SODIUM_COLOR.slice(1));
  assert.ok(mobile.lens.material.emissiveIntensity>2);
  assert.ok(!mobile.g.children.some(x=>x.isLight));
  assert.equal(desktop.g.getObjectByName('tgg-sodium-local-practical').intensity,0);
  b.update(23,{x:0,z:0});
  assert.equal(desktop.g.getObjectByName('tgg-sodium-local-practical').intensity,14);
  b.update(23,{x:30,z:0});
  assert.equal(desktop.g.getObjectByName('tgg-sodium-local-practical').intensity,0);
  assert.equal(original.emissiveIntensity,.4);
});
test('WebKit-like audio waits for input, retries interruption on input, and respects mute',async()=>{
  let initialized=0,resumes=0;
  const ctx={state:'suspended',destination:{},createGain:()=>({gain:{},connect(){}}),
    resume(){resumes++;if(resumes===1)return Promise.reject(Error('gesture not accepted'));this.state='running';return Promise.resolve();}};
  const a=createAudio({deferUntilGesture:true,enabled:false,createContext:()=>{initialized++;return ctx;}});
  a.unlock();assert.equal(initialized,0);a.setMuted(false);assert.equal(initialized,0);
  a.unlock();assert.equal(initialized,1);assert.equal(resumes,1);a.unlock();assert.equal(resumes,1);
  await new Promise(r=>setImmediate(r));
  ctx.state='interrupted';a.unlock();assert.equal(resumes,2);
  assert.equal(ctx.state,'running');
});
