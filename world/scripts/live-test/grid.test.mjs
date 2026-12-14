import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assertCollision, assertVisuals, checkBuild, verifyGrid } from './grid.mjs';
import { instrument } from './grid-instrument.mjs';

const home='scene-family-home', street='scene-neighborhood';
const labels=['first-outbound','inbound-after-continue','second-outbound'];
function fakeLane(collision){
  const steps=[
    ...['resume outside family house','ACT directions is read-only','reenter family living room','leave again after reentry',
      ...(collision?['legacy porch support save resolution']:[])].map(checkpoint=>({name:'first-night:state-comparison',checkpoint,differences:[]})),
    {name:'family-door:normal-touch-round-trip',continuedAtSavedPosition:true,directionsActDidNotMove:true,reenteredLivingRoomByHeldTouch:true,leftAgain:true},
    {name:'family-door:continued-outside',awayFromDoor:true,gap:0},
    ...labels.map((label,i)=>({
      name:'family-door:continuous-crossing',label,to:i===1?home:street,heldTouch:true,moved:.2,camera:.32,
    })),
  ];
  if(collision){
    for(const [label,axis,sign,wall] of [['bedroom-wall','x',-1,-3],['living-partition','z',1,3.5]]){
      steps.push({name:'collision:solid-wall',label,axis,sign,wall,scene:home,heldTouch:true,blockedSamples:4,approach:.5,closestGap:.48,drift:.04});
    }
    for(const l of ['bedroom doorway','living opening','walk through the front leaf onto the real porch',
      'walk through the actual front leaf into living room']) steps.push({name:'walk:'+l});
    return {steps};
  }
  const parts=[[{name:'family-frontage-batched',vertices:1100},{name:'x'},{name:'y'}]];
  for(const label of labels)for(const side of ['before','after'])steps.push({name:'family-door:matched-porch-render',label,side,porches:structuredClone(parts)});
  const row={audited:20,clips:0,framedPct:1,p10Boom:1.6,feetPct:1};
  for(const label of ['bedroom-hall','living-porch'])steps.push({name:'family-door:actual-touch-camera-follow',label,...row});
  return {steps,summary:{'bedroom-hall':{...row},'living-porch':{...row}}};
}
test('fixed harness instrumentation refuses a missing route anchor',()=>{
  assert.throws(()=>instrument('other version'),/pinned bedroom route anchor/);
  const src="  await sampleFollow('bedroom-hall',async()=>{\n  ]) await walkTo(x,z,{label,tolerance,timeout:35000});";
  assert.match(instrument(src),/probeGridWall/);
});
test('a valid synthetic collision receipt requires actual blocked motion',()=>{
  const raw=fakeLane(true);
  assertCollision(raw);
  raw.steps.find(x=>x.name==='collision:solid-wall').closestGap=.22;
  assert.throws(()=>assertCollision(raw),/expected collider band/);
});
test('a closed real passage or changed Continue state could not pass',()=>{
  const raw=fakeLane(true);
  raw.steps=raw.steps.filter(x=>x.name!=='walk:bedroom doorway');
  assert.throws(()=>assertCollision(raw),/permitted movement/);
  const b=fakeLane(true);
  b.steps.find(x=>x.checkpoint==='leave again after reentry').differences=['cash'];
  assert.throws(()=>assertCollision(b));
});
test('synthetic visual receipt accepts matching signatures and rejects inconsistent camera or geometry',()=>{
  const {steps,summary}=fakeLane(false);
  assertVisuals({steps},summary);
  summary['living-porch'].clips=3;
  assert.throws(()=>assertVisuals({steps},summary),/camera coverage/);
  summary['living-porch'].clips=0;
  steps.find(x=>x.name==='family-door:matched-porch-render'&&x.side==='after').porches[0][0].vertices++;
  assert.throws(()=>assertVisuals({steps},summary),/appearance changed/);
});
test('one archive is checked against trustworthy expected build/run identity',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-grid-build-unit-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const bytes=Buffer.from('synthetic unit test bytes, not a game archive');
  const ids={gameSha:'a'.repeat(40),toolSha:'b'.repeat(40),run:'1234',attempt:'1',buildSha256:createHash('sha256').update(bytes).digest('hex')};
  await writeFile(join(dir,'world.tar.gz'),bytes);
  await writeFile(join(dir,'origin.json'),JSON.stringify(ids));
  await checkBuild(dir,ids);
  await assert.rejects(checkBuild(dir,{...ids,attempt:'2'}),/build identity mismatch: attempt/);
  await writeFile(join(dir,'world.tar.gz'),'wrong bytes');
  await assert.rejects(checkBuild(dir,ids),/archive checksum mismatch/);
});
test('reported build or subset of lanes never yields a verified grid',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-grid-missing-unit-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await assert.rejects(verifyGrid(dir,{attempt:'1'},'failure','success'),/build did not pass/);
  await writeFile(join(dir,'tgg-grid-touch-1'),'synthetic receipt only');
  await assert.rejects(verifyGrid(dir,{attempt:'1'},'success','success'),/exactly one build and the four expected lane receipts/);
});
