import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visitStreetShop,streetShopMenu} from '../src/world/street-shops.js';
const career = cash => ({world:{day:1},profile:{cash,avatar:{name:'Jordan'}}});
test('earns an actual fresh fade and capped needs without duplicate same-day payment',()=>{
  const first = visitStreetShop(career(200),'nadine-salon','fresh-wave-fade');
  assert.ok(first.ok);
  assert.equal(first.save.profile.cash,175);
  assert.equal(first.save.profile.avatar.drip.hair,'fresh-wave-fade');
  assert.equal(first.save.world.life.streetShops.charisma,2);
  assert.equal(first.save.world.life.activities.stats.hygiene,99);
  const reload=JSON.parse(JSON.stringify(first.save));
  assert.strictEqual(visitStreetShop(reload,'nadine-salon','fresh-textured-crop').save,reload);
});
test('sneakers and all three jewelry slots survive reload, owned re-equip is free',()=>{
  let save = career(1000);
  for(const [shop,id] of [['tgg-boutique','shop-meridian-mids'],['west-end-jewels','shop-sunrise-rope'],
    ['west-end-jewels','shop-midnight-watch'],['west-end-jewels','shop-platinum-grill']]) {
    const paid=visitStreetShop(save,shop,id); assert.ok(paid.ok); save=JSON.parse(JSON.stringify(paid.save));
    assert.ok(streetShopMenu(save,shop).find(row=>row.id===id).equipped);
    assert.equal(visitStreetShop(save,shop,id).save.profile.cash,save.profile.cash);
  }
  assert.equal(save.profile.cash,540);
});
test('rejects cross-shop, unknown, and unaffordable transactions without modifying save',()=>{
  const save=career(12);
  for (const [shop,id] of [['tgg-boutique','shop-platinum-grill'],['tgg-boutique','shop-meridian-mids'],['unknown','fresh-wave-fade']]) {
    const rejected=visitStreetShop(save,shop,id);assert.equal(rejected.ok,false);assert.strictEqual(rejected.save,save);
  }
});

import {installDom} from './fixtures/headless-dom.js';
import {buildInterior} from '../src/world/game/interiors.js';
import {buildDistrict} from '../src/world/game/city.js';
import {simulateRoute} from '../src/world/game/walkability.js';
import {buildSurfaceIndex} from '../src/world/game/foot-physics.js';
import {venueById,venueSceneId} from '../src/world/venues.js';
import {createCareerSave,writeSave,loadSave} from '../src/world/save.js';

test('real district pavements lead to door points, with walkable venue counters and exits',()=>{
  const dom = installDom();
  try {
    const settings={detail:'low',dynamicLights:0,mobile:true,quality:'low'};
    const street=buildDistrict({settings,quality:'mobile'});
    const route=(points,colliders,surfaces)=> {
      const state=simulateRoute({points,start:points[0],colliders,surfaces});
      assert.ok(state.ok,JSON.stringify(state));
    };
    for (const [id,side] of [['nadine-salon',{x:-70,z:136}],['tgg-boutique',{x:-103,z:32.2}],['west-end-jewels',{x:-103,z:39.7}]]) {
      const venue=venueById(id);
      route([side,venue.entrance],street.colliders,buildSurfaceIndex(street.grounds));
      const interior=buildInterior(venue,{settings});
      route([venue.spawn,venue.activity,venue.exit],interior.colliders);
      assert.equal(interior.venue.id,id);
      assert.equal(interior.doorExit.to,'scene-district');
      assert.equal(venueSceneId(id),'scene-venue-'+id);
    }
  } finally {dom.restore();}
});

test('a paid grill survives round-trip through the production slot serializer',()=>{
  const local=new Map();
  const storage={getItem:key=>local.get(key)??null,setItem:(key,val)=>local.set(key,val)};
  const {save}=createCareerSave({profile:{id:'jordan',name:'Jordan',careerId:'artist',cash:200,avatar:{name:'Jordan'}}});
  const result=visitStreetShop(save,'west-end-jewels','shop-platinum-grill');
  assert.ok(result.ok);
  assert.ok(writeSave(result.save,storage).ok);
  const loaded=loadSave('slot-1',storage);
  assert.equal(loaded.save.profile.avatar.drip.grill,'shop-platinum-grill');
  assert.equal(loaded.save.profile.cash,45);
});
