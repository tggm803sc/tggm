#!/usr/bin/env node
/** Read-only GitHub integration evidence collector. GitHub Actions token is
 * platform-provided and used only for GET; no user credentials are requested.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {collectWorldPreview,WORLD_PR} from './world-preview.mjs';
import {TRACKS,REPOSITORY,getTrack} from './registry.mjs';
import {buildSnapshot,planTask,renderDashboard} from './bridge.mjs';

function getOutput(argv){
  if(argv.length!==2||argv[0]!=='--out'||!argv[1])
    throw new Error('one_os_output_required');
  return path.resolve(argv[1]);
}
async function readGithub(url){
  if(!url.startsWith('https://api.github.com/repos/'+REPOSITORY+'/'))
    throw new Error('one_os_unapproved_api');
  const token=process.env.GITHUB_TOKEN||'';
  if(!token)throw new Error('one_os_readonly_github_credential_required');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(url,{method:'GET',signal:controller.signal,redirect:'error',
      headers:{Accept:'application/vnd.github+json',
        Authorization:'Bearer '+token,
        'X-GitHub-Api-Version':'2022-11-28',
        'User-Agent':'TGG-ONE-OS-readonly-integration'}});
    if(!response.ok)throw new Error('one_os_github_api_http_'+response.status);
    return await response.json();
  }finally{clearTimeout(timer);}
}
async function trackEvidence(track){
  const prefix='https://api.github.com/repos/'+REPOSITORY+'/';
  const pr=await readGithub(prefix+'pulls/'+track.pr);
  const head=String(pr.head?.sha||'');
  if(!/^[a-f0-9]{40}$/i.test(head))throw new Error('one_os_invalid_pr_head');
  const [runs,contract]=await Promise.all([
    readGithub(prefix+'actions/runs?head_sha='+head+'&event=pull_request&per_page=100'),
    readGithub(prefix+'contents/'+track.contract+'?ref='+head)
  ]);
  return {id:track.id,pr,runs:runs.workflow_runs||[],
    contractPresent:contract.type==='file'&&contract.path===track.contract};
}
const markdown=snapshot=>{
  const rows=[
    '# ONE TGG OS Integration Evidence','',
    'Latest GitHub evidence: '+snapshot.asOf,
    '',
    '| Track | Draft PR | CI passed | CI status | Owner gate |',
    '| --- | ---: | ---: | --- | --- |'
  ];
  for(const t of snapshot.tracks)rows.push('| '+t.name+' | #'+t.pr+' | '+
    t.passed+'/'+t.expected+' | '+t.status+' | '+t.ownerGate.replace(/\|/g,'/')+' |');
  rows.push('','**Totals:** '+snapshot.summary.passed+'/'+snapshot.summary.total+
    ' workflow checks passed, '+snapshot.summary.failed+' failed, '+
    snapshot.summary.pending+' pending.','',
    '**No merges, production services, local relays, hardware tests, PR comments or GitHub dispatch were performed.**',
    '','## Connected evidence and handoff contracts','');
  for(const x of snapshot.handoffs)rows.push('- '+x.from+' → '+x.to+': '+x.kind);
  rows.push('','## TGG World preview','');
  const preview=snapshot.worldPreview;
  rows.push('- Moving Day #'+preview.pr+': '+preview.status+(preview.head?' (`'+preview.head+'`)':'')+'.');
  if(preview.artifactUrl)rows.push('- [Download the exact draft preview]('+preview.artifactUrl+'). Not a public game link.');
  const qa=preview.openingChapterQa;
  rows.push('- Opening Chapter QA: '+(qa?.runUrl?'['+qa.status+']('+qa.runUrl+')':'unavailable')+'.');
  const beta=preview.extendedBeta;
  rows.push('- World Extended Beta: '+(beta?.runUrl?'['+beta.status+']('+beta.runUrl+')':'unavailable')+'.');
  if(beta?.sharedBuild)rows.push('- Keyboard and touch passed on one checksum-verified build.');
  if(beta?.evidenceUrl)rows.push('- [Download Extended Beta evidence]('+beta.evidenceUrl+').');
  rows.push('','## Blockers','');
  for(const t of snapshot.tracks)rows.push('- '+t.name+': '+t.ownerGate);
  return rows.join('\n')+'\n';
};
async function main(){
  if(process.env.GITHUB_REPOSITORY!==REPOSITORY)throw new Error('one_os_wrong_repository');
  const dir=getOutput(process.argv.slice(2));
  const evidence=[];
  for(const track of TRACKS)evidence.push(await trackEvidence(track));
  const snapshot=buildSnapshot(evidence,new Date().toISOString());
  snapshot.worldPreview=await collectWorldPreview(readGithub).catch(()=>({pr:WORLD_PR,status:'unavailable'}));
  const plans=[
    planTask({operation:'status'}),
    planTask({operation:'review-report',prNumber:getTrack('tv').pr}),
    planTask({operation:'fish-inspect',site:'example',path:''}),
    planTask({operation:'connect-status'}),
    planTask({operation:'tv-evidence'})
  ];
  await fs.mkdir(dir,{recursive:true});
  await Promise.all([
    fs.writeFile(path.join(dir,'snapshot.json'),JSON.stringify(snapshot,null,2)+'\n'),
    fs.writeFile(path.join(dir,'dashboard.html'),renderDashboard(snapshot)),
    fs.writeFile(path.join(dir,'handoff-plans.json'),JSON.stringify(plans,null,2)+'\n'),
    fs.writeFile(path.join(dir,'summary.md'),markdown(snapshot))
  ]);
  if(process.env.GITHUB_STEP_SUMMARY)
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,markdown(snapshot));
  process.stdout.write(JSON.stringify(snapshot.summary)+'\n');
  process.stdout.write('World preview evidence '+JSON.stringify(snapshot.worldPreview)+'\n');
  if(snapshot.tracks.some(x=>x.status==='drift'||x.status==='contract-missing'))
    process.exitCode=2;
}
main().catch(error=>{
  process.stderr.write('TGG ONE OS integration blocked: '+
    String(error?.message||'unknown').replace(/(?:ghp_|github_pat_)[A-Za-z0-9_]+/g,'[redacted]').slice(0,150)+'\n');
  process.exitCode=1;
});
