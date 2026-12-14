import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const recipe='moving-day-family-door-v1';
const device='Hosted Linux Chromium, 390 x 844 emulated touch, SwiftShader software graphics';
const boundary={physicalDeviceVerified:false,androidOSVerified:false,normalControlsOnly:true,externalTargets:false,production:false};
export const stages=[
  ['Fresh career','life:start'],
  ['Wake using ACT','interact:wake'],
  ['Walk out through the porch','family-door:continuous-crossing','first-outbound'],
  ['Save the disposable career outdoors','evidence:family-door-outside-saved'],
  ['Reload and Continue at the saved spot','family-door:continued-outside'],
  ['ACT gives directions without changing the save','first-night:state-comparison','ACT directions is read-only'],
  ['Walk across the porch into the house','family-door:continuous-crossing','inbound-after-continue'],
  ['Reach the living room','evidence:family-door-reentered'],
  ['Walk out again with career state intact','family-door:normal-touch-round-trip'],
];
export const shots=['family-door-outside-saved.png','family-door-visible-act-for-directions.png','family-door-reentered.png'];
const required=['batch17-acceptance.json','browser.txt','server.log','run.log',...shots];
const hash=b=>createHash('sha256').update(b).digest('hex');
const stat=b=>({sha256:hash(b),bytes:b.length});
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,o)=>writeFile(p,JSON.stringify(o,null,2)+'\n');
async function optional(p) {
  try{return await readFile(p);}
  catch(e){if(e.code!=='ENOENT')throw e;return null;}
}
const matches=(s,n,k)=>s.name===n && (k===undefined||s.label===k||s.checkpoint===k);
const find=(raw,n,k)=>raw.steps.find(s=>matches(s,n,k));
const identity=e=>({
  gameSha:e.EXPECTED_GAME_SHA,toolSha:e.EXPECTED_TOOL_SHA,run:e.LIVE_RUN,
  attempt:e.LIVE_ATTEMPT,buildSha256:e.LIVE_BUILD_SHA256||null,
});
export async function make(dir,ids,outcome) {
  await mkdir(dir,{recursive:true});
  const observed={};
  for(const name of [...required,'acceptance-failure.png']){
    const bytes=await optional(join(dir,name));
    if(bytes) observed[name]=stat(bytes);
  }
  let raw=null;
  try{raw=await json(join(dir,'batch17-acceptance.json'));}catch{/* missing or invalid receipt cannot pass */}
  const hasSteps=Array.isArray(raw?.steps);
  const browser=(await optional(join(dir,'browser.txt')))?.toString().trim()||null;
  const steps=stages.map(([label,n,k])=>({label,status:hasSteps&&find(raw,n,k)?'passed':'not-run'}));
  const testStatus=outcome==='success'&&raw?.passed===true?'passed':outcome==='failure'?'failed':'not-run';
  await save(join(dir,'receipt.json'),{
    schema:'tgg.ai.live-test.v1',recipe,...ids,device,...boundary,browser,steps,testStatus,
    observed,checksObserved:hasSteps?raw.steps.length:0,failures:raw?.failures?.map(f=>f.name)??[],
  });
  const report=[
    '# TGG AI Live Test — Moving Day / family door','',
    'Hosted test: **'+testStatus.toUpperCase()+'**. Independent verification is reported separately.','',
    '- Game source: '+ids.gameSha,'- Compiled archive SHA-256: '+(ids.buildSha256||'not built'),
    '- Test tools: '+ids.toolSha,'- GitHub run '+ids.run+' attempt '+ids.attempt,
    '- '+device,'- Browser: '+(browser||'not started'),
    '- No physical Android device, Android OS emulator, live save, or public deployment.','',
    '| Observation | Result |','|:--|:--|',...steps.map(s=>'| '+s.label+' | '+s.status+' |'),
    '', 'See the raw observations, normal test log, and screenshots in this evidence download.',
  ].join('\n')+'\n';
  await writeFile(join(dir,'READ-ME.md'),report);
  return report;
}
export async function verify(dir,buildDir,ids,upstream) {
  assert.equal(upstream,'success','Hosted gameplay failed or did not run. Partial evidence is not a pass.');
  assert.match(ids.gameSha,/^[a-f0-9]{40}$/);assert.match(ids.toolSha,/^[a-f0-9]{40}$/);
  assert.match(ids.buildSha256,/^[a-f0-9]{64}$/);assert.match(ids.run,/^\d+$/);assert.match(ids.attempt,/^[1-9]\d*$/);
  const r=await json(join(dir,'receipt.json')), origin=await json(join(buildDir,'origin.json'));
  for(const [k,v] of Object.entries(ids)){
    assert.equal(r[k],v,'Evidence identity mismatch: '+k);
    assert.equal(origin[k],v,'Build identity mismatch: '+k);
  }
  const archive=createHash('sha256');
  for await(const b of createReadStream(join(buildDir,'world.tar.gz')))archive.update(b);
  assert.equal(archive.digest('hex'),ids.buildSha256,'Compiled archive differs from the successful build job output');
  assert.equal(r.schema,'tgg.ai.live-test.v1');
  assert.equal(r.recipe,recipe);assert.equal(r.device,device);
  assert.equal(r.testStatus,'passed');assert.deepEqual(r.failures,[]);
  for(const [k,v] of Object.entries(boundary))assert.equal(r[k],v);
  assert.deepEqual(r.steps,stages.map(([label])=>({label,status:'passed'})));
  assert.ok(!('acceptance-failure.png' in r.observed));
  const checked={};
  for(const name of required){
    checked[name]=await readFile(join(dir,name));
    assert.ok(checked[name].length>0,'Empty evidence: '+name);
    assert.deepEqual(stat(checked[name]),r.observed[name],'Evidence file mismatch: '+name);
  }
  const raw=JSON.parse(checked['batch17-acceptance.json']);
  for(const [k,v] of Object.entries({
    buildRef:ids.gameSha,route:'family-door-normal-touch-save-continue-round-trip',
    base:'http://127.0.0.1:4173/world.html',input:'touch',
    rendererMode:'Chromium SwiftShader software rendering',physicalAndroid:false,
    normalControlsOnly:true,debugTeleportUsed:false,passed:true,
  }))assert.equal(raw[k],v,'Invalid normal route setting: '+k);
  assert.deepEqual(raw.viewport,{width:390,height:844});assert.deepEqual(raw.failures,[]);
  assert.equal(raw.steps.length,r.checksObserved);assert.ok(raw.steps.length>=30,'Too few actual observations');
  assert.equal(r.browser,checked['browser.txt'].toString().trim());
  assert.match(r.browser,/^Chromium \d+\.\d+\.\d+\.\d+$/);
  assert.match(stripVTControlCharacters(checked['server.log'].toString()),/127\.0\.0\.1:4173/);
  const logLines=checked['run.log'].toString().split('\n');
  assert.ok(logLines.includes('RESULT PASS '+raw.steps.length+' steps 0 failures'),'Normal test log has no matching PASS');
  assert.ok(!logLines.some(l=>/^(FAIL|RUN ERROR)\s/.test(l)),'Normal test log shows a failure');
  const emitted=logLines.filter(l=>l.startsWith('STEP '));
  assert.equal(emitted.length,raw.steps.length);
  raw.steps.forEach(({name,at,...data},i)=>{
    assert.ok(Number.isFinite(Date.parse(at)));
    assert.equal(emitted[i],'STEP '+name+' '+JSON.stringify(data),'Log/JSON mismatch at observation '+i);
  });
  let after=-1;
  for(const [,name,key] of stages){
    const next=raw.steps.findIndex((s,i)=>i>after&&matches(s,name,key));
    assert.ok(next>after,'Missing or unordered stage '+name+' '+(key||''));after=next;
  }
  const stable=raw.steps.filter(s=>s.name==='first-night:state-comparison');
  assert.deepEqual(stable.map(s=>s.checkpoint),[
    'resume outside family house','ACT directions is read-only','reenter family living room','leave again after reentry',
  ]);
  assert.ok(stable.every(s=>Array.isArray(s.differences)&&s.differences.length===0),'Career state mismatch');
  const continued=find(raw,'family-door:continued-outside');
  assert.ok(Number.isFinite(continued.gap)&&continued.gap>=0&&continued.gap<=.4&&continued.awayFromDoor===true,'Outdoor Continue did not preserve position');
  const seams=raw.steps.filter(s=>s.name==='family-door:continuous-crossing');
  assert.deepEqual(seams.map(s=>s.label),['first-outbound','inbound-after-continue','second-outbound']);
  assert.deepEqual(seams.map(s=>s.to),['scene-neighborhood','scene-family-home','scene-neighborhood']);
  assert.ok(seams.every(s=>s.heldTouch===true),'A crossing was not driven by held touch');
  const end=find(raw,'family-door:normal-touch-round-trip');
  for(const k of ['continuedAtSavedPosition','directionsActDidNotMove','reenteredLivingRoomByHeldTouch','leftAgain'])assert.equal(end[k],true,k);
  assert.equal(end.scene,'scene-neighborhood');assert.equal(raw.persisted?.scene,'scene-neighborhood');
  for(const name of shots){
    const b=checked[name];
    assert.ok(b.length>128&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&
      b.toString('ascii',12,16)==='IHDR'&&b.readUInt32BE(16)===390&&b.readUInt32BE(20)===844,'Invalid viewport screenshot: '+name);
    assert.ok(find(raw,'evidence:'+name.slice(0,-4))?.screenshot?.endsWith('/'+name),'No matching observation for screenshot '+name);
  }
  return '## Independent verifier: PASS\n\nRun '+ids.run+' attempt '+ids.attempt+
    ' · '+raw.steps.length+' observed checks · '+shots.length+' matched screenshots · Continue gap '+continued.gap.toFixed(2)+' m.\n\n'+
    'Compiled archive checksum verified. This is not physical-device or Android OS evidence.\n';
}
async function main(){
  const [cmd,dir,buildDir]=process.argv.slice(2), ids=identity(process.env);
  let report;
  if(cmd==='origin'){await save(join(dir,'origin.json'),ids);return;}
  if(cmd==='make')report=await make(dir,ids,process.env.LIVE_GAME_OUTCOME);
  else if(cmd==='verify'){
    try{report=await verify(dir,buildDir,ids,process.env.LIVE_UPSTREAM);}
    catch(error){
      if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,
        '## Independent verifier: BLOCKED\n\nSame-run evidence did not meet the fixed proof policy. See the verifier log.\n');
      throw error;
    }
  }else throw new Error('Expected fixed evidence stage');
  console.log(report);
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,report);
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)await main();
