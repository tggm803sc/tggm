import {REPOSITORY,TRACKS,SAFE_OPERATIONS,getTrack} from './registry.mjs';

const SHA=/^[a-f0-9]{40}$/i;
const ISSUE=/^[1-9][0-9]{0,7}$/;
const APPROVED_SITES=Object.freeze(['tgg-world','tgg-github','mdn','wikipedia','example']);
const LANES=Object.freeze(['scout','forge','parallel','cloud']);
const SAFE_PATH=/^[A-Za-z0-9._/-]{0,180}$/;

function assertKeys(input,keys){
  if(!input||typeof input!=='object'||Array.isArray(input)||
     Object.keys(input).some(k=>!keys.includes(k)))throw new Error('one_os_invalid_request');
}
function safeRelative(value){
  if(typeof value!=='string'||!SAFE_PATH.test(value)||value.startsWith('/')||
    value.includes('//')||value.split('/').some(x=>x==='.'||x==='..'))
    throw new Error('one_os_unsafe_site_path');
  return value;
}
function normalizedRun(run){
  return {name:String(run.name||''),id:Number(run.id)||0,status:String(run.status||''),
    conclusion:run.conclusion===null?null:String(run.conclusion||''),
    head_sha:String(run.head_sha||''),head_branch:String(run.head_branch||''),
    event:String(run.event||''),url:typeof run.html_url==='string'&&
      /^https:\/\/github\.com\/tggm803sc\/tggm\/actions\/runs\/[0-9]+$/.test(run.html_url)
      ?run.html_url:null};
}
/** One PR's current SHA, never old workflow runs or another branch's green runs. */
export function evaluateTrack(track,pr,runs,contractPresent){
  if(!track||!pr||!Array.isArray(runs))throw new Error('one_os_invalid_evidence');
  const head=String(pr.head?.sha||'');
  const branch=String(pr.head?.ref||'');
  const base=String(pr.base?.ref||'');
  const mismatch=pr.number!==track.pr||!SHA.test(head)||
    (track.expectedHead&&head!==track.expectedHead)||
    branch!==track.branch||base!==track.base||pr.draft!==true||
    pr.merged_at!==null && pr.merged_at!==undefined ||pr.state!=='open';
  if(mismatch)return {id:track.id,pr:track.pr,status:'drift',head:head||null,
    reason:'Pull request is missing, no longer draft, or does not match the expected branch, base or pinned SHA.',
    checks:[],passed:0,pending:track.workflows.length,failed:0,expected:track.workflows.length,
    sourceAvailable:false,ownerGate:track.gate,activated:false};
  const latest=new Map();
  for(const raw of runs){
    const x=normalizedRun(raw);
    if(x.head_sha!==head||x.head_branch!==branch||x.event!=='pull_request')continue;
    const previous=latest.get(x.name);
    if(!previous||x.id>previous.id)latest.set(x.name,x);
  }
  const checks=track.workflows.map(name=>{
    const r=latest.get(name);
    return {name,status:r?.status||'missing',conclusion:r?.conclusion||null,url:r?.url||null};
  });
  const passed=checks.filter(x=>x.status==='completed'&&x.conclusion==='success').length;
  const failed=checks.filter(x=>x.status==='completed'&&x.conclusion!=='success').length;
  const pending=checks.length-passed-failed;
  const status=contractPresent!==true?'contract-missing':
    failed?'failing':pending?'waiting':'ci-green';
  return {id:track.id,pr:track.pr,branch,base,head,
    status,passed,pending,failed,expected:checks.length,checks,
    sourceAvailable:contractPresent===true,
    ownerGate:track.gate,activated:false,
    note:'CI success is not owner authorization, activation, merge, hardware testing or deployed integration.'};
}
export function buildSnapshot(evidence,asOf='unknown'){
  if(!Array.isArray(evidence)||evidence.length!==TRACKS.length)
    throw new Error('one_os_incomplete_evidence');
  const outputs=[];
  for(const track of TRACKS){
    const e=evidence.find(x=>x?.id===track.id);
    if(!e||!e.pr||!Array.isArray(e.runs))throw new Error('one_os_missing_track');
    outputs.push({...evaluateTrack(track,e.pr,e.runs,e.contractPresent),
      name:track.name,owner:track.owner,integration:track.integration,launch:track.launch});
  }
  const total=outputs.reduce((n,x)=>n+x.expected,0);
  const passed=outputs.reduce((n,x)=>n+x.passed,0);
  const failed=outputs.reduce((n,x)=>n+x.failed,0);
  return {schema:'tgg.one-os.integration.v1',repository:REPOSITORY,asOf,
    summary:{total,passed,failed,pending:total-passed-failed,
      ciGreen:outputs.filter(x=>x.status==='ci-green').length,active:0,
      gate:'All activation, merges, CONNECT writes and hardware tests require independent owner/human review.'},
    tracks:outputs,
    handoffs:[
      {from:'review',to:'native',kind:'review finding -> explicitly approved bounded issue recipe'},
      {from:'native',to:'connect',kind:'isolated draft PR -> server-owned workflow evidence -> master approval'},
      {from:'fish',to:'review',kind:'public browser evidence -> review summary'},
      {from:'tv',to:'review',kind:'TV resource telemetry -> lifecycle review; no speculative disposal'}
    ],
    protected:{pullRequests:[522,531,537],production:'untouched-by-this-bridge',
      studio:'Safe Recovery Mode: no local execution'},
    limitation:'This hub connects evidence, governance and typed handoff plans. It cannot execute unmerged workflow_dispatch jobs or connect to a private relay without owner approval and credentials.'};
}
/** A typed queue-like handoff planner. It never sends Actions workflow dispatch. */
export function planTask(request){
  assertKeys(request,['operation','issueNumber','agent','site','path','prNumber']);
  if(!SAFE_OPERATIONS.includes(request.operation))throw new Error('one_os_unsupported_operation');
  let target,route,inputs={};
  if(request.operation==='status'){
    target='connect';route='git-readonly-status';
  }else if(request.operation==='review-report'){
    target='review';route='pull-request-review';
    if(!TRACKS.some(track=>track.pr===request.prNumber))throw new Error('one_os_unapproved_pr');
    inputs={prNumber:request.prNumber};
  }else if(request.operation==='native-preview'){
    target='native';route='workflow_dispatch';
    if(!ISSUE.test(String(request.issueNumber||''))||!LANES.includes(request.agent))
      throw new Error('one_os_invalid_agent_preview');
    inputs={issue_number:String(request.issueNumber),agent:request.agent,create_draft_pr:false};
  }else if(request.operation==='fish-inspect'){
    target='fish';route='workflow_dispatch';
    if(!APPROVED_SITES.includes(request.site))throw new Error('one_os_unapproved_site');
    inputs={site:request.site,mode:'inspect',page_path:safeRelative(request.path||''),compare_path:''};
  }else if(request.operation==='tv-evidence'){
    target='tv';route='existing-actions-artifact';inputs={prNumber:getTrack(target).pr};
  }else if(request.operation==='connect-status'){
    target='connect';route='loopback-health-read';inputs={endpoint:'/health'};
  }
  const track=getTrack(target);
  const workflowFile=route==='workflow_dispatch'?
    target==='native'?'tgg-native-coding-agents.yml':'tgg-fish-cloud-browser.yml':null;
  return Object.freeze({schema:'tgg.one-os.task-plan.v1',
    operation:request.operation,target,pr:track.pr,route,
    workflowFile,inputs,stage:'proposed-read-only',wouldMutate:false,
    dispatchPerformed:false,requiresActivation:route==='workflow_dispatch',
    gate:track.gate,
    restriction:'No writes, merges, deployments, private relay calls, device tests or GitHub Actions dispatch in this planner.'});
}
function escapeHtml(value){
  return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
export function renderDashboard(snapshot){
  if(snapshot?.schema!=='tgg.one-os.integration.v1')throw new Error('one_os_invalid_dashboard_data');
  const preview=snapshot.worldPreview;
  const prefix='https://github.com/'+REPOSITORY;
  const safeArtifact=/^https:\/\/github\.com\/tggm803sc\/tggm\/actions\/runs\/[1-9][0-9]*\/artifacts\/[1-9][0-9]*$/;
  const safeRun=/^https:\/\/github\.com\/tggm803sc\/tggm\/actions\/runs\/[1-9][0-9]*$/;
  const qa=preview?.openingChapterQa;
  const qaStatus=escapeHtml(qa?.status||'unavailable');
  const qaLine=safeRun.test(qa?.runUrl||'')?'<a href="'+escapeHtml(qa.runUrl)+'">'+qaStatus+'</a>':qaStatus;
  const beta=preview?.extendedBeta;
  const betaStatus=escapeHtml(beta?.status||'unavailable');
  const betaLine=safeRun.test(beta?.runUrl||'')?'<a href="'+escapeHtml(beta.runUrl)+'">'+betaStatus+'</a>':betaStatus;
  const betaEvidence=safeArtifact.test(beta?.evidenceUrl||'')?'<p><a href="'+escapeHtml(beta.evidenceUrl)+
    '">Download Extended Beta evidence</a></p>':'';
  const previewCard=preview?'<article><h2>TGG World · Moving Day preview</h2>'+
    '<p class="status">'+escapeHtml(preview.status)+'</p>'+
    '<p class="small">PR head: '+escapeHtml(preview.head||'unavailable')+'</p>'+
    (Number.isSafeInteger(preview.pr)?'<p><a href="'+prefix+'/pull/'+preview.pr+'">Open draft PR #'+preview.pr+'</a></p>':'')+
    '<p>Opening Chapter QA: '+qaLine+'</p>'+
    '<p>World Extended Beta: '+betaLine+'</p>'+
    (beta?.sharedBuild?'<p>Keyboard and touch passed on one checksum-verified build.</p>':'')+betaEvidence+
    (safeArtifact.test(preview.artifactUrl||'')?'<p><a href="'+escapeHtml(preview.artifactUrl)+
      '">Download exact draft build</a></p>':'')+
    '<p>This is a draft build. Gameplay checks and publication approval are separate.</p></article>':'';
  const cards=snapshot.tracks.map(t=>{
    const url='https://github.com/'+REPOSITORY+'/pull/'+t.pr;
    const color=t.status==='ci-green'?'#116b4c':t.status==='failing'?'#b42318':'#946200';
    return '<article><h2>'+escapeHtml(t.name)+'</h2>'+
      '<p class="status" style="color:'+color+'">'+escapeHtml(t.status)+'</p>'+
      '<p>'+t.passed+'/'+t.expected+' CI checks passed · '+t.pending+' pending · '+t.failed+' failed</p>'+
      '<p class="small">Head: '+escapeHtml(t.head||'unavailable')+'</p>'+
      '<p><strong>Activation gate:</strong> '+escapeHtml(t.ownerGate)+'</p>'+
      '<a href="'+url+'">Open draft PR #'+t.pr+'</a></article>';
  }).join('\n');
  return '<!doctype html><html lang="en"><head><meta charset="UTF-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">'+
    '<title>ONE TGG OS · Integration</title>'+
    '<style>body{font:16px system-ui,sans-serif;background:#0c1420;color:#f1f5f9;margin:0 auto;max-width:1050px;padding:32px}'+
    'h1{font-size:32px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px}'+
    'article{border:1px solid #405064;border-radius:12px;padding:20px;background:#172235}h2{margin-top:0;font-size:19px}'+
    'a{color:#9cc8ff}.small{font:12px ui-monospace,monospace;overflow-wrap:anywhere}'+
    '.status{text-transform:uppercase;font-weight:700}footer{padding-top:20px}</style></head><body>'+
    '<header><h1>ONE TGG OS · Integration Hub</h1><p>Read-only GitHub evidence · '+escapeHtml(snapshot.asOf)+'</p>'+
    '<p>'+snapshot.summary.passed+'/'+snapshot.summary.total+' CI checks passed, '+
    snapshot.summary.pending+' pending, '+snapshot.summary.failed+' failed. <strong>No services activated.</strong></p></header>'+
    '<main>'+previewCard+cards+'</main><footer><p>Protected: PRs #522, #531, #537; main, live saves, and The-Studio.</p>'+
    '<p>Each PR requires separate owner authorization. CI green does not authorize merging or deployment.</p></footer>'+
    '</body></html>\n';
}
