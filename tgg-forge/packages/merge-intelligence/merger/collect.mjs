import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {pins} from './report.mjs';

const out=process.argv[2];
if(!out) throw new Error('Supply the evidence directory.');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:1024*1024}).trim();
const head=git('rev-parse','HEAD'), pinMap=pins.pins, trunk=pinMap.trunk.sha;
const live={};
const requested=Object.entries({...pinMap,combined:{branch:pins.candidateBranch}});
const remote=Object.fromEntries(git('ls-remote','--heads','origin',...requested.map(([,p])=>'refs/heads/'+p.branch))
  .split('\n').filter(Boolean).map(l=>l.split(/\s+/).reverse()));
for(const [name,p] of requested) live[name]=remote['refs/heads/'+p.branch]??null;
const inputs=Object.fromEntries(Object.entries(pinMap).map(([n,p])=>[n,p.sha]));
let ancestry=true,conflicts=false,exactBlobs=true;
const allChanged=new Set(), expected=new Set(Object.keys(pins.importedBlobs));
try{
  for(const role of ['stack','seat','sign']){
    const sha=pinMap[role].sha;
    if(git('merge-base',trunk,sha)!==trunk) ancestry=false;
    const owned=git('diff','--name-only',trunk,sha).split('\n').filter(Boolean);
    for(const path of owned){
      if(allChanged.has(path)) conflicts=true;
      allChanged.add(path);
      if(path.startsWith('.github/workflows/')) continue; // never import candidate workflows
      if(!expected.has(path)||git('rev-parse',sha+':'+path)!==pins.importedBlobs[path]) exactBlobs=false;
    }
  }
  if(git('rev-parse',head+'^')!==trunk) ancestry=false;
  for(const path of expected) if(!allChanged.has(path)||git('rev-parse',head+':'+path)!==pins.importedBlobs[path]) exactBlobs=false;
  for(const path of git('diff','--name-only',trunk,head).split('\n').filter(Boolean))
    if(!expected.has(path)&&!path.startsWith('tgg-forge/packages/merge-intelligence/merger/')&&path!=='.github/workflows/tgg-forge-merger-exact.yml')exactBlobs=false;
}catch{ancestry=false;conflicts=null;exactBlobs=false;}

const components={};
for(const key of ['stack','seat','sign']){
  const p=pinMap[key];
  const observed={baseSha:trunk,checks:[]};
  try{
    const response=await fetch('https://api.github.com/repos/'+pins.repository+'/actions/runs/'+p.check.run,{
      headers:{Accept:'application/vnd.github+json',...(process.env.GITHUB_TOKEN?{Authorization:'Bearer '+process.env.GITHUB_TOKEN}:{})},
      signal:AbortSignal.timeout(15000)});
    if(response.ok){
      const row=await response.json();
      if(row.id===p.check.run&&row.name===p.check.name&&row.head_sha===p.sha&&row.event==='pull_request'){
        const status=row.status!=='completed'?'pending':row.conclusion==='success'?'pass':
          ['skipped','cancelled','neutral'].includes(row.conclusion)?row.conclusion:'fail';
        observed.checks.push({name:row.name,headSha:row.head_sha,baseSha:trunk,status,run:row.id});
      }
    }
  }catch{} // Missing exact source evidence fails closed in the report.
  components[key]=observed;
}
const readMarker=name=>{
  try{
    const o=JSON.parse(readFileSync(join(out,name+'.json'),'utf8'));
    if(o.status==='pass'&&o.headSha===head&&o.name===name)
      return {name,status:'pass',headSha:head,baseSha:trunk};
  }catch{}
  return null;
};
console.log(JSON.stringify({schema:'tgg.merger.snapshot.v1',repository:pins.repository,observedAt:new Date().toISOString(),
  live,components,combination:{headSha:head,inputs,ancestry,conflicts,exactBlobs,checks:pins.combinedChecks.map(readMarker).filter(Boolean)}},null,2));
