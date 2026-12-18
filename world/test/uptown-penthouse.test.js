import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { collectKeys, readApartment, signLease } from '../src/world/life/apartments.js';
import { changeRoom, emptyRoom, readRoom } from '../src/world/life/furniture-room.js';
import { applyStorefrontAction, readStorefronts, storefrontUnit, storefrontView, UPTOWN_PENTHOUSE } from '../src/world/storefront-empire.js';

const day = 4;
const now = 1780000000000;
const { id, price } = UPTOWN_PENTHOUSE;
const context = { day, now };
const quote = { id, business:'residence', total:price, confirm:true };
const purchase = (save, details = quote) => applyStorefrontAction(save,'purchase',details,context);

function saved(cash) {
  return createCareerSave({profile:{id:'buyer',name:'Jordan',careerId:'producer',cash},now}).save;
}
function leased(cash) {
  return signLease(saved(cash),{unitId:'2b',firstKey:true,day,at:now}).save;
}

test('private Uptown home requires 2B keys and exact confirmation; no double charge or rent change',()=>{
  for (const unavailable of [saved(5000),leased(5000)]) {
    assert.equal(purchase(unavailable).ok,false);
    assert.equal(storefrontView(unavailable,day).properties.find(item=>item.id===id).locked,true);
  }
  const player = collectKeys(leased(5000),now).save;
  assert.equal(purchase(player,{...quote,confirm:false}).ok,false);
  assert.equal(purchase(player,{...quote,total:price-1}).ok,false);
  assert.equal(purchase(player,{...quote,business:'nightclub'}).ok,false);
  assert.equal(purchase(player,{...quote,id:'paper-lantern'}).ok,false);
  assert.equal(purchase(collectKeys(leased(3199),now).save).ok,false);
  const bought = purchase(player);
  assert.equal(bought.ok,true);
  assert.equal(bought.amount,-price);
  assert.equal(bought.save.profile.cash,1800);
  assert.deepEqual(readApartment(bought.save),readApartment(player));
  assert.equal(purchase(bought.save).ok,false);
  assert.equal(applyStorefrontAction(bought.save,'collect',{},{day:day+90,now}).ok,false);
  assert.equal(storefrontView(bought.save,day+90).properties.find(item=>item.id===id).owned.pending,0);
});

test('purchased furnished penthouse and the original 2B lease survive actual Continue save serialization',()=>{
  const player = collectKeys(leased(5000),now).save;
  const bought = purchase(player).save;
  const unit = storefrontUnit(id);
  const layout = {...emptyRoom(unit),items:[{id:'home-table',catalogId:'side-table',x:3.25,z:-1,rotation:35,swatch:'amber-oak'}]};
  const furnished = changeRoom(bought,layout,{unit});
  assert.equal(furnished.ok,true);
  const store = new Map();
  const storage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)};
  assert.equal(writeSave(furnished.save,storage).ok,true);
  const restored=loadSave(furnished.save.slot,storage).save;
  assert.equal(restored.profile.cash,1735);
  assert.deepEqual(readApartment(restored),readApartment(player));
  assert.equal(readStorefronts(restored)[id].business,'residence');
  assert.equal(readRoom(restored,unit).items[0].id,'home-table');
});

test('penthouse loading route resolves to a furnished, walkable 3D private room',async()=>{
  globalThis.document = { createElement: () => ({getContext:()=>({
    fillRect(){},strokeRect(){},fillText(){},measureText(){ return {width:16}; },
  })}) };
  const { buildStorefront, storefrontSceneId, storefrontIdFromScene } = await import('../src/world/game/storefront-scene.js');
  const { blockedByCapsule } = await import('../src/world/game/foot-physics.js');
  const { auditEnvironment } = await import('../src/world/game/walkability-gate.js');
  assert.equal(storefrontIdFromScene(storefrontSceneId(id)),id);
  assert.equal(buildStorefront(id,'studio'),null);
  assert.equal(buildStorefront('paper-lantern','residence'),null);
  const scene = buildStorefront(id,'residence');
  assert.ok(scene.root.getObjectByName('uptown-penthouse-window'));
  assert.ok(scene.root.getObjectByName('uptown-penthouse-skyline'));
  assert.ok(blockedByCapsule(scene.colliders,-3.82,-3.75,0),'bed has a collider');
  for (let z=-4;z<=5.3;z+=.25) assert.equal(blockedByCapsule(scene.colliders,0,z,0),null,'walk to the exit without clipping');
  assert.equal(blockedByCapsule(scene.colliders,scene.storefront.exit.x,scene.storefront.exit.z,0),null);
  assert.deepEqual(auditEnvironment(scene.root.name,scene).findings,[]);
});
