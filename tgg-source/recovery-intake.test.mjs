import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir,devNull} from 'node:os';
import {join} from 'node:path';
// GitHub runners may install LFS system-wide. Use real Git with only
// the test repositories' local config, including the rejection fixture.
process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=devNull;
const {inspectRecovery}=await import('./recovery-intake.mjs');

function git(cwd,...args){
  return execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
}

async function checkout(root,name){
  const cwd=join(root,name);
  await mkdir(cwd);
  git(cwd,'init','--quiet','-b','recovery');
  git(cwd,'config','user.name','Recovery test');
  git(cwd,'config','user.email','recovery@example.invalid');
  return cwd;
}

function commit(cwd){
  git(cwd,'add','--all');
  git(cwd,'commit','--quiet','--allow-empty','-m','Fixture');
  return git(cwd,'rev-parse','HEAD');
}

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'tgg-source-recovery-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const source=await checkout(root,'source');
  const canonical=await checkout(root,'canonical');
  await mkdir(join(canonical,'world'));
  await writeFile(join(canonical,'world','road.js'),'canonical road');
  await writeFile(join(canonical,'world','engine.js'),'existing engine');
  return {source,canonical,canonicalCommit:commit(canonical),canonicalPath:'world'};
}

test('inventories standalone changes against a pinned tracked subtree without modifying either workspace',async t=>{
  const input=await fixture(t);
  await writeFile(join(input.source,'road.js'),'recovered road');
  await writeFile(join(input.source,'new file.js'),'new file');
  const sourceCommit=commit(input.source);
  await writeFile(join(input.canonical,'world','road.js'),'new canonical revision');
  const later=commit(input.canonical);
  const result=await inspectRecovery(input);

  assert.equal(result.decision,'REVIEW_REQUIRED');
  assert.deepEqual(result.source,{commit:sourceCommit,branch:'refs/heads/recovery',path:'.'});
  assert.deepEqual(result.paths,{unchanged:0,modified:['road.js'],sourceOnly:['new file.js'],canonicalOnly:['engine.js']});
  assert.equal(git(input.source,'status','--porcelain'),'');
  assert.equal(git(input.canonical,'rev-parse','HEAD'),later);
});

test('identifies identical source and refuses dirty, empty and unknown paths',async t=>{
  const input=await fixture(t);
  commit(input.source);
  assert.equal((await inspectRecovery(input)).decision,'BLOCKED_EMPTY_SOURCE');
  await writeFile(join(input.source,'road.js'),'canonical road');
  await writeFile(join(input.source,'engine.js'),'existing engine');
  commit(input.source);
  assert.equal((await inspectRecovery(input)).decision,'ALREADY_PRESENT');
  assert.equal((await inspectRecovery({...input,canonicalPath:'missing'})).decision,'BLOCKED_UNKNOWN_CANONICAL_PATH');
  await writeFile(join(input.source,'untracked.js'),'unsaved source');
  assert.equal((await inspectRecovery(input)).decision,'BLOCKED_DIRTY_WORKSPACE');
});

test('requires workspace roots, literal tree paths and full commit IDs',async t=>{
  const input=await fixture(t);
  commit(input.source);
  const empty=join(input.source,'empty');
  await mkdir(empty);
  await assert.rejects(inspectRecovery({...input,source:empty}),/workspace/);
  await assert.rejects(inspectRecovery({...input,canonicalPath:'../world'}),/relative/);
  await assert.rejects(inspectRecovery({...input,canonicalCommit:'HEAD'}),/commit SHA/);
});

test('refuses workspaces with configured content filters before checking status',async t=>{
  const input=await fixture(t);
  commit(input.source);
  git(input.source,'config','filter.sample.clean','false');
  await assert.rejects(inspectRecovery(input),/content filters/);
});
