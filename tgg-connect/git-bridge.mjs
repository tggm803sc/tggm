import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createReadStream} from 'node:fs';
import {spawn} from 'node:child_process';

function run(command,args,cwd){
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{cwd,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';
    child.stdout.on('data',chunk=>stdout+=chunk);
    child.stderr.on('data',chunk=>stderr+=chunk);
    child.on('error',reject);
    child.on('close',code=>code===0?resolve({stdout:stdout.trim(),stderr:stderr.trim()}):reject(new Error((stderr||stdout||command+' failed').trim())));
  });
}
async function sha256(file){
  const hash=crypto.createHash('sha256');
  for await(const chunk of createReadStream(file))hash.update(chunk);
  return hash.digest('hex');
}
async function verifyBundle(bundle,cwd=null){
  if(cwd)return run('git',['bundle','verify',bundle],cwd);
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-bundle-'));
  try{
    await run('git',['init','--bare',temp],process.cwd());
    return await run('git',['bundle','verify',bundle],temp);
  }finally{await fs.rm(temp,{recursive:true,force:true});}
}
function usage(){
  process.stderr.write('Usage:\n  node tgg-connect/git-bridge.mjs inspect <bundle>\n  node tgg-connect/git-bridge.mjs verify <bundle> <expected-sha256>\n  node tgg-connect/git-bridge.mjs import <bundle> <target-repo> <source-branch> <target-branch> <expected-sha256>\n  node tgg-connect/git-bridge.mjs push <target-repo> <remote> <branch>\n');
  process.exit(2);
}
const [command,...args]=process.argv.slice(2);
if(!command)usage();

if(command==='inspect'||command==='verify'){
  const [bundle,expected]=args;
  if(!bundle||(command==='verify'&&!expected))usage();
  const actual=await sha256(bundle);
  if(command==='verify'&&actual!==String(expected).toLowerCase())throw new Error('bundle_sha256_mismatch: '+actual);
  const refs=await run('git',['bundle','list-heads',bundle],process.cwd());
  await verifyBundle(bundle);
  process.stdout.write(JSON.stringify({ok:true,bundle,sha256:actual,refs:refs.stdout.split('\n').filter(Boolean)},null,2)+'\n');
}else if(command==='import'){
  const [bundle,repo,sourceBranch,targetBranch,expected]=args;
  if(!bundle||!repo||!sourceBranch||!targetBranch||!expected)usage();
  const actual=await sha256(bundle);
  if(actual!==String(expected).toLowerCase())throw new Error('bundle_sha256_mismatch: '+actual);
  await verifyBundle(bundle,repo);
  const advertised=await run('git',['bundle','list-heads',bundle],repo);
  await run('git',['check-ref-format','--branch',sourceBranch],repo);
  await run('git',['check-ref-format','--branch',targetBranch],repo);
  const refLine=advertised.stdout.split('\n').find(line=>line.endsWith('refs/heads/'+sourceBranch));
  if(!refLine)throw new Error('source_branch_not_in_bundle');
  const commit=refLine.split(/\s+/)[0];
  const importRef='refs/tgg-connect/import/'+targetBranch;
  await run('git',['fetch',bundle,'+refs/heads/'+sourceBranch+':'+importRef],repo);
  const current=await run('git',['rev-parse','--verify','refs/heads/'+targetBranch],repo).catch(()=>null);
  if(current){
    await run('git',['merge-base','--is-ancestor',current.stdout,commit],repo);
  }
  await run('git',['update-ref','refs/heads/'+targetBranch,commit,...(current?[current.stdout]:[])],repo);
  process.stdout.write(JSON.stringify({ok:true,repo,source_branch:sourceBranch,target_branch:targetBranch,commit,sha256:actual,fast_forward_only:true,pushed:false},null,2)+'\n');
}else if(command==='push'){
  const [repo,remote,branch]=args;
  if(!repo||!remote||!branch)usage();
  await run('git',['check-ref-format','--branch',branch],repo);
  await run('git',['push',remote,'refs/heads/'+branch+':refs/heads/'+branch],repo);
  process.stdout.write(JSON.stringify({ok:true,repo,remote,branch,pushed:true,force:false},null,2)+'\n');
}else usage();
