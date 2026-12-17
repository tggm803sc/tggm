import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewContainers,renderContainerReview} from './review.mjs';
const image='local/review-fixture@sha256:'+'a'.repeat(64);
const s={image,memoryMiB:128,cpus:1};
test('catalog-only defaults report no plan and no runtime proof',()=>{
 const p=reviewContainers();
 assert.equal(p.totals.services,0);
 assert.ok(p.services.some(s=>s.id==='world'&&s.state==='not configured'));
 assert.equal(p.runtimeVerified,false);
 assert.equal(p.canStart,false);
});
test('uses the existing engine to order dependencies and calculate limits',()=>{
 const p=reviewContainers({world:s,hosting:s,server:s});
 assert.deepEqual(p.launchOrder,['server','hosting','world']);
 assert.deepEqual(p.totals,{services:3,memoryMiB:384,cpus:3});
 assert.ok(p.services.filter(s=>s.state==='planned').every(s=>s.runtime==='not probed'));
});
test('rejects unpinned images, unsupported service options, and missing dependencies',()=>{
 for(const c of [{world:s},{server:{...s,image:'demo:latest'}},{server:{...s,privileged:true}},{connect:s}])
   assert.throws(()=>reviewContainers(c));
});
test('render is offline and never shows a start control',()=>{
 const html=renderContainerReview(reviewContainers({server:s}));
 assert.match(html,/TGG Docker/);
 assert.match(html,/Not probed/);
 assert.doesNotMatch(html,/<script|<button|<form/);
 assert.throws(()=>renderContainerReview({...reviewContainers(),canStart:true}));
});
