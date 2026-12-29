import test from 'node:test';
import assert from 'node:assert/strict';
import { createFareAux,validFareAuxContext } from '../src/world/game/fare-aux.js';
import { createWorldRadio } from '../src/world/game/world-radio.js';
import { openWorldRadio } from '../src/world/game/world-radio-ui.js';
import { setOnline,acceptRequest,arrivePickup,readRide } from '../src/world/tgg-ride.js';
import { spawnPassenger, callPassenger, advancePassenger, exitPassenger } from '../src/world/passenger-walk.js';
import { installDom } from './fixtures/headless-dom.js';

function fare(){
  const save={format:'tgg-world-save',version:1,slot:'private-test',profile:{id:'p-1',cash:5000},
    world:{day:1,hour:12,garage:{vehicles:[],activeVehicleId:'family-sedan'}},settings:{worldRadioStation:'808-velvet'}};
  const online=setOnline(save,true,{day:1,hour:12,at:1});
  const accepted=acceptRequest(online.save,online.board[0].id,{at:2});
  assert.ok(accepted.ok);
  const active=readRide(accepted.save).active;
  const passenger=spawnPassenger({fareId:active.request.id,x:2,z:3});
  const approach=callPassenger(passenger,{x:2,z:3});
  const mounted=advancePassenger(approach,.1);
  assert.equal(mounted.done,'seated');
  const boarded=arrivePickup(accepted.save,{at:3});
  assert.ok(boarded.ok);
  const context={active:boarded.active,passenger:mounted.state,vehicle:{},vehicleType:'family-sedan',
    sceneId:'scene-district',fareScene:'scene-district',mode:'vehicle',seat:'driver',transition:false,paused:false};
  return {context,boarded,active,passenger};
}

test('AUX follows actual boarding, excludes wrong vehicle/seat, pickup, expired or phantom passenger and transitions',()=>{
  const {context,active,passenger}=fare();
  assert.equal(validFareAuxContext(context),true);
  for(const reject of [
    {active}, {passenger}, {passenger:null}, {active:null}, {vehicle:null},
    {passenger:{...context.passenger,fareId:'other-fare'}}, {seat:'passenger'},
    {vehicleType:'cargo-van'}, {sceneId:'scene-family-home'}, {mode:'foot'},
    {transition:true},{paused:true},
  ]) assert.equal(validFareAuxContext({...context,...reject}),false,JSON.stringify(reject));
});

test('pass and take back select only the existing station in memory, leave Listen locked and never write save',()=>{
  let now=0, writes=0, audio=0;
  const {context,boarded}=fare();
  let ctx=context;
  const before=JSON.stringify(boarded.save);
  const radio=createWorldRadio({station:'808-velvet',now:()=>now,onStation:()=>{writes++;return true;},
    createContext(){audio++;throw Error('must not create audio without Listen');}});
  radio.setMix({zone:'car'});
  const aux=createFareAux({radio,getContext:()=>ctx});
  now=4200;
  const driver=radio.snapshot();
  assert.equal(aux.snapshot().owner,'driver');
  assert.equal(aux.pass(),true);
  assert.equal(aux.snapshot().owner,'passenger');
  assert.notEqual(radio.snapshot().id,driver.id);
  assert.equal(radio.snapshot().listening,false);
  assert.equal(radio.snapshot().audible,false);
  assert.equal(aux.pass(),false);
  radio.tune(driver.id);
  assert.notEqual(radio.snapshot().id,driver.id,'persistent station controls locked during grant');
  now=5000;
  assert.equal(aux.release(),true);
  assert.equal(aux.snapshot().owner,'driver');
  assert.equal(radio.snapshot().id,driver.id);
  assert.equal(radio.snapshot().segment,driver.segment);
  assert.ok(radio.snapshot().elapsed>driver.elapsed,'driver station clock continued while away');
  assert.equal(writes,0);
  assert.equal(audio,0);
  assert.equal(JSON.stringify(boarded.save),before);
  assert.equal(aux.pass(),true);
  ctx={...ctx,passenger:exitPassenger(ctx.passenger,{x:3,z:3,toX:5,toZ:4})};
  assert.equal(aux.snapshot().owner,'driver');
  assert.equal(aux.snapshot().available,false);
  assert.equal(radio.snapshot().id,driver.id);
  assert.equal(aux.pass(),false);
  radio.destroy();
});

