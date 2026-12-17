import test from 'node:test';
import assert from 'node:assert/strict';
import { ESTATE_INTERIOR, ESTATE_LAX_STOP, ESTATE_POOLSIDE, ESTATE_PRICE, ESTATE_SCENE,
  applyHollywoodEstateAction, hollywoodEstateView, platinumEstateTrophies, readHollywoodEstate } from '../src/world/hollywood-estate.js';
import { changeRoom, emptyRoom, readRoom } from '../src/world/life/furniture-room.js';
import { HUB_SCENE } from '../src/world/world-tour.js';
import { normalizeWorldPosition, readWorldPosition, withWorldPosition } from '../src/world/world-position.js';

const position = { version:1, sceneId:'scene-district', mode:'foot', player:{x:0,y:0,z:0,heading:0}, vehicle:null, seatId:null };
const make = ({ hub = 'los-angeles',stage = 'hub-checked',cash = 14500 } = {}) => ({
  profile:{cash,name:'Jordan'},
  world:{ life:{storefronts:{properties:{}}}, tour:{version:1,hub,flight:'commercial',stage,home:position,soundcheck:'evening'} },
});
const context = { scene:HUB_SCENE, mode:'foot',day:10,now:42 };
const buy = (save=make(), payload={price:ESTATE_PRICE,confirm:true}, ctx=context) => applyHollywoodEstateAction(save,'purchase',payload,ctx);
const sideTable = (id,x,z) => ({id,catalogId:'side-table',x,z,rotation:27,swatch:'meridian-teal'});

test('estate deed debits the current career exactly once and does not touch Storefront or tours', () => {
  const save=make();
  assert.equal(buy(save,{price:ESTATE_PRICE},context).ok,false);
  assert.equal(buy(save,{price:ESTATE_PRICE-1,confirm:true},context).ok,false);
  assert.equal(buy(make({ cash:ESTATE_PRICE-1 })).ok,false);
  assert.equal(buy(save,undefined,{...context,busy:true}).ok,false);
  assert.equal(buy(save,undefined,{...context,mode:'vehicle'}).ok,false);
  const result=buy(save);
  assert.equal(result.ok,true);
  assert.equal(save.profile.cash,14500);
  assert.equal(result.save.profile.cash,2500);
  assert.deepEqual(result.save.world.life.storefronts,save.world.life.storefronts);
  assert.deepEqual(result.save.world.tour,save.world.tour);
  assert.deepEqual(readHollywoodEstate(result.save),{version:1,purchaseDay:10,rooms:{interior:null,poolside:null}});
  assert.equal(buy(result.save).ok,false);
  assert.equal(hollywoodEstateView(result.save,context).canVisit,true);
});

test('only an owned estate and active LA itinerary allow a transfer or a safe Continue checkpoint', () => {
  assert.equal(applyHollywoodEstateAction(make(),'visit',{},context).ok,false);
  assert.equal(applyHollywoodEstateAction(buy(make({hub:'london'})).save,'visit',{},context).ok,false);
  assert.equal(applyHollywoodEstateAction(buy(make({stage:'complete'})).save,'visit',{},context).ok,false);
  const owned=buy().save;
  assert.equal(applyHollywoodEstateAction(owned,'visit',{mode:'foot'},{ ...context,mode:'vehicle' }).ok,false);
  assert.equal(applyHollywoodEstateAction(owned,'visit',{}, { ...context,scene:'scene-district' }).ok,false);
  const arrived=applyHollywoodEstateAction(owned,'visit',{},context);
  assert.equal(arrived.position.sceneId,ESTATE_SCENE);
  assert.deepEqual(arrived.save.world.tour,owned.world.tour);
  assert.equal(readWorldPosition(withWorldPosition(make(),arrived.position)),null);
  assert.deepEqual(readWorldPosition(withWorldPosition(owned,arrived.position)),arrived.position);
  assert.equal(normalizeWorldPosition({ ...arrived.position,mode:'vehicle',vehicle:{...position.player,id:'sedan'},seatId:'driver' }),null);
  assert.equal(applyHollywoodEstateAction(owned,'return',{}, { ...context,scene:ESTATE_SCENE }).ok,false);
  const home=applyHollywoodEstateAction(owned,'return',{}, { ...context,scene:ESTATE_SCENE,nearPad:true });
  assert.equal(home.position.sceneId,HUB_SCENE);
  assert.equal(home.position.player.x,ESTATE_LAX_STOP.x);
  assert.deepEqual(home.save.world.tour,owned.world.tour);
  assert.equal(home.save.profile.cash,2500);
});

