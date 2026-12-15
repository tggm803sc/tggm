import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { starterShelf, withStarterShelf, showStarterShelf } from '../src/world/game/starter-bedroom-build.js';
import { createCareerSave, writeSave, readSaveSlots } from '../src/world/save.js';

test('a first-day bedroom layout mounts and persists without a lease, cash change or new collisions',()=>{
  const origin=createCareerSave({profile:{id:'fresh',name:'Jordan',careerId:'producer'}}).save;
  const scene=buildFamilyHome({settings:{dynamicLights:0}});
  const count=scene.colliders.length;
  assert.equal(starterShelf(origin),'none');
  showStarterShelf(scene,'left',()=>{});
  assert.equal(scene.root.getObjectByName('chester-starter-bedroom-shelf').position.x,-7.75);
  assert.equal(starterShelf(origin),'none','preview never writes the save');
  assert.equal(withStarterShelf(origin,'invalid'),null);
  const changed=withStarterShelf(origin,'right');
  assert.equal(changed.profile.cash,origin.profile.cash);
  const data=new Map();
  const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  assert.equal(writeSave(changed,store).ok,true);
  const [restored]=readSaveSlots(store).saves;
  assert.equal(starterShelf(restored),'right');
  showStarterShelf(scene,starterShelf(restored),()=>{});
  assert.equal(scene.root.getObjectByName('chester-starter-bedroom-shelf').position.x,-4.25);
  assert.equal(scene.colliders.length,count);
  showStarterShelf(scene,'none',()=>{});
  assert.equal(scene.root.getObjectByName('chester-starter-bedroom-shelf'),undefined);
});
