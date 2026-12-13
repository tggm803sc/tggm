import test from 'node:test';
import assert from 'node:assert/strict';
import { addAsset, emptyLibrary, getAsset, makeRecord, saveVersion } from '../src/world/builder/library.js';
import { createWorkshopReviewLibrary } from '../src/world/builder/workshop-snapshot.js';
import { approvalRequest, applyWorkshopApproval, prepareWorkshopReview, undoWorkshopApproval, verifyWorkshopReview } from '../src/world/builder/workshop-review.js';

const data = () => {
  const first=addAsset(emptyLibrary(),makeRecord({ name:'Sphere', approvedForWorld:true,
    payload:{mode:'primitive',primitive:'sphere',transform:{scale:1,lift:.5,rotateY:0},material:{baseColor:'#ffffff'},privateNote:'never sent'} }));
  const {asset}=first;
  const library=addAsset(first.library,makeRecord({name:'Private sphere'})).library;
  const spec=prepareWorkshopReview(asset,'transform.lift',.83);
  const review={schema:'tgg.ai-studio.builder-dry-review.v1',status:'preview_only',
    sourceFormat:'tgg.world.builder.library.v1',reviewId:'a'.repeat(32),assetId:asset.id,expectedVersion:asset.version,
    primitive:'sphere',filesChanged:false,approvalGranted:false,modelInvoked:false,
    baseProjectionSha256:'1'.repeat(64),candidateProjectionSha256:'2'.repeat(64),changes:[spec.expected]};
  const approval={...approvalRequest(review),schema:'tgg.ai-studio.builder-approval.v1',status:'approved_for_local_builder_apply',filesChanged:false,approvalGranted:true,modelInvoked:false,sourceFormat:spec.library.format,changes:[spec.expected]};
  return {asset,library,spec,review,approval};
};

test('review request contains one saved asset, only allowed bounded edit, no unsaved or unrelated data', () => {
  const {asset,spec}=data();
  assert.equal(spec.library.assets.length,1);
  assert.deepEqual(spec.proposal.edits,{transform:{lift:.83}});
  assert.equal(spec.library.assets[0].payload.privateNote,undefined);
  assert.throws(()=>prepareWorkshopReview(asset,'transform.lift',3),/range/);
  assert.throws(()=>prepareWorkshopReview(asset,'transform.lift',.5),/matches/);
  assert.throws(()=>prepareWorkshopReview(asset,'material.texture','unsafe'),/cannot/);
});

test('only matching live approval can apply once; saves history and clears release approval', () => {
  const {asset,library,spec,review,approval}=data();
  assert.equal(verifyWorkshopReview(review,spec),review);
  assert.throws(()=>verifyWorkshopReview({...review,changes:[{...spec.expected,after:1}]},spec),/exact/);
  assert.throws(()=>verifyWorkshopReview({...review,candidateProjectionSha256:'1'.repeat(64)},spec),/exact/);
  assert.throws(()=>applyWorkshopApproval(library,spec,review,review),/not approved/);
  assert.throws(()=>applyWorkshopApproval(library,spec,review,{...approval,reviewId:'b'.repeat(32)}),/not approved/);
  const result=applyWorkshopApproval(library,spec,review,approval);
  const newer=getAsset(result,asset.id);
  assert.equal(getAsset(library,asset.id).payload.transform.lift,.5);
  assert.equal(newer.payload.transform.lift,.83);
  assert.equal(newer.payload.privateNote,'never sent');
  assert.equal(newer.version,asset.version+1);
  assert.equal(newer.versions[0].payload.transform.lift,.5);
  assert.equal(newer.approvedForWorld,false);
  assert.throws(()=>applyWorkshopApproval(result,spec,review,approval),/changed/);
  assert.throws(()=>applyWorkshopApproval(saveVersion(library,asset.id,asset.payload),spec,review,approval),/changed/);

  const undo={assetId:asset.id,appliedVersion:newer.version,priorPayload:asset.payload,appliedSnapshot:createWorkshopReviewLibrary(newer)};
  const restored=undoWorkshopApproval(result,undo);
  assert.equal(getAsset(restored,asset.id).version,asset.version+2);
  assert.equal(getAsset(restored,asset.id).payload.transform.lift,.5);
  assert.equal(getAsset(restored,asset.id).versions[0].payload.transform.lift,.83);
  assert.throws(()=>undoWorkshopApproval(restored,undo),/stale/);
});
