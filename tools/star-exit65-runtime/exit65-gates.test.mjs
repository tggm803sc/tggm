import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuidance,createJourney,gateForScene,handoffAt} from '../../world/src/world/geo/guidance.js';
import {TOWN_EXIT} from '../../world/src/world/life/neighborhood.js';

const make=(sceneId,destination)=>createGuidance({sceneId,map:{roads:[]},gate:gateForScene(sceneId,{destination})});
const home=()=>make('scene-corridor','chester');
const forward=()=>make('scene-corridor','charlotte');

test('Exit 65 return rejects grass, parallel roadway and nonfinite coordinates',()=>{
  for(const x of [-30,25,100,NaN,Infinity,-Infinity,5.01,-5.01]) {
    assert.equal(handoffAt('scene-corridor',home(),{x,z:11,speed:8,heading:Math.PI},createJourney('chester')),null,String(x));
  }
});
test('return permits pavement only and preserves valid speed, heading and destination',()=>{
  for(const x of [-5,0,2.4,5]){
    const hop=handoffAt('scene-corridor',home(),{x,z:12,speed:8,heading:Math.PI},createJourney('chester'));
    assert.equal(hop.to,'scene-neighborhood');
    assert.equal(hop.speed,8); assert.equal(hop.heading,Math.PI); assert.equal(hop.destination,'chester');
  }
});
test('return gate latches only on a valid crossing and rearms on retreat',()=>{
  const guide=home();
  assert.equal(guide.crossedGate(25,11),null);
  assert.equal(guide.crossedGate(2.4,13),null);
  assert.equal(guide.crossedGate(2.4,12).scene,'scene-neighborhood');
  assert.equal(guide.crossedGate(2.4,11),null);
  guide.crossedGate(2.4,13);
  assert.equal(guide.crossedGate(2.4,11).scene,'scene-neighborhood');
});
test('northbound arrival is bounded by the real forecourt',()=>{
  for(const x of [-4,36,100,NaN,Infinity]) assert.equal(forward().crossedGate(x,909),null);
  for(const x of [-3,7,25,35]) assert.equal(forward().crossedGate(x,909).scene,'scene-apartments');
});
test('Chester eastbound gate rejects nonfinite cross-axis and retains lane width',()=>{
  const east=()=>make('scene-neighborhood','charlotte');
  const x=TOWN_EXIT.triggerX+1;
  for(const z of [NaN,Infinity,-Infinity,TOWN_EXIT.from.z+TOWN_EXIT.width]) assert.equal(east().crossedGate(x,z),null);
  assert.equal(east().crossedGate(x,TOWN_EXIT.from.z).scene,'scene-corridor');
});
test('nonfinite primary axis never advances any gate',()=>{
  for(const v of [NaN,Infinity,-Infinity]) {
    assert.equal(home().crossedGate(0,v),null); assert.equal(forward().crossedGate(7,v),null);
    assert.equal(make('scene-neighborhood','charlotte').crossedGate(v,TOWN_EXIT.from.z),null);
  }
});