test('estate rooms share Build/Buy Pro authority without sharing a blueprint or bypassing clearance', () => {
  const save=buy().save;
  const interior={...emptyRoom(ESTATE_INTERIOR),items:[sideTable('table',3.25,-3.75)]};
  const poolside={...emptyRoom(ESTATE_POOLSIDE),items:[sideTable('table',3.75,3.25)]};
  assert.equal(changeRoom(make(),interior,{unit:ESTATE_INTERIOR}).ok,false);
  assert.equal(changeRoom(save,interior,{unit:ESTATE_POOLSIDE}).ok,false);
  assert.equal(changeRoom(save,interior,{unit:ESTATE_INTERIOR,player:{x:3.25,z:-3.75}}).ok,false);
  assert.equal(changeRoom(save,{...poolside,items:[sideTable('table',.4,3.5)]},{unit:ESTATE_POOLSIDE}).ok,false);
  assert.equal(changeRoom(save,{...poolside,items:[sideTable('table',6.9,3.25)]},{unit:ESTATE_POOLSIDE}).ok,false);
  const first=changeRoom(save,interior,{unit:ESTATE_INTERIOR});
  assert.equal(first.ok,true);
  const second=changeRoom(first.save,poolside,{unit:ESTATE_POOLSIDE});
  assert.equal(second.ok,true);
  assert.equal(second.save.profile.cash,2370);
  const copy=JSON.parse(JSON.stringify(second.save));
  assert.deepEqual(readRoom(copy,ESTATE_INTERIOR),interior);
  assert.deepEqual(readRoom(copy,ESTATE_POOLSIDE),poolside);
  assert.deepEqual(readRoom(copy,'2b').items,[]);
  assert.deepEqual(hollywoodEstateView(copy,{ ...context,scene:ESTATE_SCENE }).rooms,{interior:1,poolside:1});
});

test('trophy wall is bounded and derives from real released records meeting the posted milestone', () => {
  const stamp=(id,extra={})=>({id,title:'Track '+id,status:'released',release:{day:8},percent:93,grade:'A',revenue:{gross:251},...extra});
  const records=[
    stamp('not-yet',{status:'unreleased'}),stamp('not-mastered',{percent:88}),
    stamp('not-gross',{revenue:{gross:249}}),stamp('draft',{release:null}),
    stamp('A'),stamp('A'),stamp('B',{revenue:{gross:900}}),
    ...['C','D','E','F','G','H'].map(id=>stamp(id)),
  ];
  const save=make();save.world.music={tracks:records};
  assert.deepEqual(platinumEstateTrophies(save).map(row=>row.id),['B','A','C','D','E','F']);
});

test('estate lot geometry keeps approach markers and both furnishing centers wall-free', async () => {
  const original=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({}, {get:()=>()=>{}})})};
  try {
    const {buildHollywoodEstate}=await import('../src/world/game/hollywood-estate-scene.js');
    const house=buildHollywoodEstate([{id:'a',title:'Hillside Master'}]);
    const blocked = ({x,z})=>house.colliders.some(b=>x>b.minX-.42&&x<b.maxX+.42&&z>b.minZ-.42&&z<b.maxZ+.42);
    assert.ok(house.root.getObjectByName('platinum-record'));
    assert.ok(house.root.getObjectByName('parked-helicopter-static-rotor'));
    for (const point of [house.spawn,...Object.values(house.hollywoodEstate.spots),{x:3.25,z:-3.75},{x:3.75,z:3.25},{x:0,z:-1.4}]) {
      assert.equal(blocked(point),false,JSON.stringify(point));
    }
    assert.equal(blocked({x:6.94,z:3.12}),true);
    assert.ok(house.root.children.length<80);
  } finally {
    globalThis.document=original;
  }
});
