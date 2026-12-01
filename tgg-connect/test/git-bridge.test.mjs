import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const CLI=path.join(ROOT,'git-bridge.mjs');
function run(command,args,cwd){
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{cwd,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';
    child.stdout.on('data',chunk=>stdout+=chunk);
    child.stderr.on('data',chunk=>stderr+=chunk);
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(stdout.trim()):reject(new Error((stderr||stdout||command+' failed').trim())));
  });
}
async function git(cwd,...args){return run('git',args,cwd);}
async function cli(...args){return run(process.execPath,[CLI,...args],ROOT);}

test('TGG CONNECT Git bridge verifies, fast-forward imports and explicitly pushes bundles',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-git-'));
  try{
    const source=path.join(temp,'source');
    const target=path.join(temp,'target');
    const remote=path.join(temp,'remote.git');
    await fs.mkdir(source);await fs.mkdir(target);
    await git(source,'init','-b','source');
    await git(source,'config','user.name','TGG Test');
    await git(source,'config','user.email','tgg-test@example.invalid');
    await fs.writeFile(path.join(source,'story.txt'),'TGG bundle bridge test\n');
    await git(source,'add','story.txt');await git(source,'commit','-m','source story');
    const sourceSha=await git(source,'rev-parse','HEAD');
    const bundle=path.join(temp,'source.bundle');
    await git(source,'bundle','create',bundle,'--all');

    const verified=JSON.parse(await cli('verify',bundle,(await (async()=>{
      const {createHash}=await import('node:crypto');
      return createHash('sha256').update(await fs.readFile(bundle)).digest('hex');
    })())));
    assert.equal(verified.ok,true);
    assert.ok(verified.refs.some(line=>line.endsWith('refs/heads/source')));

    await git(target,'init','-b','main');
    await git(target,'config','user.name','TGG Test');
    await git(target,'config','user.email','tgg-test@example.invalid');
    await fs.writeFile(path.join(target,'base.txt'),'independent target base\n');
    await git(target,'add','base.txt');await git(target,'commit','-m','target base');
    await git(target,'init','--bare',remote).catch(()=>{});
    await git(target,'remote','add','origin',remote);

    await cli('import',bundle,target,'source','source-imported',verified.sha256);
    assert.equal(await git(target,'rev-parse','refs/heads/source-imported'),sourceSha);
    await cli('push',target,'origin','source-imported');
    assert.equal(await git(remote,'rev-parse','refs/heads/source-imported'),sourceSha);

    await git(target,'branch','conflict');
    const before=await git(target,'rev-parse','refs/heads/conflict');
    await assert.rejects(()=>cli('import',bundle,target,'source','conflict',verified.sha256));
    assert.equal(await git(target,'rev-parse','refs/heads/conflict'),before);
  }finally{
    await fs.rm(temp,{recursive:true,force:true});
  }
});
