import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../../src/world/game/family-home.js';
import {findMomStudioReview} from '../src/mom-studio-art-review-domain.js';
import {newCreatorProject,validateCreatorProject,creatorCommand,compileCreatorScene,createCreatorPlay,tickCreatorPlay,creatorPlayReceipt,creatorChecklist,CREATOR_STORAGE} from '../src/creator-studio-domain.js';
const home=buildFamilyHome({settings:{quality:'low',dynamicLights:0,mobile:true},includeThresholdView:false});
const plan=findMomStudioReview(home);
assert.equal(plan.ok,true);
test('strict local draft project and allowlisted commands only',()=>{
 const p=newCreatorProject();assert.equal(validateCreatorProject(JSON.stringify(p)).ok,true);
 assert.equal(validateCreatorProject({...p,script:'run()'}).ok,false);
 assert.equal(validateCreatorProject({...p,rules:{...p.rules,script:'eval'}}).ok,false);
 assert.equal(creatorCommand(p,{type:'run-script',value:'hello'}).ok,false);
 assert.equal(creatorCommand(p,{type:'rename',value:'TGG Training'}).project.title,'TGG Training');
 assert.equal(p.title,'Chester House Walk Challenge');
 assert.equal(CREATOR_STORAGE,'tgg.creator-studio.draft.v1');
});
test('real authored scene and guided play uses actual collider solver',()=>{
 const c=compileCreatorScene(newCreatorProject(),home,plan);assert.equal(c.ok,true,c.reason);
 let s=createCreatorPlay(c);for(let i=0;i<1800&&s.status==='running';i++)s=tickCreatorPlay(c,s,undefined,true);
 const r=creatorPlayReceipt(c,s);assert.equal(r.status,'passed');assert.equal(r.checkpointReached,true);assert.equal(r.overlaps,0);assert.equal(r.grounded,true);assert.ok(r.travelMetres>6);
 assert.deepEqual(creatorChecklist(c,r).map(x=>x.pass),[true,true,true,false,false]);
});
test('time limit, stale receipt and unsupported prompt fail closed',()=>{
 const p=newCreatorProject(),c=compileCreatorScene(p,home,plan);let s=createCreatorPlay(c);
 for(let i=0;i<1801;i++)s=tickCreatorPlay(c,s,{x:0,z:0});assert.equal(s.status,'time-limit');
 const r=creatorPlayReceipt(c,s);assert.equal(creatorChecklist(c,r)[2].pass,false);
 const changed=compileCreatorScene({...p,title:'Revised local challenge'},home,plan);
 assert.equal(creatorPlayReceipt(changed,s),null);assert.equal(creatorChecklist(changed,r)[2].pass,false);
 assert.equal(compileCreatorScene({...p,prompt:'execute arbitrary JavaScript'},home,plan).ok,false);
 assert.equal(compileCreatorScene({...p,prompt:'living room with side table; floor oak'},home,plan).ok,false);
});
test('original catalog prop edit and collision route must both validate',()=>{
 const c=compileCreatorScene({...newCreatorProject(),prompt:'living room with side table and floor lamp; budget $400'},home,plan);
 assert.equal(c.ok,true,c.reason);assert.equal(c.items.length,2);assert.ok(c.cost>0);assert.ok(c.world.colliders.length>home.colliders.length);
 let s=createCreatorPlay(c);for(let i=0;i<1800&&s.status==='running';i++)s=tickCreatorPlay(c,s,undefined,true);
 assert.equal(creatorPlayReceipt(c,s).status,'passed');
});
