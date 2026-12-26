import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readinessBudgets, matrixExitCode, SWIFTSHADER_ARGS, capturePlaytestEvidence } from '../scripts/lib/playtest-execution.mjs';
test('explicit ANGLE SwiftShader flags preserve software WebGL',()=>{
  for (const flag of ['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader'])
    assert.ok(SWIFTSHADER_ARGS.includes(flag));
  assert.equal(new Set(SWIFTSHADER_ARGS).size,SWIFTSHADER_ARGS.length);
});
test('readiness and movement get bounded CPU-only budgets, respecting caller timeout',()=>{
  assert.deepEqual(readinessBudgets(90000),{frames:60000,movement:45000,evidence:60000});
  assert.deepEqual(readinessBudgets(1000),{frames:1000,movement:1000,evidence:1000});
  assert.deepEqual(readinessBudgets(180000),{frames:60000,movement:45000,evidence:60000});
  for (const bad of [NaN,999,180001,1000.5]) assert.throws(()=>readinessBudgets(bad),RangeError);
});
test('mandatory evidence honors the bounded CPU budget and propagates capture failure',async()=>{
  const calls=[];
  const page={screenshot:async options=>{calls.push(options);return 'pixels';}};
  assert.equal(await capturePlaytestEvidence(page,'tv-1080p-house.png',90000),'pixels');
  await capturePlaytestEvidence(page,'short.png',1000);
  assert.deepEqual(calls,[
    {path:'tv-1080p-house.png',animations:'disabled',timeout:60000},
    {path:'short.png',animations:'disabled',timeout:1000},
  ]);
  await assert.rejects(capturePlaytestEvidence({screenshot:async()=>{throw new Error('capture timed out');}},'failed.png',90000),/capture timed out/);
});
test('a full 172-check run fails if even one selected check is unfinished or failed',()=>{
  const profiles=['tv-1080p','desktop-720p','mobile','xbox'];
  const rows=profiles.flatMap(profile=>Array.from({length:43},(_,i)=>({
    profile,id:String(i),tier:i<3?'smoke':'scene-bank',status:'passed'
  })));
  const result=()=>matrixExitCode({rows,profiles,all:true});
  assert.equal(result(),0);
  rows[171].status='untested'; assert.equal(result(),1);
  rows[171].status='failed'; assert.equal(result(),1);
  rows[171].status='passed';
  assert.equal(matrixExitCode({rows,profiles,all:true,setupError:'browser crashed'}),2);
});
test('smoke and single-profile runs exclude only deliberately unselected checks',()=>{
  const rows=[
    {profile:'xbox',tier:'smoke',status:'passed'},
    {profile:'xbox',tier:'scene-bank',status:'untested'},
    {profile:'mobile',tier:'smoke',status:'untested'},
  ];
  const run=all=>matrixExitCode({rows,profiles:['xbox'],all});
  assert.equal(run(false),0);assert.equal(run(true),1);
  rows[0].status='untested';assert.equal(run(false),1);
  assert.equal(matrixExitCode({rows:[],profiles:['xbox'],all:true}),1);
});
