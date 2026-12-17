import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {AGENTS,parseFix,validateFix,applyFix,preparePatch} from './agent.mjs';

const issue=spec=>'Test\n<!-- tgg-fix:v1 '+JSON.stringify(spec)+' -->\n';

test('four distinct agent lanes are registered',()=>{
  assert.deepEqual(Object.keys(AGENTS),['scout','forge','parallel','cloud']);
});
test('issue blocks parse once and fail closed for invalid content',()=>{
  assert.equal(parseFix(issue({kind:'ensure-final-newline',path:'docs/readme.md'})).kind,'ensure-final-newline');
  assert.throws(()=>parseFix('no instructions'),/single_tgg/);
  assert.throws(()=>parseFix(issue({kind:'ensure-final-newline',path:'docs/a.md'})+issue({kind:'ensure-final-newline',path:'docs/b.md'})),/single_tgg/);
  assert.throws(()=>parseFix(issue({kind:'delete-file',path:'docs/a.md'})),/unsupported_fix_kind/);
  assert.throws(()=>parseFix(issue({kind:'ensure-final-newline',path:'docs/a.md',command:'rm -rf'})),/unsupported_fix_field/);
});
test('path ownership rejects traversal, dotfiles, secrets and other workers',()=>{
  for(const file of ['docs/../.github/workflows/evil.yml','docs/.secrets','/etc/passwd','docs\\evil.md','world/src/scene.js'])
    assert.throws(()=>validateFix({kind:'ensure-final-newline',path:file},'scout'));
  assert.throws(()=>validateFix({kind:'ensure-final-newline',path:'tgg-connect/server.mjs'},'parallel'),/path_outside/);
  assert.throws(()=>validateFix({kind:'ensure-final-newline',path:'world/src/scene.js'},'forge'),/path_outside/);
});
test('exact replacement changes only one occurrence',()=>{
  assert.equal(applyFix('alpha beta',{kind:'replace-exact',find:'beta',replace:'gamma'}),'alpha gamma');
  assert.throws(()=>applyFix('x x',{kind:'replace-exact',find:'x',replace:'y'}),/exactly_one/);
  assert.throws(()=>applyFix('abc',{kind:'replace-exact',find:'missing',replace:'x'}),/exactly_one/);
});
test('format fixes remain bounded and require a change',()=>{
  assert.equal(applyFix('one  \ntwo \n',{kind:'trim-trailing-whitespace'}),'one\ntwo\n');
  assert.equal(applyFix('one',{kind:'ensure-final-newline'}),'one\n');
  assert.throws(()=>applyFix('one\n',{kind:'ensure-final-newline'}),/no_change/);
});
test('plan is read-only, apply writes only the owned file',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-native-test-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'docs'));
  const target=path.join(root,'docs','test.md');
  await fs.writeFile(target,'before');
  const body=issue({kind:'replace-exact',path:'docs/test.md',find:'before',replace:'after'});
  assert.equal((await preparePatch({repoRoot:root,agent:'scout',issueBody:body})).applied,false);
  assert.equal(await fs.readFile(target,'utf8'),'before');
  assert.equal((await preparePatch({repoRoot:root,agent:'scout',issueBody:body,write:true})).applied,true);
  assert.equal(await fs.readFile(target,'utf8'),'after');
  const external=path.join(root,'outside.md');
  await fs.writeFile(external,'hello');
  await fs.symlink(external,path.join(root,'docs','link.md'));
  await assert.rejects(preparePatch({repoRoot:root,agent:'scout',issueBody:issue({kind:'ensure-final-newline',path:'docs/link.md'})}),/unsafe_target/);
});
