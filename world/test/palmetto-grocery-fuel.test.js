import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {activeVehicleId,garageVehicles} from '../src/world/garage.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {CHESTER_HOUSE_SETBACK} from '../src/world/life/chester-property-layout.js';
import {CHESTER_FUEL_BAY,PALMETTO_FUEL_BAY_ID,chesterFuelQuote,commitChesterRefuel} from '../src/world/life/chester-fuel-bay.js';
import {readChesterGroceries} from '../src/world/life/chester-market.js';
import {readNeeds} from '../src/world/life/needs.js';
import {PALMETTO_GROCERIES,nearbyRoadsideFood,buyRoadsideFood} from '../src/world/life/roadside-food.js';
import {buildSurfaceIndex,stepFoot} from '../src/world/game/foot-physics.js';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';

const seed=()=>skipMovingDay(createCareerSave({profile:{name:'Palmetto QA',id:'palmetto',careerId:'producer',cash:120},now:10}).save,11).save;
const scene=buildConnectedChester({streetFrame:true,settings:{mobile:true,detail:'low'}});
const [bay]=scene.palmettoFuelBays;
const [grocery]=scene.roadsideFood.filter(p=>p.offerId===PALMETTO_GROCERIES.id);
const ctx=(save,changes={})=>({bay,x:bay.x,z:bay.z,heading:Math.PI/2,sceneId:'scene-neighborhood',hour:10,
  speed:0,freeRoam:true,onDriverSeat:true,halfWidth:1.04,halfLength:2.5,vehicleId:activeVehicleId(save),...changes});
const intersects=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;

test('marked Palmetto bay sits clear of solids and shares the existing forecourt in both Chester frames',()=>{
  assert.equal(bay.id,PALMETTO_FUEL_BAY_ID);
  assert.equal(scene.colliders.filter(a=>intersects(a,bay)).length,0);
  assert.ok(scene.grounds.some(a=>a.tag==='palmetto-forecourt'&&a.minX<bay.minX&&a.maxX>bay.maxX&&a.minZ<bay.minZ&&a.maxZ>bay.maxZ));
  assert.ok(scene.root.getObjectByName('sc9-palmetto-bay-sign'));
  const family=buildConnectedChester({streetFrame:false,settings:{mobile:true,detail:'low'}});
  assert.equal(family.palmettoFuelBays[0].z,bay.z+CHESTER_HOUSE_SETBACK);
  assert.equal(family.roadsideFood.find(p=>p.offerId===PALMETTO_GROCERIES.id).z,grocery.z+CHESTER_HOUSE_SETBACK);
});

test('grocery checkout reuses the take-home inventory, never immediately changes needs, and enforces counter and hours',()=>{
  const save=seed(),pick=(changes={})=>nearbyRoadsideFood(scene.roadsideFood,{mode:'foot',position:grocery,hour:10,...changes});
  for(const change of [{mode:'vehicle',driver:true},{position:{x:grocery.x+20,z:grocery.z}},{hour:22}])
    assert.equal(buyRoadsideFood(save,PALMETTO_GROCERIES.id,pick(change)).save,save);
  const bought=buyRoadsideFood(save,PALMETTO_GROCERIES.id,pick());
  assert.ok(bought.ok,bought.message);
  const restored=JSON.parse(JSON.stringify(bought.save));
  assert.equal(restored.profile.cash,save.profile.cash-PALMETTO_GROCERIES.price);
  assert.deepEqual(readNeeds(restored),readNeeds(save));
  assert.equal(readChesterGroceries(restored).find(p=>p.id===PALMETTO_GROCERIES.inventoryId).count,1);
  const world={surfaces:buildSurfaceIndex(scene.grounds),colliders:scene.colliders,bounds:scene.bounds};
  let p={x:bay.x,z:grocery.z-5.0,y:.08,grounded:true,vy:0};
  for(let i=0;i<125;i++)p=stepFoot(p,{dirX:0,dirZ:1,speed:2.4},world,1/60);
  for(let i=0;i<123;i++)p=stepFoot(p,{dirX:1,dirZ:0,speed:2.4},world,1/60);
  assert.ok(Math.hypot(p.x-grocery.x,p.z-grocery.z)<.13&&!p.blocked,JSON.stringify(p));
});

test('Palmetto uses the shared single charge transaction and cannot replay or relocate a quote',()=>{
  const save=seed(),quote=chesterFuelQuote(save,ctx(save));
  assert.ok(quote.ok,quote.reason);
  for(const change of [{heading:0},{speed:.5},{unsafe:true},{x:bay.maxX-.1},{hour:23},
    {bay:CHESTER_FUEL_BAY,x:CHESTER_FUEL_BAY.x,z:CHESTER_FUEL_BAY.z,heading:0}])
    assert.equal(commitChesterRefuel(save,quote,ctx(save,change),()=>assert.fail('invalid quote wrote storage')).save,save);
  assert.equal(commitChesterRefuel(save,quote,ctx(save),()=>({ok:false})).save,save);
  const paid=commitChesterRefuel(save,quote,ctx(save),()=>({ok:true}));
  assert.ok(paid.ok,paid.reason);
  assert.equal(garageVehicles(paid.save)[0].fuel,100);
  assert.equal(paid.save.profile.cash,save.profile.cash-quote.cost);
  assert.equal(commitChesterRefuel(paid.save,quote,ctx(paid.save),()=>assert.fail('repeat write')).save,paid.save);
});

test('the live session routes Palmetto’s HUD checkout through the shared fuel transaction',async()=>{
  const dom=installDom(),initial=seed();
  let save=initial,attempts=0;
  const h=createHeadlessSession({dom,save:initial,answers:['cancel','pay'],callbacks:{
    onChesterFuel(quote){
      attempts++;
      const result=commitChesterRefuel(save,quote,h.session.chesterFuelContext(),next=>({ok:true,save:next}));
      if(result.ok) save=result.save;
      return result;
    },
  }});
  try{
    const {session,hud}=h;
    session.start('free-roam');
    session.enterScene('scene-neighborhood');
    session.skipCinematic();
    for(let i=0;i<80&&session.playerIdentity.status==='loading';i++)await new Promise(resolve=>setImmediate(resolve));
    session.debugSetHour(10);
    session.debugSetVan(bay.x,bay.z,Math.PI/2);
    session.debugEnterVehicle('driver');
    const step=(count=1)=>{for(let i=0;i<count;i++)session.debugTick(1/60);};
    step(150);
    assert.equal(session.chesterFuelContext().bay?.id,bay.id);
    const quote=chesterFuelQuote(save,session.chesterFuelContext());
    assert.ok(quote.ok,quote.reason);
    async function act(){
      hud.touchState.interact=true;step();hud.touchState.interact=false;step();
      await new Promise(resolve=>setImmediate(resolve));
    }
    await act();
    assert.equal(h.dialogues.at(-1)?.speaker,'Palmetto Fuel & Go');
    assert.equal(attempts,0);
    assert.strictEqual(save,initial);
    await act();
    assert.equal(attempts,1);
    assert.equal(garageVehicles(save)[0].fuel,100);
    assert.equal(save.profile.cash,initial.profile.cash-quote.cost);
  }finally{h.session.destroy();dom.restore();}
});
