import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { moveCapsule,blockedByCapsule } from '../src/world/game/foot-physics.js';
import { chesterShopInfo,chesterShopSite,insideChesterShop } from '../src/world/life/chester-walk-in-shops.js';
import { doActivity } from '../src/world/life/city-activities.js';
import { createCareerSave } from '../src/world/save.js';
import { promptKind } from '../src/world/ui/hud-context.js';

test('each main-street walk-in has a real leaf, clear entrance and strong glazing in both old Chester coordinate frames',()=>{
  for(const streetFrame of [true,false]){
    const block=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}});
    assert.equal(block.chesterShops.length,3);
    for(const site of block.chesterShops){
      const raw=chesterShopSite(site.id);
      assert.equal(site.door.z,raw.door.z+(streetFrame?0:17));
      const door=block.doors.find(row=>row.id===site.doorId);
      assert(door?.solidLeaf&&door.group.isGroup);
      const outside={x:site.door.x,z:site.door.z-.66,y:.065};
      const goalZ=site.door.z+1.30;
      const props=[...block.colliders,...doorPanels([{...door,open:0}])];
      const closed=moveCapsule(outside,0,goalZ-outside.z,props);
      assert(closed.blockedZ&&closed.z<site.door.z,site.id+' shut leaf');
      const movable=[...block.colliders,...doorPanels([{...door,open:1}])];
      const inShop=moveCapsule(outside,0,goalZ-outside.z,movable);
      assert.equal(inShop.blocked,false,site.id+' open jamb');
      assert(insideChesterShop(site,inShop));
      if(site.id==='second-spin'){
        // After clearing the swinging leaf, ordinary cornering remains possible
        // across a full 1.0 m depth of aisle instead of a sub-stride seam.
        const near=site.door.z+2.42,far=site.door.z+3.42;
        for(const z of [near,(near+far)/2,far]){
          const cross=moveCapsule({x:site.door.x,z,y:.065},site.service.x-site.door.x,0,movable);
          assert.equal(cross.blocked,false,'clear record front aisle at depth '+(z-site.door.z));
          assert.equal(moveCapsule({...cross,y:.065},0,site.service.z-z,movable).blocked,false,'clear route to service');
        }
      }
      assert.equal(moveCapsule({...inShop,y:.065},0,outside.z-inShop.z,movable).blocked,false,site.id+' safe exit');
      assert(moveCapsule({...outside,x:site.minX+1.5},0,goalZ-outside.z,movable).blockedZ,'glass/sill is not a fake entrance');
      assert.equal(blockedByCapsule(block.colliders,site.service.x,site.service.z,.065),null);
      assert(block.weatherExclusions.some(volume=>volume.id===site.id));
      assert(block.root.getObjectByName(site.id+'-service-mark'));
    }
    assert(block.doors.some(row=>row.id==='chester-market-entry'),'Market stayed a real door');
    assert(block.streetballVenues.some(row=>row.id==='chester-court'),'The existing physical park court stayed playable');
  }
});

test('local confirmation reuses actual shop hours, costs and needs, never a distant same-name place',()=>{
  const seed=createCareerSave({profile:{id:'walk-in',name:'Jordan',cash:80}}).save;
  const diner=chesterShopSite('chester-counter'),records=chesterShopSite('second-spin');
  assert.equal(chesterShopSite('meridian-diner'),null);
  assert.equal(chesterShopSite('studio-808'),null);
  const hardware=chesterShopSite('eastside-hardware');
  assert.equal(chesterShopInfo(hardware,{hour:6,day:2}).open,false);
  assert.equal(chesterShopInfo(hardware,{hour:12,day:2}).cost,16);
  assert.equal(chesterShopInfo(hardware,{hour:12,day:2}).minutes,35);
  assert.equal(doActivity(seed,hardware.activity,{hour:12,day:2}).save.profile.cash,64);
  assert.equal(chesterShopSite('main-street-garage'),null);
  assert.equal(chesterShopInfo(records,{hour:10,day:2}).open,false);
  assert.equal(chesterShopInfo(records,{hour:12,day:2}).cost,18);
  assert.equal(chesterShopInfo(diner,{hour:12,day:2}).cost,11);
  assert.equal(doActivity(seed,records.activity,{hour:10,day:2}).save,seed);
  assert.equal(doActivity(seed,records.activity,{hour:12,day:2}).save.profile.cash,62);
  assert.equal(doActivity(seed,diner.activity,{hour:12,day:2}).save.profile.cash,69);
  assert.equal(seed.profile.cash,80);
  assert.equal(promptKind('Press E / X · Open Second Spin Records door'),'action');
  assert.equal(promptKind('Closed · Second Spin Records · 11:00–20:00'),'guide');
  assert.equal(promptKind('Walk through · Enter Second Spin Records'),'guide');
});
