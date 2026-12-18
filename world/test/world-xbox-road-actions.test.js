import {test} from 'node:test';
import assert from 'node:assert/strict';
import {updateXboxRoadBoost,xboxRoadAuxAction,xboxCurbHit,xboxHydraulicHeight} from '../src/world/game/xbox-road-actions.js';
const driving={connected:true,allowed:true,boost:true,gas:.82,brake:0,drifting:false,speed:12,dt:.1};

test('B/LB charge only adds forward power with gas and stops on braking, drift or unplug',()=>{
  const first=updateXboxRoadBoost(null,driving);
  assert.equal(first.status.charge,2.9);
  assert.equal(first.started,true);
  assert.ok(first.multiplier>1.4);
  const consecutive=updateXboxRoadBoost(first.status,driving);
  assert.equal(consecutive.started,false);
  for (const ignore of [{gas:0},{speed:-3},{brake:.12},{drifting:true},{connected:false},{allowed:false}]) {
    const result=updateXboxRoadBoost(first.status,{...driving,...ignore});
    assert.equal(result.multiplier,1);
    assert.equal(result.status.boosting,false);
    assert.equal(result.started,false);
  }
  assert.deepEqual(updateXboxRoadBoost(first.status,{...driving,nativeNitrous:true}),{status:null,multiplier:1,started:false});
});

test('small final charge is proportional, cannot overdraw or refill while held',()=>{
  const edge=updateXboxRoadBoost({charge:.025,boosting:true},driving);
  assert.ok(edge.multiplier>1 && edge.multiplier<1.2);
  assert.equal(edge.status.charge,0);
  for(let n=0;n<40;n++) assert.equal(updateXboxRoadBoost(edge.status,driving).status.charge,0);
  assert.ok(updateXboxRoadBoost(edge.status,{...driving,boost:false,speed:0}).status.charge>.05);
});

test('X gives a parked Velvet Low a bounded visual bounce; all other valid presses honk',()=>{
  const stopped={pressed:true,allowed:true,vehicleId:'vm-lowrider-velvet',speed:0,gas:0};
  assert.equal(xboxRoadAuxAction(stopped),'bounce');
  for(const props of [{speed:3},{gas:.5},{reducedMotion:true},{inMotion:true},{vehicleId:'family-sedan'}]){
    assert.equal(xboxRoadAuxAction({...stopped,...props}),'horn');
  }
  assert.equal(xboxRoadAuxAction({...stopped,allowed:false}),null);
  assert.equal(xboxRoadAuxAction({...stopped,pressed:false}),null);
  assert.equal(xboxHydraulicHeight(0),0);
  assert.ok(xboxHydraulicHeight(.5)>.1 && xboxHydraulicHeight(.5)<=.18);
  assert.equal(xboxHydraulicHeight(1.2),0);
});

test('curb pulse only sees a genuine small step up while moving, not spawn/ramp/sidewalk rumble',()=>{
  const curb={before:.02,after:.15,speed:7,distance:.24,elapsed:5,last:1.4};
  assert.equal(xboxCurbHit(curb),true);
  for(const props of [{before:.15},{before:undefined},{speed:.5},{after:.37},{distance:10},{last:4.9}])
    assert.equal(xboxCurbHit({...curb,...props}),false);
});
