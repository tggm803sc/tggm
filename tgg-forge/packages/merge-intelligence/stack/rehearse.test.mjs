import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { exactStack, rehearse } from './rehearse.mjs';

function snapshot(base,lower,upper) {
  const layer=(number,head,headSha,from,baseSha)=>({number,headRepo:'tggm803sc/tggm',baseRepo:'tggm803sc/tggm',
    head,base:from,headSha,baseSha,draft:true,state:'open',requiredChecks:[],checks:[],review:{state:'unknown'}});
  return { schema:'tgg.pr-stack.v1',repository:'tggm803sc/tggm',trunk:{branch:'main',sha:base},
    layers:[layer(202,'upper',upper,'lower',lower),layer(201,'lower',lower,'main',base)] };
}

test('uses #753 stack ordering and rejects excluded work',()=>{
  const snap=snapshot('a'.repeat(40),'b'.repeat(40),'c'.repeat(40));
  assert.deepEqual(exactStack(snap).map(x=>x.number),[201,202]);
  snap.layers[0].number=720;
  assert.throws(()=>exactStack(snap),/Excluded/);
});

test('rejects a stale base recorded in the stack input',()=>{
  const snap=snapshot('a'.repeat(40),'b'.repeat(40),'c'.repeat(40));
  snap.layers[0].baseSha='d'.repeat(40);
  assert.throws(()=>exactStack(snap),/stale base/);
});

function fixture(t, conflict) {
  const repo=mkdtempSync(join(tmpdir(),'tgg-merger-test-'));
  t.after(()=>rmSync(repo,{recursive:true,force:true}));
  const g=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
  g('init','-q','-b','main');g('config','user.name','TGG Fixture');g('config','user.email','fixture@tgg.invalid');
  writeFileSync(join(repo,'common.txt'),'base\n');
  g('add','.');g('commit','-qm','base');
  const base=g('rev-parse','HEAD');
  g('checkout','-qb','lower');
  writeFileSync(join(repo,conflict?'common.txt':'lower.txt'),'lower\n');
  g('add','.');g('commit','-qm','lower');
  const lower=g('rev-parse','HEAD');
  g('checkout','-qb','upper',base);
  writeFileSync(join(repo,conflict?'common.txt':'upper.txt'),'upper\n');
  g('add','.');g('commit','-qm','upper');
  const upper=g('rev-parse','HEAD');
  return {repo,g,snap:snapshot(base,lower,upper)};
}
test('two compatible changes rehearse through the CLI without mutating source refs',t=>{
  const {repo,g,snap}=fixture(t,false);
  const before=g('show-ref','--heads');
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('./rehearse.mjs',import.meta.url)),repo],
    {input:JSON.stringify(snap),encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  const p=JSON.parse(r.stdout);
  assert.equal(p.status,'clean');
  assert.match(p.resultTree,/^[a-f0-9]{40}$/);
  assert.deepEqual(p.layers.map(x=>x.number),[201,202]);
  assert.equal(p.approval,false);assert.equal(p.release,false);
  assert.equal(g('show-ref','--heads'),before);
  assert.equal(g('status','--porcelain'),'');
});
test('conflict identifies the second layer, without mutating the source',t=>{
  const {repo,g,snap}=fixture(t,true);
  const before=g('show-ref','--heads');
  const p=rehearse(repo,snap);
  assert.equal(p.status,'conflict');assert.equal(p.failedLayer,202);
  assert.ok(p.conflicts.includes('common.txt'));
  assert.equal(g('show-ref','--heads'),before);
});
test('observed head movement invalidates the supplied snapshot',t=>{
  const {repo,g,snap}=fixture(t,false);
  g('branch','-f','lower','main');
  const p=rehearse(repo,snap);
  assert.equal(p.status,'stale_refs');assert.deepEqual(p.changed,['lower']);
  assert.equal(p.resultTree,null);
});
