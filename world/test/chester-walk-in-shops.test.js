import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { CHESTER_SHOP_FRONTAGE } from '../src/world/game/chester-shop-frontage.js';
import { moveCapsule,blockedByCapsule,groundAt,buildSurfaceIndex } from '../src/world/game/foot-physics.js';
import { chesterShopInfo,chesterShopSite,insideChesterShop } from '../src/world/life/chester-walk-in-shops.js';
import { doActivity } from '../src/world/life/city-activities.js';
import { createCareerSave } from '../src/world/save.js';
import { promptKind } from '../src/world/ui/hud-context.js';

test('diner and hardware retain real leaves, clear entrances and strong glazing alongside the one canonical Second Spin door',()=>{
  for(const streetFrame of [true,false]){
    const block=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}});
    assert.deepEqual(block.chesterShops.map(site=>site.id).sort(),['chester-counter','eastside-hardware']);
    const records=block.chesterArchitecture.recordsDoor;
    assert.equal(records.x,chesterShopSite('second-spin').door.x);
    assert.equal(records.z,18.43+(streetFrame?0:17));
    assert.equal(block.doors.some(row=>row.id==='walk-in-second-spin'),false,'no competing street entrance');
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

test('Main business frontage paves the real route between both shop doors without taking street space',()=>{
 const f=CHESTER_SHOP_FRONTAGE;assert.ok(f.minZ>16.5);
 for(const streetFrame of [true,false]){
   const b=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}}),offset=streetFrame?0:17;
   const surface=buildSurfaceIndex(b.grounds),z=f.walkZ+offset;
   for(let x=-47.7;x<=-12.1;x+=.15){
     const ground=groundAt(surface,x,z,{feetY:.3});
     assert.equal(ground?.surface?.tag,'chester-shop-frontage',x+' pavement');
     assert.equal(blockedByCapsule(b.colliders,x,z,ground.top),null,x+' clear walking capsule');
   }
   for(const site of b.chesterShops){
     assert.ok(b.root.getObjectByName(site.id+'-front-entry-landing'));
     assert.ok(b.grounds.some(g=>g.tag==='chester-shop-frontage'&&g.minX<site.door.x&&g.maxX>site.door.x&&g.minZ<=site.door.z&&g.maxZ>=site.door.z));
   }
 }
});
