import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { collectKeys,signLease } from '../src/world/life/apartments.js';
import { applyStorefrontAction, UPTOWN_PENTHOUSE } from '../src/world/storefront-empire.js';
import { canSell,purchaseVehicle,sellVehicle } from '../src/world/dealership.js';
import { VALET_SITES, readValet, transactValet, valetSitesForScene } from '../src/world/garage-valet.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { valetBayClear } from '../src/world/game/valet-bay.js';

const HORIZON='family-sedan', COUPE='sports-coupe';
const day=3, now=100;
function player() {
  const save=createCareerSave({profile:{id:'valet-test',name:'Jordan',careerId:'producer',cash:80000},now}).save;
  return purchaseVehicle(save,COUPE,now).save;
}
function withKeys(save) {
  return collectKeys(signLease(save,{unitId:'2b',firstKey:true,day,at:now}).save,now).save;
}
function withPenthouse(save) {
  const {id,price}=UPTOWN_PENTHOUSE;
  return applyStorefrontAction(save,'purchase',{id,business:'residence',total:price,confirm:true},{day,now}).save;
}
const store=(save, vehicleId,siteId)=>transactValet(save,{kind:'store',vehicleId,siteId});
const summon=(save, vehicleId,siteId)=>transactValet(save,{kind:'summon',vehicleId,siteId});

test('chained handoffs preserve cars, cash, repairs and active identity; one car checked out',()=>{
  const original=withPenthouse(withKeys(player()));
  const first=store(original,HORIZON,'chester-driveway').save;
  const checked=summon(first,COUPE,'2b-garage').save;
  assert.equal(summon(checked,HORIZON,'2b-garage').ok,false);
  assert.equal(summon(checked,COUPE,'2b-garage').ok,false);
  assert.equal(store(checked,HORIZON,'motors-yard').ok,false);
  assert.equal(canSell(checked,COUPE).ok,false);
  const stored=store(checked,COUPE,'motors-yard').save;
  const handoff=summon(stored,HORIZON,'uptown-valet');
  assert.match(handoff.line,/Uptown Penthouse Valet · from Chester Driveway/);
  const final=handoff.save;
  assert.deepEqual(final.world.garage.vehicles,original.world.garage.vehicles);
  assert.equal(final.profile.cash,original.profile.cash);
  assert.equal(final.world.garage.activeVehicleId,HORIZON);
  assert.deepEqual(readValet(final),{stored:{[COUPE]:'motors-yard'},checkedOut:HORIZON,
    lastReceipt:{kind:'summon',vehicleId:HORIZON,siteId:'uptown-valet',from:'chester-driveway'}});
  const data=new Map(),storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  assert.equal(writeSave(final,storage).ok,true);
  assert.deepEqual(readValet(loadSave(final.slot,storage).save),readValet(final));
});

test('access uses the authored lease/keys and penthouse; blocked actions return original save',()=>{
  const save=player();
  for(const result of [store(save,HORIZON,'2b-garage'),summon(save,HORIZON,'uptown-valet'),
    summon(save,'cargo-van','motors-yard'),summon(save,COUPE,'pick-your-coordinate')]) {
    assert.equal(result.ok,false);
    assert.equal(result.save,save);
  }
  assert.equal(summon(withKeys(save),HORIZON,'2b-garage').ok,true);
  assert.equal(summon(withKeys(save),HORIZON,'uptown-valet').ok,false);
  assert.equal(summon(withPenthouse(withKeys(save)),HORIZON,'uptown-valet').ok,true);
});

test('selling a stored vehicle clears its old receipt/location before repurchase',()=>{
  const parked=store(player(),COUPE,'motors-yard').save;
  const sold=sellVehicle(parked,COUPE,now).save;
  assert.deepEqual(readValet(sold),{stored:{},checkedOut:null,lastReceipt:null});
  assert.deepEqual(readValet(purchaseVehicle(sold,COUPE,now).save),readValet(sold));
});

