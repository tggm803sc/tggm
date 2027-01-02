import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {CHARLESTON_LANDMARKS,CHARLESTON_TRIP_STAGES,inspectCharlestonAtlasReview,inspectCharlestonTripReceipt} from '../src/world/harbor/charleston-atlas-acceptance-review.js';
const exampleRegion=()=>({SC_PLACES:[{id:'columbia',status:'planned'},{id:'charleston',status:'planned',landmarks:[...CHARLESTON_LANDMARKS]}],SC_LINKS:[{a:'columbia',b:'charleston',road:'I-26 southeast',status:'planned'}],scVisitAction:()=>({kind:'blocked'})});
test('read-only Atlas guard preserves authored locked region and I-26 link',()=>{
 const region=exampleRegion(),prior=JSON.stringify(region),r=inspectCharlestonAtlasReview(region);
 assert.equal(r.structuralPass,true);assert.equal(r.releaseAllowed,false);assert.equal(r.requiresVerifiedColumbiaGate,true);assert.equal(r.landmarks.length,7);
 assert.equal(JSON.stringify(region),prior);
});
test('Atlas drift, duplicate places, unlocked pins and missing landmark fail closed',()=>{
 for(const edit of [r=>r.SC_LINKS[0].road='unknown',r=>r.SC_PLACES.push({...r.SC_PLACES[1]}),r=>r.scVisitAction=()=>({kind:'corridor'}),r=>r.SC_PLACES[1].landmarks.pop()]){
  const r=exampleRegion();edit(r);assert.equal(inspectCharlestonAtlasReview(r).structuralPass,false);
 }
});
function syntheticReceipt(){
 const sessionId='synthetic-test-only';
 const r={scope:'charleston-full-trip-review',sourceCommit:'1'.repeat(40),buildSha256:'2'.repeat(64),evidenceRef:'synthetic:test-only',
  columbiaPrerequisite:{outcome:'pass',testedCommit:'3'.repeat(40),evidenceRef:'synthetic:prerequisite'},
  disposableSave:true,publicPinLockedBefore:true,publicPinLockedAfter:true,startRegion:'columbia',endRegion:'columbia',
  sceneSetters:0,teleports:0,debugTicks:0,checkpointRestart:false,sessionId,
  steps:CHARLESTON_TRIP_STAGES.map(stage=>({stage,sessionId,passed:true,ordinaryInput:true,metres:10,vehicleId:'test-sedan',locked:true,interaction:true,positionPreserved:true,careerPreserved:true,garagePreserved:true,ownerSaveGuardPreserved:true}))
 };return r;
}
test('even a structurally complete synthetic receipt cannot authorize release or unlock',()=>{
 const r=inspectCharlestonTripReceipt(syntheticReceipt());assert.equal(r.structuralPass,true);assert.equal(r.releaseAllowed,false);
 assert.match(r.reason,/independent-verification/);
});
test('missing Columbia prerequisite, changed lock, teleport, checkpoint-only or debug ticks fail closed',()=>{
 for(const edit of [r=>delete r.columbiaPrerequisite,r=>r.publicPinLockedAfter=false,r=>r.teleports=1,r=>r.checkpointRestart=true,r=>r.debugTicks=1,r=>r.sceneSetters=1]){
  const r=syntheticReceipt();edit(r);assert.equal(inspectCharlestonTripReceipt(r).structuralPass,false);
 }
});
test('partial journey, missing contact, different vehicle, save mismatch and zero drive distance all fail',()=>{
 for(const edit of [r=>r.steps.pop(),r=>r.steps[5].interaction=false,r=>r.steps[7].vehicleId='another',r=>r.steps[8].garagePreserved=false,r=>r.steps[2].metres=0,r=>r.steps[6].sessionId='other']){
  const r=syntheticReceipt();edit(r);assert.equal(inspectCharlestonTripReceipt(r).structuralPass,false);
 }
});
test('optional exact Atlas source is inspected in an isolated supplied fixture', {skip:!process.env.TGG_ATLAS_REVIEW_FILE},async()=>{
 const region=await import(pathToFileURL(process.env.TGG_ATLAS_REVIEW_FILE).href);
 const result=inspectCharlestonAtlasReview(region);
 assert.equal(result.structuralPass,true);assert.equal(result.releaseAllowed,false);console.log('ATLAS_REVIEW_RECEIPT',JSON.stringify(result));
});
