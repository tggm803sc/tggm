import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { applyActionOpening,crossedActionOpening,readActionOpening } from '../src/world/action-opening.js';
import { buildChesterActionScene } from '../src/world/game/action-opening-scene.js';
import { createCareerSave,loadSave,writeSave } from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import { movingDayState,awaitingStarterGarageDeparture } from '../src/world/entry.js';
const fresh=()=>createCareerSave({profile:createPlayerProfile({avatar:defaultAvatarConfig({name:'Jordan'}),backgroundId:'graft',careerId:'producer',now:10}).profile,now:10}).save;

test('only new armed careers and actual outward front crossing activate the opening',()=>{
  const s=fresh();
  assert.deepEqual(readActionOpening(s),{state:'armed'});
  const old={...s,world:{...s.world}};
  delete old.world.actionOpening;
  assert.equal(applyActionOpening(old,'porch-exit').ok,false);
  assert.equal(crossedActionOpening({x:0,z:7},{x:0,z:7.4}),true);
  assert.equal(crossedActionOpening({x:0,z:7.4},{x:0,z:7}),false);
  assert.equal(crossedActionOpening({x:2,z:7},{x:2,z:7.4}),false);
});
test('deferral, Continue and each optional branch protect existing Moving Day, cash and starter',()=>{
  for(const choice of ['cypher','pickup','trial']){
    const old=fresh();
    const first=applyActionOpening(old,'porch-exit');
    assert.deepEqual(readActionOpening(first.save),{state:'pending'});
    const deferred=applyActionOpening(first.save,'choose',{choice:'later'});
    assert.equal(deferred.save,first.save);
    const cache=new Map(),storage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)};
    assert.equal(writeSave(deferred.save,storage).ok,true);
    const loaded=loadSave(old.slot,storage).save;
    assert.deepEqual(readActionOpening(loaded),{state:'pending'});
    const row=applyActionOpening(loaded,'choose',{choice});
    assert.ok(row.ok);
    assert.deepEqual(movingDayState(row.save),movingDayState(loaded));
    assert.equal(awaitingStarterGarageDeparture(row.save),true);
    assert.equal(row.save.profile.cash,old.profile.cash);
    assert.deepEqual(row.save.world.garage,old.world.garage);
    assert.equal(applyActionOpening(row.save,'porch-exit').save,row.save);
    assert.equal(applyActionOpening(row.save,'choose',{choice}).save,row.save);
  }
});
test('the isolated scene has an arriving sedan, runner and stationary reduced-motion recovery',()=>{
  const root=new Group(),anim=buildChesterActionScene(root,{arriving:true,offsetZ:-17});
  const before=anim.snapshot();
  assert.ok(root.getObjectByName('static-order-sedan'));
  assert.equal(before.actor,false);
  for(let i=0;i<22;i++)anim.update(.10);
  assert.equal(anim.snapshot().actor,true);
  assert.ok(anim.snapshot().x>before.x);
  const steady=buildChesterActionScene(new Group(),{reduced:true,arriving:true});
  assert.deepEqual(steady.snapshot(),{x:anim.snapshot().x,z:anim.snapshot().z+17,actor:true,ready:true});
});
