import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectStack } from './report.mjs';

const SHA=/^[a-f0-9]{40}$/;
const MAX_INPUT=256*1024;
const trustedNames=new Set(['tggm803sc/tggm','tggm803sc/tgg-ai-studio','tggm803sc/tgg-os']);
function git(cwd,...args) {
  const env=Object.fromEntries(['PATH','Path','SystemRoot','SYSTEMROOT','TEMP','TMP','TMPDIR']
    .filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
  Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
    GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'file',
    GIT_AUTHOR_NAME:'TGG Merger Rehearsal',GIT_AUTHOR_EMAIL:'rehearsal@tgg.invalid',
    GIT_COMMITTER_NAME:'TGG Merger Rehearsal',GIT_COMMITTER_EMAIL:'rehearsal@tgg.invalid',
    GIT_AUTHOR_DATE:'2000-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2000-01-01T00:00:00Z'});
  const value=spawnSync('git',['-c','core.hooksPath='+env.GIT_CONFIG_GLOBAL,
    '-c','commit.gpgSign=false','-C',cwd,...args],{encoding:'utf8',timeout:15000,maxBuffer:512*1024,env});
  if (value.error) throw new Error('Git unavailable or rehearsal execution bound exceeded.');
  return value;
}

export function exactStack(snapshot) {
  const inspected=inspectStack(snapshot);
  if (!trustedNames.has(inspected.repository) || inspected.layers.length!==2) {
    throw new Error('Pilot accepts two layers from a supported TGG repository.');
  }
  for (const row of inspected.layers) {
    if (row.number===720 || row.reportedBaseSha!==row.expectedBaseSha) {
      throw new Error('Excluded pull request or stale base in snapshot.');
    }
  }
  return inspected.layers.map(({number,head,headSha,expectedBaseSha})=>({number,head,headSha,expectedBaseSha}));
}
const resolveHead=(cwd,name)=>{
  const r=git(cwd,'rev-parse','--verify','refs/heads/'+name+'^{commit}');
  return r.status===0 && SHA.test(r.stdout.trim()) ? r.stdout.trim() : null;
};

export function rehearse(source,snapshot) {
  const layers=exactStack(snapshot);
  if (typeof source!=='string' || !isAbsolute(source)) throw new Error('Use an absolute local repository path.');
  const repo=realpathSync(source);
  const refs=[{name:snapshot.trunk.branch,expected:snapshot.trunk.sha},
    ...layers.map(layer=>({name:layer.head,expected:layer.headSha}))];
  const matches=()=>refs.filter(ref=>resolveHead(repo,ref.name)!==ref.expected).map(ref=>ref.name);
  const receipt={schema:'tgg.merge-rehearsal.receipt.v1',repository:snapshot.repository,base:snapshot.trunk.sha,
    layers:[], resultTree:null, approval:false, release:false, scope:'disposable local Git object proof'};
  let changed=matches();
  if (changed.length) return {...receipt,status:'stale_refs',changed};
  const temp=mkdtempSync(join(tmpdir(),'tgg-merger-'));
  try {
    const stage=join(temp,'repo');
    const clone=git(temp,'clone','--shared','--no-checkout','--quiet','--',repo,stage);
    if (clone.status!==0) throw new Error('Unable to create disposable clone.');
    changed=matches();
    if (changed.length) return {...receipt,status:'stale_refs',changed};
    let cursor=snapshot.trunk.sha;
    for (const layer of layers) {
      const merged=git(stage,'merge-tree','--write-tree','--name-only','-z',cursor,layer.headSha);
      if (merged.status===1) {
        const fields=merged.stdout.split('\0').slice(1);
        const end=fields.indexOf('');
        const conflicts=(end===-1?fields:fields.slice(0,end)).filter(p=>p.length>0).slice(0,50);
        return {...receipt,status:'conflict',resultTree:null,failedLayer:layer.number,conflicts};
      }
      const tree=merged.stdout.split('\0')[0].trim();
      if (merged.status!==0 || !SHA.test(tree)) {
        return {...receipt,status:'rehearsal_blocked',resultTree:null,failedLayer:layer.number};
      }
      // commit-tree writes only objects, never refs. Use a fixed identity for reproducible receipts.
      const commit=git(stage,'commit-tree',tree,'-p',cursor,'-p',layer.headSha,
        '-m','TGG disposable rehearsal layer '+layer.number);
      if (commit.status!==0 || !SHA.test(commit.stdout.trim())) {
        return {...receipt,status:'rehearsal_blocked',resultTree:null,failedLayer:layer.number};
      }
      cursor=commit.stdout.trim();
      receipt.layers.push({...layer,tree,rehearsalCommit:cursor});
      receipt.resultTree=tree;
    }
    changed=matches();
    return changed.length ? {...receipt,status:'stale_refs',resultTree:null,changed} : {...receipt,status:'clean'};
  } finally { rmSync(temp,{recursive:true,force:true}); }
}

async function main() {
  if (process.argv.length!==3) throw new Error('Provide one local repository path.');
  let size=0;const parts=[];
  for await (const chunk of process.stdin) {
    size+=chunk.length;
    if (size>MAX_INPUT) throw new Error('Snapshot too large.');
    parts.push(chunk);
  }
  const result=rehearse(process.argv[2],JSON.parse(Buffer.concat(parts).toString('utf8')));
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
  if (result.status!=='clean') process.exitCode=2;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  main().catch(()=>{process.stderr.write('INVALID_OR_UNAVAILABLE_TGG_REHEARSAL\n');process.exitCode=1;});
}
