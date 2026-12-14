import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { make, verify, shots } from './evidence.mjs';

async function fixture(t,{failure=false,omit='',change=''}={}) {
  const root=await mkdtemp(join(tmpdir(),'tgg-live-unit-'));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const dir=join(root,'evidence'),build=join(root,'build');
  await mkdir(dir);await mkdir(build);
  const archive=Buffer.from('SYNTHETIC verifier fixture, not a game build');
  const ids={gameSha:'a'.repeat(40),toolSha:'b'.repeat(40),run:'49232148285',attempt:'1',
    buildSha256:createHash('sha256').update(archive).digest('hex')};
  await writeFile(join(build,'world.tar.gz'),archive);
  await writeFile(join(build,'origin.json'),JSON.stringify(ids));
  const raw={
    buildRef:ids.gameSha,route:'family-door-normal-touch-save-continue-round-trip',
    base:'http://127.0.0.1:4173/world.html',input:'touch',normalControlsOnly:true,
    rendererMode:'Chromium SwiftShader software rendering',physicalAndroid:false,
    debugTeleportUsed:false,passed:!failure,failures:failure?[{name:'run'}]:[],
    viewport:{width:390,height:844},persisted:{scene:'scene-neighborhood'},steps:[],
  };
  const add=(name,data={})=>raw.steps.push({name,at:'2026-12-01T00:00:00Z',...data});
  const seam=(label,to)=>add('family-door:continuous-crossing',{label,to,heldTouch:true});
  const stable=(checkpoint)=>add('first-night:state-comparison',{checkpoint,differences:[]});
  const shot=(name)=>add('evidence:'+name.slice(0,-4),{screenshot:'/synthetic/'+name});
  add('life:start');add('interact:wake');
  for(let i=0;i<23;i++)add('synthetic auxiliary observation '+i);
  seam('first-outbound','scene-neighborhood');shot(shots[0]);
  stable('resume outside family house');
  add('family-door:continued-outside',{awayFromDoor:true,gap:0});
  shot(shots[1]);stable('ACT directions is read-only');
  seam('inbound-after-continue','scene-family-home');stable('reenter family living room');shot(shots[2]);
  seam('second-outbound','scene-neighborhood');stable('leave again after reentry');
  if(!omit)add('family-door:normal-touch-round-trip',{scene:'scene-neighborhood',continuedAtSavedPosition:true,
    directionsActDidNotMove:true,reenteredLivingRoomByHeldTouch:true,leftAgain:true});
  if(change==='wallet')raw.steps.find(s=>s.checkpoint==='reenter family living room').differences=['cash'];
  await writeFile(join(dir,'browser.txt'),'Chromium 141.0.0.0\n');
  await writeFile(join(dir,'server.log'),'Local \x1b[36mhttp://127.0.0.1:\x1b[1m4173\x1b[22m/\x1b[39m\n');
  await writeFile(join(dir,'batch17-acceptance.json'),JSON.stringify(raw));
  const rows=raw.steps.map(({name,at,...data})=>'STEP '+name+' '+JSON.stringify(data));
  if(change==='log')rows[1]='STEP interact:wake {"madeUp":true}';
  await writeFile(join(dir,'run.log'),rows.concat('RESULT PASS '+rows.length+' steps 0 failures').join('\n'));
  const png=Buffer.alloc(256);Buffer.from('89504e470d0a1a0a','hex').copy(png);
  png.write('IHDR',12);png.writeUInt32BE(390,16);png.writeUInt32BE(844,20);
  for(const file of shots)await writeFile(join(dir,file),png);
  await make(dir,ids,failure?'failure':'success');
  return {dir,build,ids};
}
test('matching running-session evidence shape passes (synthetic, not gameplay)',async t=>{
  const {dir,build,ids}=await fixture(t);
  assert.match(await verify(dir,build,ids,'success'),/Independent verifier: PASS/);
});
test('wrong exact run or tool SHA never counts',async t=>{
  const {dir,build,ids}=await fixture(t);
  await assert.rejects(verify(dir,build,{...ids,run:'4'},'success'),/identity mismatch/);
  await assert.rejects(verify(dir,build,{...ids,toolSha:'c'.repeat(40)},'success'),/identity mismatch/);
});
test('wrong archive bytes block even with a matching origin record',async t=>{
  const {dir,build,ids}=await fixture(t);
  await writeFile(join(build,'world.tar.gz'),'wrong bytes');
  await assert.rejects(verify(dir,build,ids,'success'),/archive differs/);
});
test('missing or modified screenshot blocks a pass',async t=>{
  const {dir,build,ids}=await fixture(t);
  const original=await readFile(join(dir,shots[0]));
  await writeFile(join(dir,shots[0]),'new bytes');
  await assert.rejects(verify(dir,build,ids,'success'),/Evidence file mismatch/);
  await writeFile(join(dir,shots[0]),original);
  await rm(join(dir,shots[1]));
  await assert.rejects(verify(dir,build,ids,'success'),/ENOENT/);
});
test('failed or partial route creates a readable diagnostic, not a pass',async t=>{
  const {dir,build,ids}=await fixture(t,{failure:true,omit:'exit'});
  assert.match(await readFile(join(dir,'READ-ME.md'),'utf8'),/FAILED/);
  assert.match(await readFile(join(dir,'receipt.json'),'utf8'),/not-run/);
  await assert.rejects(verify(dir,build,ids,'failure'),/did not run/);
  await assert.rejects(verify(dir,build,ids,'success'),/Expected values/);
});
test('cannot replace observed gameplay with inconsistent stdout or changed wallet evidence',async t=>{
  const a=await fixture(t,{change:'log'});
  await assert.rejects(verify(a.dir,a.build,a.ids,'success'),/Log\/JSON mismatch/);
  const b=await fixture(t,{change:'wallet'});
  await assert.rejects(verify(b.dir,b.build,b.ids,'success'),/Career state mismatch/);
});
