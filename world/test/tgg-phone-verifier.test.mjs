import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screenGate,phoneReceipt } from '../public/game-studio-tools/phone-verifier.mjs';
const h='a'.repeat(40);
const screen={android:true,coarse:true,points:5,narrow:true};
const open={expected:h,actual:h,protocol:'https:',hostname:'fixture.example.ts.net',target:'phone-private',screen,touch:false};
test('requires the pinned Android touch browser and a phone package',()=>{
  assert.equal(screenGate(open),'touch-required');
  assert.equal(screenGate({...open,touch:true}),'touch-observed');
  assert.equal(screenGate({...open,expected:'b'.repeat(40)}),'build-mismatch');
  assert.equal(screenGate({...open,screen:{...screen,coarse:false}}),'screen-mismatch');
});
test('PC package, public host, plain HTTP, missing metadata and suffix tricks fail closed',()=>{
  assert.equal(screenGate({...open,target:'windows-local',touch:true}),'windows-only');
  assert.equal(screenGate({...open,target:null}),'invalid-package');
  assert.equal(screenGate({...open,protocol:'http:'}),'unsupported-origin');
  assert.equal(screenGate({...open,hostname:'tggm803sc.github.io'}),'unsupported-origin');
  assert.equal(screenGate({...open,hostname:'test.ts.net.example.org'}),'unsupported-origin');
});
test('receipt is local input evidence, not a physical/private/release attestation',()=>{
  const r=phoneReceipt({actual:h,screen,touch:true});
  assert.equal(r.build,h);
  assert.equal(r.touchObserved,true);
  assert.equal(r.physicalDeviceVerified,false);
  assert.equal(r.privateNetworkVerified,false);
  assert.equal(r.releaseAuthorized,false);
  assert(!JSON.stringify(r).includes('fixture.example'));
});
