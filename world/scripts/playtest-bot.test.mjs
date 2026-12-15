import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accepts, resume } from './playtest-bot.mjs';
const build='a'.repeat(40), next='b'.repeat(40);
const names=['sequence01:maya-invite-gps-from-chester','sequence01:gps-local-studio-808',
  'sequence01:studio-row-parked-on-foot','sequence01:studio-door','sequence01:studio-808-entered',
  'sequence01:silent-session-saved','sequence01:silent-session-restored'];
function proof(buildRef) {
  return { buildRef, base:'http://127.0.0.1:4173/world.html?mission-preview=digital-mindset',
    route:'sequence-01-chester-to-silent-mission-and-continue',input:'touch',passed:true,normalControlsOnly:true,
    debugTeleportUsed:false,physicalAndroid:false,failures:[],steps:names.map(name=>({
      name,prompt:'Press E to enter Studio 808 · Digital Mindset',
      title:'Jordan · Digital Mindset',artist:'Yung Superstar',cue:36,direction:'raw',
    }))};
}
async function withDir(fn) {
  const dir=await mkdtemp(join(tmpdir(),'tgg-playtest-bot-'));
  try { await fn(dir); } finally { await rm(dir,{recursive:true,force:true}); }
}
test('accepts only complete ordered proof on this checkout',()=>{
  const receipt=proof(build);
  assert.equal(accepts(build,receipt),true);
  assert.equal(accepts(next,receipt),false);
  assert.equal(accepts(build,{...receipt,steps:receipt.steps.slice(0,-1)}),false);
  receipt.steps[3].prompt='Cut the hook at Studio 808';
  assert.equal(accepts(build,receipt),false);
});
test('startup skips verified work and runs a new build',()=>withDir(async dir=>{
  let count=0;
  const run=build=>resume({build,dir,execute:async evidence=>{
    count++;
    await writeFile(join(evidence,'batch17-acceptance.json'),JSON.stringify(proof(build)));
  }});
  assert.equal((await run(build)).next,'vault-handoff');
  assert.equal((await run(build)).attempt,1);
  assert.equal((await run(next)).status,'passed');
  assert.equal(count,2);
}));
test('one active worker per route and build',()=>withDir(async dir=>{
  let ready,release;
  const entered=new Promise(r=>ready=r), proceed=new Promise(r=>release=r);
  const run=resume({build,dir,execute:async()=>{ready();await proceed;}});
  await entered;
  try {assert.equal((await resume({build,dir,execute:()=>assert.fail('parallel launch')})).status,'busy');}
  finally {release();await run;}
}));
test('failed proof holds and preserves the last checkpoint and screenshot',()=>withDir(async dir=>{
  const result=await resume({build,dir,execute:async evidence=>{
    const rec=proof(build);rec.steps=rec.steps.slice(0,3);rec.passed=false;
    await writeFile(join(evidence,'batch17-acceptance.json'),JSON.stringify(rec));
    await writeFile(join(evidence,'acceptance-failure.png'),'fixture');
    throw Error('real job did not finish');
  }});
  assert.equal(result.status,'blocked');
  assert.equal(result.checkpoint,names[2]);
  assert.equal(result.screenshot,'acceptance-failure.png');
  assert.equal(result.next,null);
  assert.equal((await resume({build,dir,execute:()=>assert.fail('automatic loop')})).attempt,1);
}));

test('startup resumes an interrupted attempt instead of claiming it passed',()=>withDir(async dir=>{
  const folder=join(dir,build,'digital-mindset-touch');
  await mkdir(join(folder,'attempt-1'),{recursive:true});
  await writeFile(join(folder,'status.json'),JSON.stringify({build,status:'running',attempt:1}));
  const result=await resume({build,dir,execute:async evidence=>{
    await writeFile(join(evidence,'batch17-acceptance.json'),JSON.stringify(proof(build)));
  }});
  assert.equal(result.status,'passed');
  assert.equal(result.attempt,2);
}));