test('grants revoke on a different vehicle, pause or cancellation and do not take over catalog playback',()=>{
  const {context}=fare();
  const radio=createWorldRadio({station:'808-velvet'});
  radio.setMix({zone:'car'});
  let ctx=context;
  const aux=createFareAux({radio,getContext:()=>ctx});
  radio.setCatalogActive(true);
  assert.equal(aux.pass(),false);
  assert.equal(radio.snapshot().id,'808-velvet');
  radio.setCatalogActive(false);
  for(const revoked of [{vehicle:{}},{paused:true},{active:null},{mode:'foot'}]){
    ctx=context;
    assert.equal(aux.pass(),true);
    ctx={...ctx,...revoked};
    assert.equal(aux.snapshot().owner,'driver');
    assert.equal(radio.snapshot().id,'808-velvet');
    assert.equal(radio.snapshot().listening,false);
  }
  radio.destroy();
});

test('existing World Radio panel renders explicit Pass and Take Back, locks station buttons, then unlocks',()=>{
  const dom=installDom();
  const original=document.createElement.bind(document);
  document.createElement=tag=>{
    const el=original(tag);el.style.setProperty=()=>{};
    if(tag==='dialog')el.showModal=()=>{};
    return el;
  };
  const {context}=fare();
  const radio=createWorldRadio({station:'808-velvet'});
  const aux=createFareAux({radio,getContext:()=>context});
  let handle;
  try{
    handle=openWorldRadio({radio,aux});
    const buttons=[...document.body.querySelectorAll('button')];
    const pass=buttons.find(b=>b.textContent==='Pass AUX to passenger');
    const take=buttons.find(b=>b.textContent==='Take back AUX');
    assert.ok(pass&&take);
    assert.equal(take.hidden,true);
    pass.click();
    assert.equal(aux.snapshot().owner,'passenger');
    assert.equal(pass.hidden,true);
    assert.equal(take.hidden,false);
    assert.ok(buttons.filter(b=>b.className.includes('w-world-radio-station')).every(b=>b.disabled));
    take.click();
    assert.equal(aux.snapshot().owner,'driver');
    assert.equal(take.hidden,true);
    assert.ok(buttons.filter(b=>b.className.includes('w-world-radio-station')).every(b=>!b.disabled));
  }finally{handle?.close();radio.destroy();dom.restore();}
});

test('session uses the real boarded airport fare and existing radio panel, revokes when fare completes',async()=>{
  const {createHeadlessSession}=await import('./fixtures/world-session.js');
  const {createCareerSave}=await import('../src/world/save.js');
  const {startAirportHustle,completeActiveRide}=await import('../src/world/tgg-ride.js');
  const dom=installDom();
  const original=document.createElement.bind(document);
  document.createElement=tag=>{
    const el=original(tag);el.style.setProperty=()=>{};
    if(tag==='dialog')el.showModal=()=>{};
    return el;
  };
  let current=createCareerSave({profile:{id:'aux-airport-fixture',name:'Jordan',careerId:'producer',cash:100},now:10}).save;
  current={...current,world:{...current.world,entry:{...current.world.entry,starterGaragePending:false}}};
  let radioWrites=0;
  const {session,container}=createHeadlessSession({dom,save:current,callbacks:{
    onPhone(action,payload){
      const result=action==='rideArrive'?arrivePickup(current,{at:1000}):
        action==='rideComplete'?completeActiveRide(current,{...payload,at:12000}):null;
      if(!result?.ok)return null;
      return (current=result.save);
    },
    onRadioStation(){radioWrites++;return {ok:true,save:current};}
  }});
  const tick=frames=>{for(let i=0;i<frames;i++)session.debugTick(1/60);};
  try {
    session.start('free-roam');session.enterScene('scene-airport');
    assert.ok(session.debugSetVehicleType('family-sedan').ok);
    session.getInVehicle();tick(70);
    const started=startAirportHustle(current,{ready:session.canStartAirportHustle(),at:100});
    assert.ok(started.ok);current=started.save;session.syncSave(current);
    session.debugSetVan(4,-26.5,Math.PI);tick(120);
    assert.equal(readRide(current).active.phase,'dropoff');
    assert.equal(session.debugRidePassenger().phase,'seated');
    assert.equal(session.phoneAction('worldRadio'),true);
    const button=text=>[...container.querySelectorAll('button')].find(b=>b.textContent===text);
    assert.equal(button('Take back AUX').hidden,true);
    button('Pass AUX to passenger').click();
    assert.equal(button('Take back AUX').hidden,false);
    assert.equal(radioWrites,0);
    button('Close World Radio').click();
    session.debugSetVan(4,64,Math.PI);tick(120);
    assert.equal(readRide(current).active,null);
    assert.equal(session.phoneAction('worldRadio'),true);
    assert.equal(button('Take back AUX').hidden,true);
    assert.equal(radioWrites,0);
    assert.equal(readRide(current).history.filter(row=>row.airportHustle).length,1);
  }finally{session.destroy();dom.restore();}
});
