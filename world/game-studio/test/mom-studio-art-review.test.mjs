import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../../src/world/game/family-home.js';
import {validateRoom,emptyRoom,FAMILY_BUILD_UNIT} from '../../src/world/life/furniture-room.js';
import {findMomStudioReview,makeArtSwap,inspectArtSwap,artReceipt,ART_ASSET,simulateArtRoute} from '../src/mom-studio-art-review-domain.js';
const home=buildFamilyHome({settings:{dynamicLights:0,quality:'low',mobile:true},includeThresholdView:false});
test('graybox uses existing actual home and preserves route, clear approach, original colliders and room',()=>{
 const colliders=structuredClone(home.colliders),rooms=structuredClone(home.rooms);
 const plan=findMomStudioReview(home);assert.equal(plan.ok,true,plan.reason);
 assert.ok(['living-entry','living'].includes(plan.zone));assert.equal(plan.item.catalogId,ART_ASSET);
 const validation=validateRoom({...emptyRoom(FAMILY_BUILD_UNIT),items:[plan.item]},{unit:FAMILY_BUILD_UNIT,colliders:home.colliders});
 assert.equal(validation.ok,true,validation.reason);
 assert.equal(plan.baselineReceipt.ok,true);assert.equal(plan.grayReceipt.ok,true);assert.equal(plan.approachReceipt.ok,true);
 assert.equal(plan.grayReceipt.overlaps,0);assert.equal(plan.approachReceipt.overlaps,0);
 assert.equal(plan.grayReceipt.grounded,true);assert.ok(plan.grayReceipt.travelMetres>3);
 assert.deepEqual(home.colliders,colliders);assert.deepEqual(home.rooms,rooms);
 console.log('Actual graybox evidence',JSON.stringify({pocket:plan.zone,item:plan.item,dimensions:plan.dimensions,routeMetres:plan.grayReceipt.travelMetres,routeSamples:plan.grayReceipt.collisionSamples,approachMetres:plan.approachReceipt.travelMetres,approachSamples:plan.approachReceipt.collisionSamples}));
});
test('real authored existing booth fits canonical graybox at original scale, receipt provenance and enlarged rejection',()=>{
 const plan=findMomStudioReview(home);assert.equal(plan.ok,true,plan.reason);
 const swap=makeArtSwap(plan);assert.equal(swap.ok,true,swap.reason);
 assert.deepEqual(swap.uniformScale,[1,1,1]);assert.ok(swap.meshCount>5);
 const receipt=artReceipt(plan,swap);assert.equal(receipt.ok,true);
 assert.equal(receipt.receipt.catalogId,ART_ASSET);assert.equal(receipt.receipt.collisionFootprintUnchanged,true);
 assert.equal(receipt.receipt.careerWrites,0);assert.equal(receipt.receipt.externalAssetDownloads,0);assert.equal(receipt.receipt.nativeCertification,false);
 swap.model.scale.setScalar(2);assert.equal(inspectArtSwap(plan,swap.model).ok,false);
 console.log('Measured original booth',JSON.stringify(swap.measuredMetres));
});
test('blocked canonical home returns no proposed layout or route',()=>{
 const blocked={...home,colliders:[...home.colliders,{minX:-9,maxX:9,minZ:-7,maxZ:7,minY:0,maxY:3,tag:'review blocker'}]};
 assert.equal(findMomStudioReview(blocked).ok,false);
 const plan=findMomStudioReview(home);assert.equal(plan.ok,true,plan.reason);
 assert.equal(simulateArtRoute(plan.baseline,blocked.colliders,home.grounds).ok,false);
});
