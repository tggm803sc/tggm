import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { addCharlotteCorridorSkyline } from '../src/world/game/corridor-skyline.js';
import { makeInterstateVehicle,syncInterstateLamps } from '../src/world/game/exit65-interchange.js';
test('far Uptown volumes are a one-draw layer and Mobile Low uses fewer shapes',()=>{
  const scene=new Group();
  const near=addCharlotteCorridorSkyline(scene);
  const low=addCharlotteCorridorSkyline(scene,{mobile:true});
  assert.ok(low.count<near.count);
  assert.equal(low.root.isInstancedMesh,true);
  assert.equal(scene.children.length,2);
  low.update({z:200});assert.equal(low.root.visible,false);
  low.update({z:660});assert.equal(low.root.visible,true);
  low.update({z:40});assert.equal(low.root.visible,false);
});
test('highway fleet restores dusk lights and isolated semi brake lenses',()=>{
  const sedan=makeInterstateVehicle('sedan','#8f4040');
  const semi=makeInterstateVehicle('semi','#818040');
  const second=makeInterstateVehicle('semi','#818040');
  syncInterstateLamps(sedan,{night:true});
  syncInterstateLamps(semi,{night:true,brake:true});
  assert.equal(sedan.userData.chesterFleetLampState.night,true);
  assert.notEqual(semi.userData.interstateSemiLenses.red.color.getHex(),second.userData.interstateSemiLenses.red.color.getHex());
  syncInterstateLamps(sedan,{night:false});
  assert.equal(sedan.userData.chesterFleetLampState.night,false);
});
