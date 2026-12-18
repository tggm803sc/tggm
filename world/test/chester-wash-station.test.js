import assert from 'node:assert/strict';
import test from 'node:test';
import { Group,MeshStandardMaterial } from 'three';
import { makeChesterWashStation } from '../src/world/game/chester-wash-station.js';

test('on-pavement wash animates a stopped vehicle and only alters paint finish',()=>{
  const root=new Group(),material=new MeshStandardMaterial({roughness:.6});
  const mesh={userData:{paint:material}},entrance={x:829,z:90};
  const wash=makeChesterWashStation(root,entrance,{mobile:true});
  assert.equal(root.getObjectByName('palmetto-wash-water-jets').count,12);
  assert.equal(wash.start({x:829,z:95.6,speed:2},mesh),false);
  const vehicle={x:829,z:95.6,speed:0};
  assert.ok(wash.start(vehicle,mesh));
  assert.equal(wash.start(vehicle,mesh),false);
  for(let i=0;i<211;i++)wash.step(1/60,{vehicle,mesh});
  assert.equal(wash.snapshot().completed,1);
  assert.ok(material.roughness<.6);
  wash.releasePaint();
  assert.equal(material.roughness,.6);
  assert.ok(wash.start(vehicle,mesh));
  wash.step(.09,{vehicle:{...vehicle,x:835},mesh});
  assert.equal(wash.snapshot().remaining,0);
  assert.equal(wash.snapshot().completed,1);
});
