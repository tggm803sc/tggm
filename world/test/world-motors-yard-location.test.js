import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMotorsYard,isAtMotorsDyno,MOTORS_YARD } from '../src/world/game/motors-yard-scene.js';
import { awardLowriderAppeal,hydraulicHeight } from '../src/world/game/motors-hydraulics.js';
import { DISTRICT_ROADS,DISTRICT_BOUNDS,DISTRICT_BUILDINGS } from '../src/world/data/district.js';

test('the real east side dyno is reachable without putting a collision wall in a traffic lane',()=>{
  const yard=buildMotorsYard();
  const {x,z}=MOTORS_YARD.pad;
  assert.ok(x>DISTRICT_BOUNDS.minX&&x<DISTRICT_BOUNDS.maxX&&z>DISTRICT_BOUNDS.minZ&&z<DISTRICT_BOUNDS.maxZ);
  assert.equal(isAtMotorsDyno({x,z}),true);
  assert.equal(isAtMotorsDyno({x:92,z}),false);
  for(const box of yard.colliders){
    for(const r of DISTRICT_ROADS){
      const hit=box.minX<r.x+r.w/2&&box.maxX>r.x-r.w/2&&box.minZ<r.z+r.d/2&&box.maxZ>r.z-r.d/2;
      assert.equal(hit,false,box.tag+' clips '+r.id);
    }
    assert.ok(!(box.minX<x+1.2&&box.maxX>x-1.2&&box.minZ<z+2.4&&box.maxZ>z-2.4),box.tag);
  }
  for(const b of DISTRICT_BUILDINGS.filter(b=>b.height>0)){
    const gapX=Math.abs(x-b.x)-b.w/2, gapZ=Math.abs(z-b.z)-b.d/2;
    assert.ok(gapX>2||gapZ>3,`dyno overlaps ${b.id}`);
    for(const box of yard.colliders){
      assert.ok(box.maxX<=b.x-b.w/2||box.minX>=b.x+b.w/2||
        box.maxZ<=b.z-b.d/2||box.minZ>=b.z+b.d/2,`${box.tag} overlaps ${b.id}`);
    }
  }
  assert.ok(yard.grounds.some(ground=>ground.minX<x&&ground.maxX>x&&ground.minZ<z&&ground.maxZ>z));
  assert.ok(yard.root.getObjectByName('motors-back-post'));
});
test('Velvet lift stays off the tyres limits and crowd appeal can only pay once per day',()=>{
  assert.equal(hydraulicHeight(0),0);
  assert.ok(hydraulicHeight(.62)>.1&&hydraulicHeight(.62)<=.18);
  assert.equal(hydraulicHeight(2),0);
  const save={world:{entry:{stage:'chester'}},profile:{reputation:30,cash:15}};
  const next=awardLowriderAppeal(save,{day:4,spot:'charlotte'});
  assert.equal(next.profile.reputation,34);
  assert.equal(next.profile.cash,15);
  assert.equal(save.profile.reputation,30);
  assert.equal(awardLowriderAppeal(next,{day:4,spot:'chester'}),null);
});
