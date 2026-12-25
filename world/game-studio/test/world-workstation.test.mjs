import test from 'node:test';import assert from 'node:assert/strict';
import {WORLD_WORKSPACES,LAST_REVIEW_CANDIDATE,describeCheckout} from '../src/world-workstation.js';
test('one real workspace directory links only existing World and GLB entrypoints',()=>{
 assert.deepEqual(WORLD_WORKSPACES.map(w=>w.id),['build','world','television','audio','unreal','maps','co-build']);
 assert.equal(WORLD_WORKSPACES.find(w=>w.id==='build').action,'lab');
 const urls=WORLD_WORKSPACES.filter(w=>w.action==='link').map(w=>w.href);
 assert.deepEqual([...new Set(urls)],['../world.html','../world.html?unrealExport=1','#tgg-maps-desk']);
 assert.equal(WORLD_WORKSPACES.find(w=>w.id==='co-build').action,'none');
 assert.match(WORLD_WORKSPACES.find(w=>w.id==='unreal').state,/NATIVE HOLD/);
});
test('checkout metadata is not a runtime certification; missing or malformed source is explicit',()=>{
 assert.match(describeCheckout(null),/unavailable/);assert.match(describeCheckout({sha:'bad',dirty:false}),/unavailable/);
 assert.match(describeCheckout({sha:'a'.repeat(40),dirty:true}),/tracked edits present/);
 assert.match(describeCheckout({sha:'b'.repeat(40),dirty:false}),/not.*|Not a runtime/);
 assert.equal(LAST_REVIEW_CANDIDATE.pr,1208);assert.equal(LAST_REVIEW_CANDIDATE.head.length,40);
 assert.ok(LAST_REVIEW_CANDIDATE.evidence.endsWith('/51823407105'));
});

import {validateChesterProgress,localStatusPath,elapsedSince} from '../src/chester-progress.js';
const report=()=>({schema:'tgg.chester-progress.v1',startedAt:'2026-12-25T17:00:00Z',updatedAt:'2026-12-25T17:05:00Z',nextCheckAt:'2026-12-25T17:10:00Z',tracker:{live:7,total:150,inDevelopment:42},tasks:[{id:'qa',label:'QA scene',state:'working',detail:'Checking fixture',estimate:'5–10 minutes',prUrl:'https://github.com/tggm803sc/tggm/pull/1208'}],native:{state:'receipts-current',laps:2,distanceMeters:7.74,lastReceiptAt:'2026-12-25T17:04:00Z',physicalKeyboardVerified:false},notes:['Review only']});
test('local status requires exact schema, bounded values, exact TGG evidence link and no invented native certification',()=>{
 const good=report();assert.deepEqual(validateChesterProgress(good),good);
 for(const invalid of [{...good,tracker:{live:151,total:150,inDevelopment:42}},{...good,native:{...good.native,physicalKeyboardVerified:true}},{...good,tasks:[{...good.tasks[0],state:'finished'}]},{...good,tasks:[{...good.tasks[0],prUrl:'https://elsewhere.test/pull/1'}]},{...good,tasks:[good.tasks[0],good.tasks[0]]},{...good,notes:[{unsafe:true}]}])assert.equal(validateChesterProgress(invalid),null);
 assert.equal(validateChesterProgress({...good,updatedAt:'2026-12-25T12:05:00.1234567-05:00'}).schema,good.schema);
 assert.equal(elapsedSince(good.startedAt,Date.parse(good.updatedAt)),'0h 5m');
});
test('local status path stays same-origin, loopback and explicitly selected',()=>{
 const local=new URL('http://127.0.0.1:4173/game-studio/index.html');
 assert.equal(localStatusPath('/__tgg_chester_progress',local),'http://127.0.0.1:4173/__tgg_chester_progress');
 for(const p of ['https://127.0.0.1:18771/status','//127.0.0.1/status','/../status','/status?token=abc','/status#x','data:x'])assert.equal(localStatusPath(p,local),null);
 assert.equal(localStatusPath('/status',new URL('https://tggm803sc.github.io/world/game-studio/')),null);
});
