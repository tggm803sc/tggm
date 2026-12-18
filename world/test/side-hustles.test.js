import test from 'node:test';
import assert from 'node:assert/strict';
import {activeSideHustle, nearSideHustleBay, readSideHustles, SIDE_HUSTLES,
  sideHustleMarkers, sideHustlePrompt, transactSideHustle} from '../src/world/side-hustles.js';
import {createCareerSave, loadSave, writeSave} from '../src/world/save.js';
import {regionalRoadRoute} from '../src/world/geo/regional-road-route.js';

const career = () => createCareerSave({profile:{id:'contract-qa',careerId:'producer',name:'Contract QA',cash:100,reputation:3,xp:10}}).save;
const driver = (point, extra) => ({...point,freeRoam:true,onDriverSeat:true,vehicleId:'family-sedan',speed:0,...extra});
function doAction(save, point, extra) {
  const context=driver(point,extra);
  return transactSideHustle(save,sideHustlePrompt(save,context),context);
}
function storage() {
  const map=new Map();
  return {setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k)||null};
}

test('all three optional contracts use separate regions over actual playable road links',()=>{
  assert.equal(SIDE_HUSTLES.length,3);
  const places=new Set();
  for (const job of SIDE_HUSTLES){
    assert.notEqual(job.pickup.sceneId,job.destination.sceneId);
    assert.ok(regionalRoadRoute(job.pickup.sceneId,job.destination.sceneId)?.length>0);
    for(const stop of [job.pickup,job.destination]){
      places.add(stop.place);
      assert.ok(nearSideHustleBay(stop.sceneId,stop.x,stop.z));
      assert.ok(!nearSideHustleBay(stop.sceneId,stop.x+40,stop.z));
    }
  }
  assert.deepEqual([...places].sort(),['Charlotte','Chester','Rock Hill']);
});

for(const job of SIDE_HUSTLES){
  test(job.title+': pick up, Continue, drop once, then take another receipt',()=>{
    const store=storage();
    const first=career();
    assert.ok(sideHustleMarkers(first,job.pickup.sceneId).some(marker=>marker.id===job.id+':pickup'));
    const accepted=doAction(first,job.pickup);
    assert.ok(accepted.ok,accepted.reason);
    assert.equal(accepted.save.profile.cash,first.profile.cash);
    assert.equal(sideHustleMarkers(accepted.save,job.destination.sceneId)[0].id,job.id+':delivery');
    assert.ok(writeSave(accepted.save,store).ok);
    const continued=loadSave(accepted.save.slot,store).save;
    assert.equal(activeSideHustle(continued).job,job);
    const context=driver(job.destination);
    const claim=sideHustlePrompt(continued,context);
    const delivered=transactSideHustle(continued,claim,context);
    assert.ok(delivered.ok,delivered.reason);
    assert.equal(delivered.save.profile.cash,first.profile.cash+job.pay);
    assert.equal(delivered.save.profile.reputation,first.profile.reputation+job.reputation);
    assert.equal(delivered.save.profile.xp,first.profile.xp+job.xp);
    assert.equal(delivered.save.progress.xp,delivered.save.profile.xp);
    assert.equal(readSideHustles(delivered.save).completed[job.id],1);
    assert.equal(activeSideHustle(delivered.save),null);
    assert.ok(writeSave(delivered.save,store).ok);
    assert.equal(transactSideHustle(delivered.save,claim,context).ok,false);
    assert.equal(writeSave(delivered.save,store).stale,true,'another tab cannot bank an old receipt');
    const second=doAction(loadSave(delivered.save.slot,store).save,job.pickup);
    assert.ok(second.ok,second.reason);
    assert.equal(activeSideHustle(second.save).receipt,2);
    assert.equal(transactSideHustle(second.save,claim,context).ok,false,'old receipt does not settle a fresh trip');
    const again=doAction(second.save,job.destination);
    assert.equal(again.save.profile.cash,first.profile.cash+job.pay*2);
    assert.equal(readSideHustles(again.save).completed[job.id],2);
  });
}

test('a moving car, pedestrian, ride in progress, story mission and substituted vehicle cannot transact',()=>{
  const [job]=SIDE_HUSTLES;
  for(const invalid of [{speed:5},{speed:-2},{onDriverSeat:false},{freeRoam:false},{otherFare:true},
    {x:job.pickup.x+7},{sceneId:job.destination.sceneId},{speed:NaN}]){
    const result=doAction(career(),job.pickup,invalid);
    assert.equal(result.ok,false,JSON.stringify(invalid));
  }
  const data=doAction(career(),job.pickup).save;
  assert.equal(doAction(data,job.destination,{vehicleId:'cargo-van'}).ok,false);
  assert.equal(doAction(data,SIDE_HUSTLES[1].pickup).ok,false,'one job can be in progress at a time');
  const handedBack=doAction(data,job.pickup);
  assert.ok(handedBack.ok);
  assert.equal(handedBack.reward,0);
  assert.equal(handedBack.save.profile.cash,data.profile.cash);
  assert.equal(activeSideHustle(handedBack.save),null);
});

test('the signed bays fit both starter sedan and cargo van on the built scenes',async()=>{
  globalThis.document ??= { createElement:()=>{
    const canvas={width:1,height:1,style:{}};
    canvas.getContext=()=>new Proxy({}, {get(target,key){
      if(key==='canvas') return canvas;
      if(key==='measureText') return ()=>({width:12});
      if(key==='createLinearGradient'||key==='createRadialGradient') return ()=>({addColorStop(){}});
      if(key==='getImageData') return ()=>({data:new Uint8ClampedArray(4),width:1,height:1});
      return target[key] ?? (()=>{});
    }});
    return canvas;
  } };
  const [{buildConnectedChester},{buildCorridor},{buildDistrict},{resolveVehicleFootprint},
    { buildSurfaceIndex, groundAt },{vehicleConfig},{addSideHustleBays}]=await Promise.all([
      import('../src/world/game/connected-chester.js'),import('../src/world/game/corridor-scene.js'),
      import('../src/world/game/city.js'),import('../src/world/driving.js'),
      import('../src/world/game/foot-physics.js'),import('../src/world/game/vehicle-config.js'),
      import('../src/world/game/side-hustle-bays.js'),
  ]);
  const settings={mobile:true, detail:'low',propDensity:.35,dynamicLights:0};
  const scenes={'scene-neighborhood':buildConnectedChester({settings,streetFrame:true}),
    'scene-corridor':buildCorridor({settings}),'scene-district':buildDistrict({settings,quality:'android'})};
  const surfaces=Object.fromEntries(Object.entries(scenes).map(([id,scene])=>[id,buildSurfaceIndex(scene.grounds)]));
  for(const [id,scene] of Object.entries(scenes)){
    const layer=addSideHustleBays(scene.root,id);
    assert.ok(layer && layer.children.length<=8,'one small static bay set');
  }
  for(const job of SIDE_HUSTLES) for(const point of [job.pickup,job.destination]){
    const scene=scenes[point.sceneId],ground=groundAt(surfaces[point.sceneId],point.x,point.z);
    assert.ok(ground && ground.top<.30,`No at-grade surface for ${point.label}`);
    for (const id of ['family-sedan','cargo-van']){
      const {collision}=vehicleConfig(id);
      const actual=resolveVehicleFootprint({...point,heading:Math.PI/2,speed:0},scene.colliders,{
        radius:collision.halfWidth ?? collision.radius,halfLength:collision.halfLength ?? 1.3,
      });
      assert.ok(Math.hypot(actual.x-point.x,actual.z-point.z)<.05,`${id} hits something at ${point.label}`);
    }
  }
});
