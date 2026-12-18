import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave,loadSave,writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { activeVehicleId,garageVehicles,refuelQuote } from '../src/world/garage.js';
import { CHESTER_FUEL_BAY,chesterFuelQuote,completeChesterRefuel,commitChesterRefuel } from '../src/world/life/chester-fuel-bay.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';
import { HOUSES,STREETS,chesterResidentialLot } from '../src/world/life/neighborhood.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { Box3 } from 'three';

const career=()=>{
  const initial=createCareerSave({profile:{name:'Jordan QA',id:'fuel-test',careerId:'artist',cash:120},now:10}).save;
  return skipMovingDay(initial,11).save;
};
const bay=CHESTER_FUEL_BAY;
const context=(save,more={})=>({
  bay,sceneId:'scene-neighborhood',hour:9,freeRoam:true,onDriverSeat:true,unsafe:false,
  vehicleId:activeVehicleId(save),x:bay.x,z:bay.z,heading:0,speed:0,halfWidth:.99,halfLength:2.4,...more,
});

test('both connected Chester frames render the outdoor bay, separated from roads and private Okafor access',()=>{
  const privateLot=chesterResidentialLot(HOUSES.find(row=>row.id==='okafor'));
  const southLane=STREETS[0].from.z+STREETS[0].width/2;
  assert.ok(bay.minZ-southLane>=4);
  assert.ok(privateLot.lot.minX-bay.maxX>=4.5);
  assert.ok(privateLot.drive.x-privateLot.drive.width/2-bay.maxX>=8);
  for(const streetFrame of [true,false]){
    const scene=buildConnectedChester({streetFrame,settings:{mobile:true}});
    const dz=streetFrame?0:CHESTER_HOUSE_SETBACK;
    assert.equal(scene.chesterFuelBay.z,bay.z+dz);
    assert.equal(scene.chesterFuelBay.minZ,bay.minZ+dz);
    const sign=scene.root.getObjectByName('chester-sign-garage-outdoor-fuel');
    const pad=scene.root.getObjectByName('chester-outdoor-fuel-forecourt');
    assert.ok(sign&&pad,'visible sign and physical forecourt both use the connected Chester root');
    scene.root.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(pad);
    assert.ok(bounds.max.x<privateLot.lot.minX);
    assert.ok(bounds.min.z>=southLane+dz);
    for(let z=southLane-2;z<bay.z+1;z+=.5){
      const r=resolveVehicleFootprint({x:bay.x,z:z+dz,speed:0,heading:0},scene.colliders,{radius:1.25,halfLength:2.75});
      assert.ok(Math.hypot(r.x-bay.x,r.z-z-dz)<.02,'full-size approach is not persistently obstructed at '+z);
    }
  }
});

test('wrong mode, road, private lane, wrong alignment, full or stale tanks, and unsafe occupancy cannot charge',()=>{
  const original=career();
  const fuel=garageVehicles(original)[0];
  const quote=chesterFuelQuote(original,context(original));
  assert.ok(quote.ok,quote.reason);
  assert.equal(quote.cost,refuelQuote(fuel));
  for(const different of [{onDriverSeat:false},{freeRoam:false},{unsafe:true},{vehicleId:'unowned'},
    {x:-67},{z:16.5},{speed:.41},{x:bay.maxX-.2},{heading:Math.PI/2},{hour:23},{sceneId:'scene-district'}]){
    const attempted=completeChesterRefuel(original,quote,context(original,different));
    assert.equal(attempted.ok,false,JSON.stringify(different));
    assert.strictEqual(attempted.save,original);
  }
  const changed={...original,world:{...original.world,garage:{activeVehicleId:fuel.id,vehicles:[{...fuel,fuel:fuel.fuel-1}]}}};
  assert.equal(completeChesterRefuel(changed,quote,context(changed)).ok,false);
  const settled=completeChesterRefuel(original,quote,context(original),25);
  assert.ok(settled.ok);
  assert.equal(garageVehicles(settled.save)[0].fuel,100);
  assert.equal(settled.save.profile.cash,original.profile.cash-quote.cost);
  const full=completeChesterRefuel(settled.save,quote,context(settled.save));
  assert.equal(full.ok,false);
  assert.strictEqual(full.save,settled.save);
  assert.equal(completeChesterRefuel({...original,profile:{...original.profile,cash:0}},quote,context(original)).ok,false);
});

