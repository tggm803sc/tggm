import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile,mkdir,readFile,readdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { make as makeTouch, verify as verifyTouch, shots } from './evidence.mjs';

export const lanes=['touch','keyboard','collision','visuals'];
const crossing=['first-outbound','inbound-after-continue','second-outbound'];
const camera=['bedroom-hall','living-porch'];
const metrics=['batch17-acceptance.json','browser.txt','run.log','server.log'];
const keys={
  touch:['Fresh career','Outdoor Save / Continue','Enter living room','Leave again'],
  keyboard:['Fresh career','Bedroom wake / pack','Garage load and Continue','Drive from garage to Main Street'],
  collision:['Fresh career','Bedroom wall blocks held touch','Living-room partition blocks held touch','Intended doorway and stairs remain walkable'],
  visuals:['Fresh career','Six identical porch signatures','Readable walking camera','Actual viewport screenshots'],
};
const find=(r,name,key)=>r.steps.find(s=>s.name===name&&(key===undefined||s.label===key||s.checkpoint===key));
const porch=(r)=>r.steps.filter(s=>s.name==='family-door:matched-porch-render');
const hasAllPorch=r=>porch(r).length===6;
const stages={
  touch:[r=>find(r,'life:start'),r=>find(r,'family-door:continued-outside'),r=>find(r,'evidence:family-door-reentered'),r=>find(r,'family-door:normal-touch-round-trip')],
  keyboard:[r=>find(r,'life:start'),r=>find(r,'interact:wake')&&find(r,'interact:pack'),r=>find(r,'garage:continue-resumed-car-and-load'),r=>find(r,'garage:physical-main-street-handoff')],
  collision:[r=>find(r,'life:start'),r=>find(r,'collision:solid-wall','bedroom-wall'),r=>find(r,'collision:solid-wall','living-partition'),r=>find(r,'family-door:normal-touch-round-trip')],
  visuals:[r=>find(r,'life:start'),hasAllPorch,r=>r.steps.filter(s=>s.name==='family-door:actual-touch-camera-follow').length===2,r=>hasAllPorch(r)&&find(r,'evidence:family-door-reentered')],
};
const hashes=b=>({sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length});
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,o)=>writeFile(p,JSON.stringify(o,null,2)+'\n');
const idsFrom=e=>({gameSha:e.EXPECTED_GAME_SHA,toolSha:e.EXPECTED_TOOL_SHA,run:e.LIVE_RUN,attempt:e.LIVE_ATTEMPT,buildSha256:e.LIVE_BUILD_SHA256});
const assertIds=(actual,ids,which)=>{
  for(const [key,value] of Object.entries(ids)) assert.equal(actual[key],value,which+' mismatch: '+key);
};
export async function checkBuild(dir,ids) {
  assert.match(ids.gameSha,/^[a-f0-9]{40}$/);assert.match(ids.toolSha,/^[a-f0-9]{40}$/);
  assert.match(ids.run,/^\d+$/);assert.match(ids.attempt,/^[1-9]\d*$/);
  assert.match(ids.buildSha256,/^[a-f0-9]{64}$/);
  assertIds(await json(join(dir,'origin.json')),ids,'build identity');
  const h=createHash('sha256');
  for await(const b of createReadStream(join(dir,'world.tar.gz')))h.update(b);
  assert.equal(h.digest('hex'),ids.buildSha256,'compiled archive checksum mismatch');
}
async function collect(dir) {
  const files={};
  for(const f of await readdir(dir)){
    if (!/^(?:batch17-acceptance\.json|(?:browser|run|server)\.(?:txt|log)|[a-z0-9-]+\.png|[a-z0-9-]+-frames\.json|camera-[a-z0-9-]+\.json)$/.test(f)) continue;
    const bytes=await readFile(join(dir,f));
    files[f]=hashes(bytes);
  }
  return files;
}
export async function makeLane(dir,ids,lane,outcome){
  assert.ok(lanes.includes(lane));
  await mkdir(dir,{recursive:true});
  if(lane==='touch') await makeTouch(dir,ids,outcome);
  let raw=null;
  try{raw=await json(join(dir,'batch17-acceptance.json'));}catch{/* preserve diagnostics */}
  const status=outcome==='success'&&raw?.passed===true?'passed':outcome==='failure'?'failed':'not-run';
  const checks=keys[lane].map((label,i)=>({label,status:Array.isArray(raw?.steps)&&stages[lane][i](raw)?'passed':'not-run'}));
  const files=await collect(dir);
  const result={schema:'tgg.live-test.grid-lane.v1',...ids,lane,status,checks,observed:raw?.steps?.length??0,
    device:'Hosted Linux Chromium / '+(lane==='keyboard'?'normal keyboard':'emulated touch'),
    physicalDeviceVerified:false,androidOSVerified:false,production:false,files};
  await save(join(dir,'lane.json'),result);
  await writeFile(join(dir,'GRID-READ-ME.md'),[
    '# TGG Live Test / '+lane,'','Hosted recipe: **'+status.toUpperCase()+'**. See independent grid verification separately.',
    '', 'Game commit '+ids.gameSha,'Build SHA-256 '+ids.buildSha256,'Run '+ids.run+' attempt '+ids.attempt,
    result.device,'',...checks.map(c=>'- '+c.label+': '+c.status),'','This is not a physical-device test.',
  ].join('\n')+'\n');
  return '### '+lane+': '+status+' ('+result.observed+' authored observations)\n';
}
function common(raw,log,server,browser,lane,ids){
  const keyboard=lane==='keyboard';
  assert.equal(raw.buildRef,ids.gameSha);
  assert.equal(raw.base,'http://127.0.0.1:4173/world.html');
  assert.equal(raw.rendererMode,'Chromium SwiftShader software rendering');
  assert.equal(raw.input,keyboard?'keyboard':'touch');
  assert.equal(raw.route,keyboard?'fresh-bedroom-to-garage-to-main-street':'family-door-normal-touch-save-continue-round-trip');
  assert.equal(raw.normalControlsOnly,true);assert.equal(raw.physicalAndroid,false);assert.equal(raw.debugTeleportUsed,false);
  assert.deepEqual(raw.viewport,keyboard?{width:640,height:400}:{width:390,height:844});
  assert.equal(raw.passed,true);assert.deepEqual(raw.failures,[]);
  assert.ok(raw.steps.length>=30);
  assert.equal(raw.persisted?.scene,'scene-neighborhood');
  assert.match(browser.trim(),/^Chromium \d+\.\d+\.\d+\.\d+$/);
  assert.match(stripVTControlCharacters(server),/http:\/\/127\.0\.0\.1:4173\//);
  const lines=log.split('\n');
  assert.ok(lines.includes('RESULT PASS '+raw.steps.length+' steps 0 failures'));
  assert.ok(!lines.some(l=>/^(FAIL|RUN ERROR)\s/.test(l)));
  const steps=lines.filter(l=>l.startsWith('STEP '));
  assert.equal(steps.length,raw.steps.length);
  raw.steps.forEach(({name,at,...data},i)=>{
    assert.ok(Number.isFinite(Date.parse(at)));
    assert.equal(steps[i],'STEP '+name+' '+JSON.stringify(data),'log/JSON mismatch at '+i);
  });
}
function assertDoor(raw) {
  const summaries=raw.steps.filter(s=>s.name==='first-night:state-comparison');
  const names=['resume outside family house','ACT directions is read-only','reenter family living room','leave again after reentry'];
  assert.deepEqual(summaries.map(s=>s.checkpoint),names);
  assert.ok(summaries.every(s=>Array.isArray(s.differences)&&s.differences.length===0));
  const end=find(raw,'family-door:normal-touch-round-trip');
  assert.ok(end);
  for(const k of ['continuedAtSavedPosition','directionsActDidNotMove','reenteredLivingRoomByHeldTouch','leftAgain'])assert.equal(end[k],true,k);
  const resume=find(raw,'family-door:continued-outside');
  assert.ok(resume?.awayFromDoor&&Number.isFinite(resume.gap)&&resume.gap>=0&&resume.gap<=.4);
  const seams=raw.steps.filter(s=>s.name==='family-door:continuous-crossing');
  assert.deepEqual(seams.map(s=>s.label),crossing);
  assert.deepEqual(seams.map(s=>s.to),['scene-neighborhood','scene-family-home','scene-neighborhood']);
  assert.ok(seams.every(s=>s.heldTouch&&s.moved>0&&s.moved<.48&&s.camera>=0&&s.camera<1.25));
}
export function assertCollision(raw) {
  const probes=raw.steps.filter(s=>s.name==='collision:solid-wall');
  assert.deepEqual(probes.map(({label,axis,sign,wall})=>[label,axis,sign,wall]),[
    ['bedroom-wall','x',-1,-3],['living-partition','z',1,3.5],
  ]);
  for(const p of probes){
    assert.equal(p.scene,'scene-family-home');
    assert.equal(p.heldTouch,true);
    assert.ok(Number.isInteger(p.blockedSamples)&&p.blockedSamples>=3,'missing actual collision solver records: '+p.label);
    assert.ok(Number.isFinite(p.approach)&&p.approach>=.22,'never moved toward the wall: '+p.label);
    assert.ok(Number.isFinite(p.closestGap)&&p.closestGap>=.30&&p.closestGap<=.75,'left the expected collider band: '+p.label);
    assert.ok(Number.isFinite(p.drift)&&p.drift<=.22,'walked sideways rather than testing the wall: '+p.label);
  }
  for(const label of ['bedroom doorway','living opening','walk through the front leaf onto the real porch',
    'walk through the actual front leaf into living room'])assert.ok(find(raw,'walk:'+label),'missing permitted movement: '+label);
  assertDoor(raw);
}
export function assertVisuals(raw,summary) {
  const p=porch(raw);
  assert.deepEqual(p.map(s=>[s.label,s.side]),crossing.flatMap(x=>[[x,'before'],[x,'after']]));
  const parts=p[0].porches;
  assert.ok(parts?.length===1&&parts[0].length===3&&parts[0].some(x=>x.name==='family-frontage-batched'&&x.vertices>1000));
  p.forEach(s=>assert.deepEqual(s.porches,parts,'porch appearance changed across the seam'));
  assert.deepEqual(Object.keys(summary).sort(),[...camera].sort());
  for(const label of camera){
    const v=summary[label], sample=find(raw,'family-door:actual-touch-camera-follow',label);
    assert.ok(sample&&v.audited>=10&&v.clips===0&&v.framedPct>=.77&&v.p10Boom>=.86,'walking-camera coverage failed: '+label);
    assert.ok(v.feetPct>=.77,'Avatar feet out of frame: '+label);
    for(const [k,value] of Object.entries(v)) assert.equal(sample[k],value,'camera summary/log mismatch: '+label+' '+k);
  }
  assertDoor(raw);
}
async function validateShot(dir,raw,name,manifest){
  const key=name+'.png';
  assert.ok(manifest[key],'missing screenshot: '+key);
  const png=await readFile(join(dir,key));
  assert.ok(png.length>128&&png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&
    png.toString('ascii',12,16)==='IHDR'&&png.readUInt32BE(16)===raw.viewport.width&&png.readUInt32BE(20)===raw.viewport.height,'invalid viewport PNG: '+key);
  assert.ok(find(raw,'evidence:'+name)?.screenshot?.endsWith('/'+key),'missing screenshot log marker: '+key);
}
async function verifyLane(dir,buildDir,ids,lane) {
  const r=await json(join(dir,'lane.json'));
  assertIds(r,ids,'lane identity');assert.equal(r.lane,lane);
  assert.equal(r.schema,'tgg.live-test.grid-lane.v1');
  assert.equal(r.physicalDeviceVerified,false);assert.equal(r.androidOSVerified,false);assert.equal(r.production,false);
  assert.equal(r.status,'passed');assert.deepEqual(r.checks,keys[lane].map(label=>({label,status:'passed'})));
  const records=await collect(dir);
  assert.deepEqual(records,r.files,'lane files missing or changed');
  for(const f of metrics) assert.ok(records[f]?.bytes>0,'missing '+f);
  assert.ok(!records['acceptance-failure.png']);
  const raw=await json(join(dir,metrics[0]));
  assert.equal(raw.steps.length,r.observed);
  assert.ok(stages[lane].every(f=>f(raw)));
  const [log,server,browser]=await Promise.all(['run.log','server.log','browser.txt'].map(n=>readFile(join(dir,n),'utf8')));
  common(raw,log,server,browser,lane,ids);
  let captures=shots.map(x=>x.slice(0,-4));
  if(lane==='touch') await verifyTouch(dir,buildDir,ids,'success');
  if(lane==='keyboard'){
    for(const action of ['wake','dress','pack','gear','family','breakfast','load']) assert.ok(find(raw,'interact:'+action),'Missing keyboard action '+action);
    for(const action of ['wake','pack','load','leave']) assert.ok(raw.persisted?.movingDay?.includes(action),'Missing persisted opening step '+action);
    assert.ok(find(raw,'garage:continue-resumed-car-and-load')?.vehicle);
    assert.equal(find(raw,'garage:physical-main-street-handoff')?.vehicle?.canDrive,true);
    captures=['family-home','garage-main-street'];
  }
  if(lane==='collision'){
    assertCollision(raw);
    captures=captures.concat(['bedroom-wall','living-partition']);
    for(const seam of crossing){
      const trace=await json(join(dir,seam+'-frames.json'));
      assert.equal(trace.seams.length,1);
      assert.ok(trace.trace.length>10);
      assert.equal(trace.seams[0].camera,find(raw,'family-door:continuous-crossing',seam).camera);
    }
  }
  if(lane==='visuals'){
    const summary=await json(join(dir,'camera-summary.json'));
    assertVisuals(raw,summary);
    for(const label of camera){
      const details=await json(join(dir,'camera-'+label+'.json'));
      assert.deepEqual(details.receipt,summary[label]);
      assert.ok(details.frames.length>=summary[label].audited);
    }
    captures=captures.concat(crossing.flatMap(label=>['before','after'].map(side=>label+'-porch-'+side)));
  }
  for(const name of captures) await validateShot(dir,raw,name,records);
  return {lane,observations:raw.steps.length,screenshots:captures.length};
}
export async function verifyGrid(dir,ids,buildStatus,laneStatus){
  assert.equal(buildStatus,'success','shared build did not pass');
  const attempted=await readdir(dir);
  const names=['one-build',...lanes].map(n=>'tgg-grid-'+n+'-'+ids.attempt);
  assert.deepEqual(attempted.sort(),names.sort(),'the run did not supply exactly one build and the four expected lane receipts');
  const build=join(dir,'tgg-grid-one-build-'+ids.attempt);
  await checkBuild(build,ids);
  const results=await Promise.allSettled(lanes.map(lane=>verifyLane(join(dir,'tgg-grid-'+lane+'-'+ids.attempt),build,ids,lane)));
  const rejected=results.flatMap((x,i)=>x.status==='rejected'?[lanes[i]+': '+x.reason.message]:[]);
  assert.deepEqual(rejected,[],'Independent lane evidence failure');
  assert.equal(laneStatus,'success','at least one actual matrix job did not pass');
  return '## Four-lane independent verifier: PASS\n\nSame build / run '+ids.run+' attempt '+ids.attempt+'\n\n'+
    results.map(({value})=>'- '+value.lane+': '+value.observations+' observations, '+value.screenshots+' matched PNGs').join('\n')+
    '\n\nOne exact compiled archive. Hosted Chromium only, not Android OS or a physical device.\n';
}
async function main(){
  const [cmd,dir]=process.argv.slice(2),env=process.env,ids=idsFrom(env);
  if(cmd==='build'){await checkBuild(dir,ids);return;}
  let report;
  try{
    if(cmd==='make')report=await makeLane(dir,ids,env.LIVE_LANE,env.LIVE_GAME_OUTCOME);
    else if(cmd==='verify')report=await verifyGrid(dir,ids,env.LIVE_UPSTREAM_BUILD,env.LIVE_UPSTREAM_LANES);
    else throw new Error('expected fixed grid stage');
  }catch(error){
    if(env.GITHUB_STEP_SUMMARY&&cmd==='verify')await appendFile(env.GITHUB_STEP_SUMMARY,
      '## Four-lane independent verifier: BLOCKED\n\nMissing, inconsistent or failed lane evidence. Inspect the workflow jobs.\n');
    throw error;
  }
  console.log(report);
  if(env.GITHUB_STEP_SUMMARY)await appendFile(env.GITHUB_STEP_SUMMARY,report);
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href) await main();