test('bay uses authored frames and rejects blocked bumpers, incompatible ground, and edge of map',()=>{
  assert.equal(VALET_SITES.length,4);
  const home=valetSitesForScene('scene-family-home',{home:{},street:{},familyPlotOffsetZ:0})[0];
  const town=valetSitesForScene('scene-neighborhood',{home:{},street:{},familyPlotOffsetZ:-17})[0];
  assert.equal(home.bay.z-town.bay.z,17);
  const bay={x:2,z:4,heading:0};
  const scene={bounds:{minX:-10,maxX:10,minZ:-10,maxZ:10},surfaceAt:()=>({top:0}),obstacles:[]};
  const cfg=vehicleConfig(HORIZON);
  assert.equal(valetBayClear(bay,cfg,scene),true);
  for (const obstacle of [{minX:1.7,maxX:2.3,minZ:6,maxZ:6.5},{minX:2.8,maxX:3.4,minZ:3,maxZ:4.4}]) {
    assert.equal(valetBayClear(bay,cfg,{...scene,obstacles:[obstacle]}),false);
  }
  assert.equal(valetBayClear({...bay,z:9},cfg,scene),false);
  assert.equal(valetBayClear(bay,cfg,{...scene,surfaceAt:(x,z)=>({top:z>4?.25:0})}),false);
});

test('live world can store and deliver all four bays, with no shift on storage or collision failure',async()=>{
  const {installDom}=await import('./fixtures/headless-dom.js');
  const {createHeadlessSession}=await import('./fixtures/world-session.js');
  const {recordStarterGarageDeparture}=await import('../src/world/entry.js');
  const {withWorldPosition}=await import('../src/world/world-position.js');
  const {document:dom,restore}=installDom();
  const initial=recordStarterGarageDeparture(withPenthouse(withKeys(player())),110).save;
  let failWrite=false,writes=0;
  const {session,live}=createHeadlessSession({dom,save:initial,callbacks:{
    onGarageValet(next,position) {
      if (failWrite) return null;
      writes++;
      return withWorldPosition(next,position);
    },
  }});
  function stage(site,id=null,y=0,centre=false) {
    const district=site.sceneId==='scene-district';
    const dx=centre?0:district?3.85:2.65*Math.cos(site.bay.heading);
    const dz=centre||district?0:-2.65*Math.sin(site.bay.heading);
    const pos={version:1,sceneId:site.sceneId,mode:'foot',seatId:null,
      player:{x:site.bay.x+dx,z:site.bay.z+dz,heading:Math.PI,y},
      vehicle:id?{...site.bay,id}:null};
    assert.equal(session.restoreWorldPosition(pos).restored,true,site.id);
  }
  const action=(kind,id,siteId)=>session.phoneAction('garageValet',{kind,id,siteId});
  try {
    stage(VALET_SITES[0],HORIZON,.065);
    failWrite=true;
    assert.match(action('store',HORIZON,'chester-driveway').line,/could not be saved/);
    assert.equal(session.worldPosition().vehicle.id,HORIZON);
    failWrite=false;
    assert.equal(action('store',HORIZON,'chester-driveway').ok,true);
    assert.equal(session.worldPosition().vehicle,null);
    assert.equal(readValet(live()).stored[HORIZON],'chester-driveway');
    stage(VALET_SITES[1],null,0,true);
    assert.match(action('summon',COUPE,'2b-garage').line,/Pickup bay blocked/);
    assert.equal(session.worldPosition().vehicle,null);
    assert.equal(writes,1);
    stage(VALET_SITES[1]);
    assert.equal(action('summon',COUPE,'2b-garage').ok,true);
    assert.equal(action('summon',HORIZON,'2b-garage').ok,false);
    assert.equal(action('store',COUPE,'2b-garage').ok,true);
    stage(VALET_SITES[2],null,.25);
    assert.equal(action('summon',HORIZON,'uptown-valet').ok,true);
    assert.equal(action('store',HORIZON,'uptown-valet').ok,true);
    stage(VALET_SITES[3],null,.25);
    failWrite=true;
    assert.match(action('summon',COUPE,'motors-yard').line,/could not be saved/);
    assert.equal(session.worldPosition().vehicle,null);
    failWrite=false;
    assert.equal(action('summon',COUPE,'motors-yard').ok,true);
    assert.equal(session.worldPosition().vehicle.id,COUPE);
    assert.equal(writes,6);
    assert.equal(live().profile.cash,initial.profile.cash);
    const last=readValet(live());
    session.start('m1-01-deadline-gate-9',{bypassAvailability:true});
    assert.equal(session.missionId,'m1-01-deadline-gate-9');
    assert.match(action('store',COUPE,'motors-yard').line,/Finish the current trip or mission/);
    assert.deepEqual(readValet(live()),last);
    assert.equal(writes,6);
  } finally {
    session.destroy();
    restore();
  }
});
