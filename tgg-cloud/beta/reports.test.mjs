import assert from 'node:assert/strict';
import test from 'node:test';
import {generateKeyPairSync} from 'node:crypto';
import {BETA_REPORT_SCHEMA,normalizeBetaReport,sealBetaReport,verifyBetaReport,digestBetaReport} from './reports.mjs';
import {issueDraft,publishReviewedProjectsReport} from './report-cli.mjs';
import {createPlaytestRecorder,PLAYTEST_ACTIONS} from '../../world/src/world/game/playtest-recorder.js';
import {BETA_REPORT_ACTIONS} from './reports.mjs';

const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const sample=()=>({schema:BETA_REPORT_SCHEMA,report:{
  id:'test-42',createdAt:'2026-12-18T08:28:10.000Z',build:'654650d',scene:'scene-neighborhood',
  title:'Private tester title',notes:'Do not include these notes in a public draft: a@example.test',
  device:{profile:'mobile-low',width:390,height:844,input:'gamepad'},
  metrics:{fps:42,minFps:27,heapBytes:null,durationMs:6250},
  inputs:[{tMs:110,action:'move-left',phase:'start'},{tMs:510,action:'move-left',phase:'end'}],
  screenshots:[{mime:'image/png',data:'iVBORw0KGgo='}],audio:null,
},signature:null});
const signed=()=>sealBetaReport(sample(),{privateKey,keyId:'test-key'});

test('trusted Ed25519 signs exact canonical payload; rejects changed data, key IDs and foreign keys',()=>{
  const e=signed();
  assert.equal(verifyBetaReport(e,publicKey,'test-key'),true);
  assert.equal(verifyBetaReport(e,generateKeyPairSync('ed25519').publicKey),false);
  assert.equal(verifyBetaReport({...e,report:{...e.report,notes:'edited'}},publicKey),false);
  assert.equal(verifyBetaReport({...e,signature:{...e.signature,keyId:'different'}},publicKey),false);
  assert.equal(verifyBetaReport({...e,report:{...e.report,payload:'unknown'}},publicKey),false);
  assert.throws(()=>sealBetaReport(e,{privateKey,keyId:'test-key'}),/already signed/);
  assert.match(digestBetaReport(e),/^[0-9a-f]{64}$/);
});

test('bounded report rejects raw inputs, attachment lookalikes and unknown fields',()=>{
  const e=sample();
  for(const bad of [
    {...e.report,inputs:[{tMs:2,action:'password-A',phase:'start'}]},
    {...e.report,inputs:Array(301).fill(e.report.inputs[0])},
    {...e.report,inputs:[...e.report.inputs,e.report.inputs[0]]},
    {...e.report,screenshots:[{mime:'image/png',data:'PHN2Zz4='}]},
    {...e.report,audio:{mime:'text/html',data:'YQ=='}},
    {...e.report,device:{...e.report.device,rawGamepadName:'controller'}},
    {...e.report,scene:'http://example.net/?private=1'},
  ])assert.throws(()=>normalizeBetaReport({...e,report:bad}),/Invalid|cap/);
  assert.equal(normalizeBetaReport(e).report.screenshots.length,1);
});

test('local issue draft contains safe metadata only; a Projects upload needs signature and explicit consent',async()=>{
  const e=signed(),md=issueDraft(e);
  assert.match(md,/scene-neighborhood/);
  assert.doesNotMatch(md,/tester title|example\.test|iVBOR/);
  const base={origin:'http://127.0.0.1:10020',projectId:'tgg-world',token:'test-token',publicKey,keyId:'test-key'};
  let calls=0;
  const request=async(url,options)=>{
    calls++;
    assert.equal(url.href,'http://127.0.0.1:10020/v1/assets');
    assert.equal(options.headers.Authorization,'Bearer test-token');
    assert.equal(options.redirect,'error');
    const data=JSON.parse(options.body);
    assert.equal(data.project_id,'tgg-world');
    assert.equal(data.metadata.sha256,digestBetaReport(e));
    assert.deepEqual(data.metadata.signature,e.signature);
    assert.doesNotMatch(options.body,/Private tester|example\.test|iVBOR|move-left/);
    assert.doesNotMatch(data.title,/Private tester/);
    return new Response(JSON.stringify({ok:true,asset:{id:'fake-asset'}}),{status:201});
  };
  await assert.rejects(publishReviewedProjectsReport(e,{...base,request}),/confirmation/);
  await assert.rejects(publishReviewedProjectsReport(sample(),{...base,confirm:true,request}),/trusted signature/);
  await assert.rejects(publishReviewedProjectsReport(e,{...base,origin:'https://attacker.example/',confirm:true,request}),/loopback/);
  assert.equal(calls,0);
  assert.deepEqual(await publishReviewedProjectsReport(e,{...base,confirm:true,request}),{assetId:'fake-asset',digest:digestBetaReport(e)});
  assert.equal(calls,1);
});

test('the real World model exports the same v1 action vocabulary and seals without conversion',()=>{
  assert.deepEqual([...PLAYTEST_ACTIONS].sort(),[...BETA_REPORT_ACTIONS].sort());
  let now=0;
  const model=createPlaytestRecorder({now:()=>now,date:()=>sample().report.createdAt,id:()=>sample().report.id});
  model.start({build:'654650d',scene:'scene-neighborhood',profile:'mobile-low',width:1280,height:720});
  model.key({code:'KeyW'},'foot',true);
  model.pad(['interact']);
  model.sample(50,()=>12345);
  now=1200;
  model.stop();
  model.feedback('Fixture title','Fixture notes');
  const e=model.envelope();
  const result=sealBetaReport(e,{privateKey,keyId:'test-key'});
  assert.equal(verifyBetaReport(result,publicKey),true);
  assert.equal(result.report.metrics.durationMs,1200);
  assert.equal(result.report.metrics.heapBytes,12345);
});