test('storage write failure returns the exact original wallet and tank; a failed quote never writes',()=>{
  const save=career(),ctx=context(save);
  const quote=chesterFuelQuote(save,ctx);
  let writes=0;
  const refused=commitChesterRefuel(save,quote,ctx,candidate=>{
    writes++;
    assert.equal(candidate.profile.cash,save.profile.cash-quote.cost);
    return {ok:false,stale:true};
  });
  assert.equal(writes,1);
  assert.strictEqual(refused.save,save);
  assert.equal(garageVehicles(refused.save)[0].fuel,garageVehicles(save)[0].fuel);
  assert.match(refused.reason,/not charged/i);
  const missed=commitChesterRefuel(save,quote,{...ctx,speed:2},()=>{writes++;});
  assert.equal(writes,1);
  assert.strictEqual(missed.save,save);
  const denied=commitChesterRefuel(save,quote,ctx,()=>{throw Error('storage unavailable');});
  assert.strictEqual(denied.save,save);
});

test('real Chester World tick drives off Main, stops in the outdoor bay, cancels without cost then confirms and persists once',async()=>{
  const dom=installDom();
  const initial=career();
  let saved=initial, attempted=0;
  const h=createHeadlessSession({dom,save:initial,answers:['cancel','pay'],callbacks:{
    onChesterFuel(quote){
      attempted++;
      const result=commitChesterRefuel(saved,quote,h.session.chesterFuelContext(),next=>({ok:true,save:next}),50);
      if(result.ok)saved=result.save;
      return result;
    },
  }});
  try{
    const {session,hud}=h;
    session.start('free-roam');
    session.enterScene('scene-neighborhood');
    session.skipCinematic();
    for(let i=0;i<80&&session.playerIdentity.status==='loading';i++)await new Promise(resolve=>setImmediate(resolve));
    session.debugSetHour(9);
    const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
    session.debugSetVan(bay.x,15.4,0);
    session.debugEnterVehicle('driver');
    for(let i=0;i<150&&!session.chesterFuelContext().onDriverSeat;i++)step();
    assert.equal(session.chesterFuelContext().onDriverSeat,true);
    assert.equal(nearRoad(),true);
    function nearRoad(){return session.chesterFuelContext().z<16.5;}
    hud.touchState.x=0;hud.touchState.y=-.7;
    for(let i=0;i<520&&session.chesterFuelContext().z<24.0;i++)step();
    hud.touchState.y=0;hud.touchState.brake=true;
    step(58);hud.touchState.brake=false;step(2);
    const atPump=session.chesterFuelContext();
    assert.ok(atPump.z>24&&atPump.z<28, JSON.stringify(atPump));
    const quote=chesterFuelQuote(saved,atPump);
    assert.ok(quote.ok,quote.reason);
    async function act(){hud.touchState.interact=true;step();hud.touchState.interact=false;step();await new Promise(resolve=>setImmediate(resolve));}
    await act();
    const checkout=h.dialogues.at(-1);
    assert.equal(checkout?.checkout?.cash,initial.profile.cash);
    assert.deepEqual(checkout?.options?.map(({id,kind})=>[id,kind]),[['cancel','cancel'],['pay','buy']],
      'native checkout auto-focuses first safe option; Pay remains a separate action');
    assert.equal(attempted,0);
    assert.strictEqual(saved,initial);
    const orig=Object.getOwnPropertyDescriptor(navigator,'getGamepads');
    let down=true;
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{
      connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:i===0&&down,value:i===0&&down?1:0})),
    }]});
    try{step();down=false;step();await new Promise(resolve=>setImmediate(resolve));}
    finally{if(orig)Object.defineProperty(navigator,'getGamepads',orig);else delete navigator.getGamepads;}
    assert.equal(attempted,1);
    assert.equal(garageVehicles(saved)[0].fuel,100);
    assert.equal(saved.profile.cash,initial.profile.cash-quote.cost);
    const data=new Map(),store={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
    assert.ok(writeSave(saved,store).ok);
    const resumed=loadSave(saved.slot,store).save;
    assert.equal(garageVehicles(resumed)[0].fuel,100);
    assert.equal(resumed.profile.cash,saved.profile.cash);
  }finally{h.session.destroy();dom.restore();}
});
