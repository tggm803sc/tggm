import test from 'node:test';
import assert from 'node:assert/strict';
import {FOOT,blockedByCapsule,stepFoot} from '../../src/world/game/foot-physics.js';
import {makeLab,labWorld,routeLab,validateRoute,startDiagnostic,tickDiagnostic,diagnosticReceipt,START,GOAL,DT,MAX_TICKS} from '../src/physics-navigation-domain.js';

function run(open,mode){
 let state=startDiagnostic(open,mode);
 const initial=structuredClone({walker:state.walker,status:state.status,ticks:state.ticks});
 let n=0;
 while(state.status==='running'&&n++<MAX_TICKS)state=tickDiagnostic(state);
 assert.notEqual(state.status,'running');
 return {state,receipt:diagnosticReceipt(state),initial};
}
test('closed door removes sole walkable route without movement or false completion',()=>{
 assert.equal(routeLab(false),null);
 const {receipt}=run(false,'route');
 assert.equal(receipt.status,'blocked');assert.equal(receipt.ticks,0);
 assert.deepEqual(receipt.point,{x:START.x,z:START.z});assert.equal(receipt.travelledMetres,0);
});
test('actual oriented door collider blocks closed aperture but open aperture is passable',()=>{
 assert.match(blockedByCapsule(labWorld(false).colliders,1,0,0)?.tag,/door:lab-door/);
 assert.equal(blockedByCapsule(labWorld(true).colliders,1,0,0),null);
 assert.match(blockedByCapsule(labWorld(true).colliders,.5,-1.1,0)?.tag,/door:lab-door/);
});
test('open door route detours workbench using original path checker and walker',()=>{
 const path=routeLab(true);assert.ok(validateRoute(path,true));assert.ok(path.length>=3);
 assert.ok(!validateRoute([GOAL],true));assert.ok(!validateRoute(path,false));
 const {receipt}=run(true,'route');
 assert.equal(receipt.status,'complete');assert.ok(receipt.grounded);
 assert.equal(receipt.feetY,.22);assert.deepEqual(receipt.point,GOAL);
 assert.equal(receipt.overlapSamples,0);assert.equal(receipt.blockedTicks,0);
 assert.ok(receipt.travelledMetres>11&&receipt.travelledMetres<14);
 assert.ok(receipt.collisionSamples>100);
 assert.equal(receipt.groundSurface,'lab curb');assert.equal(receipt.careerWrites,0);
 assert.equal(receipt.nativeCertification,false);
});
test('straight move stops at the real obstacle instead of tunneling or teleporting',()=>{
 const {receipt}=run(true,'direct');
 assert.equal(receipt.status,'blocked');assert.ok(receipt.blockedTicks>0);
 assert.ok(receipt.point.x<=-3.5-FOOT.radius+.001);
 assert.equal(receipt.overlapSamples,0);assert.ok(receipt.travelledMetres>0&&receipt.travelledMetres<2);
});
test('drop integrates the actual gravity and lands on the original floor',()=>{
 const {receipt}=run(false,'drop');
 assert.equal(receipt.status,'complete');assert.equal(receipt.maxFeetY,1.25);
 assert.equal(receipt.feetY,0);assert.equal(receipt.landed,true);assert.equal(receipt.grounded,true);
 assert.equal(receipt.overlapSamples,0);assert.equal(receipt.travelledMetres,0);
});
test('tick is immutable and equals underlying World solver for first direct step',()=>{
 const state=startDiagnostic(true,'direct');
 const next=tickDiagnostic(state);
 const actual=stepFoot(state.walker,{dirX:1,dirZ:0,speed:2.75},state.world,DT);
 assert.deepEqual(next.walker,actual);
 assert.equal(state.ticks,0);assert.deepEqual(state.walker,START);
 const idle=makeLab();assert.equal(tickDiagnostic(idle),idle);assert.throws(()=>startDiagnostic(false,'bad'),/Unknown/);
});
