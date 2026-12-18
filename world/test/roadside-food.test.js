import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildMeridianDriveThru, buildPalmettoMarket } from '../src/world/game/roadside-food.js';
import { buildChesterRuralApproach } from '../src/world/game/chester-sc9-rural.js';
import { MIDTOWN_DISTRICT, planDistrict } from '../src/world/data/district-config.js';
import { DISTRICT_ROADS } from '../src/world/data/district.js';
import { DINER_DRIVE_LANE, DINER_DRIVE_THRU, PALMETTO_SNACK, PALMETTO_DRINK,
  buyRoadsideFood, nearbyRoadsideFood } from '../src/world/life/roadside-food.js';
import { readNeeds } from '../src/world/life/needs.js';

test('a drive-thru order requires a stopped player-driven car in the pickup bay', () => {
  const {pickup}=DINER_DRIVE_LANE;
  const context={position:pickup,mode:'vehicle',driver:true,speed:0};
  const near=input=>nearbyRoadsideFood([pickup],{...context,...input});
  assert.equal(near({driver:false}),null);
  assert.equal(near({mode:'foot'}),null);
  assert.equal(near({position:{...pickup,z:pickup.z+5}}),null);
  assert.equal(near({blocked:true}),null);
  assert.equal(near({speed:-1}).ready,false);
  assert.equal(near({speed:1}).ready,false);
  assert.equal(near({speed:0}).menu,DINER_DRIVE_THRU);
});

test('Palmetto counter selection is walk-in and individually priced; receipts survive serialized Continue', () => {
  const {points}=buildPalmettoMarket(new THREE.Group(),{x:50,z:24});
  let save={profile:{cash:30},world:{life:{activities:{stats:{energy:40,hunger:30}}}}};
  const effects={energy:40,hunger:30};
  for(const [i,menu] of [PALMETTO_SNACK,PALMETTO_DRINK].entries()){
    const position=points[i];
    assert.equal(nearbyRoadsideFood(points,{mode:'vehicle',driver:true,position,speed:0}),null);
    const context=nearbyRoadsideFood(points,{mode:'foot',position});
    assert.equal(context.menu,menu);
    const cash=save.profile.cash;
    const result=buyRoadsideFood(save,menu.id,context);
    assert.equal(result.ok,true);
    assert.equal(save.profile.cash,cash);
    save=JSON.parse(JSON.stringify(result.save));
    assert.equal(save.profile.cash,cash-menu.price);
    effects.energy+=menu.energy;
    effects.hunger+=menu.hunger;
    assert.equal(readNeeds(save).energy,effects.energy);
    assert.equal(readNeeds(save).hunger,effects.hunger);
  }
  assert.equal(buyRoadsideFood(save,PALMETTO_DRINK.id,null).save,save);
  const short={...save,profile:{cash:0}};
  const order=nearbyRoadsideFood(points,{mode:'foot',position:points[1]});
  assert.equal(buyRoadsideFood(short,PALMETTO_DRINK.id,order).save,short);
});

const contains=(r,x,z)=>(x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ);
test('the diner drive-thru is paved and joins both public streets without touching plan solids', () => {
  const {grounds}=buildMeridianDriveThru(new THREE.Group());
  const {entry,exit,pickup}=DINER_DRIVE_LANE;
  const roads=DISTRICT_ROADS.map(r=>({minX:r.x-r.w/2,maxX:r.x+r.w/2,minZ:r.z-r.d/2,maxZ:r.z+r.d/2}));
  assert(roads.some(r=>contains(r,entry.x,entry.z)));
  assert(roads.some(r=>contains(r,exit.x,exit.z)));
  const colliders=planDistrict(MIDTOWN_DISTRICT).colliders;
  const clearance=(x,z)=>colliders.every(c=>!contains(c,x-1,z)&&!contains(c,x+1,z)&&!contains(c,x,z));
  for(let z=exit.z;z<=entry.z;z+=1){
    assert(grounds.some(r=>contains(r,pickup.x,z)));
    assert(clearance(pickup.x,z),`blocked lane at ${z}`);
  }
});

test('the actual SC-9 scene removes the solid storefront block and exposes two reachable counters', () => {
  const market=buildChesterRuralApproach(new THREE.MeshBasicMaterial());
  const snack=market.roadsideFood[0], drink=market.roadsideFood[1];
  assert.equal(snack.offerId,PALMETTO_SNACK.id);
  assert.equal(drink.offerId,PALMETTO_DRINK.id);
  const x=(snack.x+drink.x)/2;
  for(let z=snack.z-5.1;z<=snack.z;z+=.1){
    assert(market.colliders.every(c=>!contains(c,x,z)),`blocked doorway at ${z}`);
  }
  assert(market.grounds.some(r=>r.tag==='palmetto-market-floor'&&contains(r,snack.x,snack.z)));
});
