/** Seal actual split-job artifacts against this workflow's pinned source, then compare fresh pairs. */
import assert from 'node:assert/strict';
import { readFile,writeFile,readdir } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { createHash } from 'node:crypto';
const [mode,dir]=process.argv.slice(2),root=resolve(dir);
const base='d3bb816c57c51668102a33ec16e903cd5599b925';
const expectedHead=process.env.TGG_EXPECTED_HEAD,runId=process.env.GITHUB_RUN_ID,attempt=process.env.GITHUB_RUN_ATTEMPT,testCommit=process.env.GITHUB_SHA;
for(const sha of [expectedHead,testCommit])assert.match(sha??'',/^[0-9a-f]{40}$/);
assert.match(runId??'',/^\d+$/);assert.match(attempt??'',/^\d+$/);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=async file=>JSON.parse(await readFile(file,'utf8'));
const profiles=['desktop1280','xbox1280'],variants=['baseline','candidate'];
function assertReceipt(r,profile,version){
 assert.equal(r.normalSyntheticXbox,true);assert.equal(r.soundOff,true);
 assert.equal(r.cancelledFirstBooking,true);assert.equal(r.continuePreserved,true);assert.equal(r.duplicateSameCallRejected,true);assert.equal(r.ordinarySaveUntouched,true);
 assert.equal(r.actualGuest?.id,'chester-crew:ray-stackhouse');assert.equal(r.receipt?.contactId,'ray-stackhouse');assert.equal(r.receipt?.kind,'chester');assert.equal(r.seated?.seat,'chester-crew-market-patio-player');
 assert.ok(r.distance>9);assert.ok(r.routeGround.samples.length>=56);assert.deepEqual(r.routeGround.blocked,[]);
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);
 assert.equal(r.footHud.profile,profile);assert.equal(r.footHud.version,version);
 assert.deepEqual(r.footHud.layout.map(x=>x.phase),['arrival','seated','caught-up']);
 for(const l of r.footHud.layout){
  assert.deepEqual(l.viewport,[1280,720]);assert.equal(l.controller,profile==='xbox1280');
  assert.equal(l.buttons.length,2);assert.ok(l.buttons.every(b=>b.centerHitsSelf));
  assert.ok(l.labels.some(x=>x.kind==='w-prompt'&&x.centerHitsSelf));
  if(version==='candidate'){
   assert.ok(l.gap>=10);
   for(const x of l.labels){assert.deepEqual(x.hits,[]);assert.ok(x.allTextInViewport&&x.allTextInStack);}
  }
 }
 const end=r.footHud.layout.at(-1),toast=end.labels.find(x=>x.kind==='w-toast');
 assert.match(toast?.copy??'',/Caught up with Ray at Chester Market patio/);
 if(version==='baseline')assert.ok(toast.hits.some(x=>x.topmostIsHudButton&&x.textOccludedArea>0));
 return end;
}
if(mode==='seal'){
 const profile=process.env.TGG_FOOT_HUD_PROFILE,version=process.env.TGG_FOOT_HUD_AUDIT,sourceCommit=process.env.TGG_SOURCE_COMMIT,sourceTree=process.env.TGG_SOURCE_TREE,sourceParents=(process.env.TGG_SOURCE_PARENTS??'').split(',');
 assert.ok(profiles.includes(profile)&&variants.includes(version));
 assert.match(sourceCommit??'',/^[0-9a-f]{40}$/);assert.match(sourceTree??'',/^[0-9a-f]{40}$/);
 assert.equal(process.env.TGG_TEST_COMMIT,testCommit);
 if(version==='baseline')assert.equal(sourceCommit,base);
 else{assert.equal(sourceCommit,testCommit);assert.ok(sourceParents.includes(expectedHead),'candidate workflow must actually checkout requested PR head merge');}
 const receipt=await read(join(root,'receipt.json'));assertReceipt(receipt,profile,version);
 const names=(await readdir(root)).filter(n=>n==='receipt.json'||/^[a-z0-9-]+\.png$/.test(n)).sort();
 for(const name of ['receipt.json','foot-hud-arrival.png','foot-hud-seated.png','actual-catchup-complete.png','actual-standing.png'])assert.ok(names.includes(name),'Missing actual evidence '+name);
 if(receipt.caughtUpFrame?.captured)assert.ok(names.includes('foot-hud-caught-up.png'));
 const files=Object.fromEntries(await Promise.all(names.map(async name=>[name,digest(await readFile(join(root,name)))])));
 const testScriptHash=digest(await readFile(new URL('./accept-chester-market-patio.mjs',import.meta.url)));
 const manifest={schema:'tgg.chester-foot-wide.v1',profile,version,sourceCommit,sourceTree,sourceParents,testCommit,expectedHead,runId,attempt,testScriptHash,files};
 await writeFile(join(root,'manifest.json'),JSON.stringify(manifest,null,2));console.log('SEALED '+JSON.stringify({profile,version,sourceCommit,sourceTree,receiptSHA256:files['receipt.json'],actualScreenshots:names.filter(n=>n.endsWith('.png')).length}));
}else{
 assert.equal(mode,'compare');
 const pairs=[],trees={};
 for(const profile of profiles){
  const sides={};
  for(const version of variants){
   const path=join(root,'chester-foot-wide-'+profile+'-'+version);
   const m=await read(join(path,'manifest.json'));assert.equal(m.schema,'tgg.chester-foot-wide.v1');
   assert.equal(m.profile,profile);assert.equal(m.version,version);assert.equal(m.testCommit,testCommit);assert.equal(m.expectedHead,expectedHead);assert.equal(m.runId,runId);assert.equal(m.attempt,attempt);
   assert.equal(m.testScriptHash,digest(await readFile(new URL('./accept-chester-market-patio.mjs',import.meta.url))));
   assert.match(m.sourceTree,/^[0-9a-f]{40}$/);
   if(version==='baseline')assert.equal(m.sourceCommit,base);
   else{assert.equal(m.sourceCommit,testCommit);assert.ok(m.sourceParents.includes(expectedHead));}
   if(trees[version])assert.equal(m.sourceTree,trees[version]);else trees[version]=m.sourceTree;
   for(const [name,sha] of Object.entries(m.files)){
    assert.match(name,/^(?:receipt\.json|[a-z0-9-]+\.png)$/);assert.match(sha,/^[0-9a-f]{64}$/);
    assert.equal(digest(await readFile(join(path,name))),sha,'artifact byte mismatch '+name);
   }
   for(const name of ['receipt.json','foot-hud-arrival.png','foot-hud-seated.png','actual-catchup-complete.png','actual-standing.png'])assert.ok(m.files[name]);
   const receipt=await read(join(path,'receipt.json')),end=assertReceipt(receipt,profile,version);
   if(receipt.caughtUpFrame?.captured)assert.ok(m.files['foot-hud-caught-up.png']);
   sides[version]={m,receipt,end};
  }
  const b=sides.baseline,c=sides.candidate;
  const footprint=x=>x.labels.map(v=>({kind:v.kind,copy:v.copy,fontSize:v.fontSize,lineHeight:v.lineHeight,width:v.rect.width,height:v.rect.height})).filter(v=>['w-prompt','w-toast'].includes(v.kind));
  assert.deepEqual(footprint(c.end),footprint(b.end),'actual completed-meetup text and box dimensions unchanged');
  const baselineArea=b.end.labels.reduce((n,x)=>n+x.hits.reduce((a,y)=>a+y.textOccludedArea,0),0),candidateArea=c.end.labels.reduce((n,x)=>n+x.hits.reduce((a,y)=>a+y.textOccludedArea,0),0);
  assert.ok(baselineArea>0);assert.equal(candidateArea,0);
  const pair={profile,baseline:{sourceCommit:b.m.sourceCommit,sourceTree:b.m.sourceTree,receiptSha256:b.m.files['receipt.json'],screenshots:b.m.files,frame:b.receipt.caughtUpFrame,footprint:footprint(b.end)},candidate:{sourceCommit:c.m.sourceCommit,sourceTree:c.m.sourceTree,receiptSha256:c.m.files['receipt.json'],screenshots:c.m.files,frame:c.receipt.caughtUpFrame,footprint:footprint(c.end)},gap:c.end.gap,baselineOccludedTextArea:baselineArea,candidateOccludedTextArea:candidateArea,allOriginalGameplayRetained:true};
  pairs.push(pair);console.log('PASS SPLIT MATCHED '+JSON.stringify({profile,gap:pair.gap,baselineArea,candidateArea,baseReceipt:pair.baseline.receiptSha256,nextReceipt:pair.candidate.receiptSha256}));
 }
 await writeFile(join(root,'comparison.json'),JSON.stringify({runId,attempt,expectedHead,testCommit,pairs},null,2));
}
