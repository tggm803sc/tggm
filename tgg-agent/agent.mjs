import http from 'node:http';
import crypto from 'node:crypto';
import {buildProjectLensSnapshot} from '../tgg-intelligence/project-lens.mjs';
import {rankNavigatorPaths} from '../tgg-intelligence/navigator.mjs';
import {analyzeBuildLog} from '../tgg-intelligence/code-doctor.mjs';
import {buildPatchPreview,validatePatchPath} from '../tgg-intelligence/patch-preview.mjs';
import {issuePatchApproval} from '../tgg-intelligence/patch-approval.mjs';
import {applyApprovedPatch as runApprovedPatch} from '../tgg-intelligence/patch-apply.mjs';
import {rollbackApprovedPatch as runPatchRollback} from '../tgg-intelligence/patch-rollback.mjs';

const DEFAULT_SOURCE_URL = 'http://127.0.0.1:10030';
const DEFAULT_PROJECTS_URL = 'http://127.0.0.1:10020';
const DEFAULT_HIGGSFIELD_URL = 'http://127.0.0.1:10040';

const MAX_REQUEST_BODY = 1024 * 1024; // 1 MiB
const DEFAULT_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2;
const RETRY_BACKOFF_MS = 500;

const VALID_REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;
const VALID_BRANCH_NAME = /^[A-Za-z0-9._/-]{1,200}$/;
const VALID_SHA = /^[a-f0-9]{40}$/;
const VALID_JOB_ID = /^tgg-hf-[A-Za-z0-9-]+$/;
const VALID_AGENT_ID = /^[A-Za-z0-9._-]{1,120}$/;
const VALID_PROJECT_ID = /^[A-Za-z0-9._-]{1,120}$/;
const JOB_STATUSES = new Set(['queued', 'running', 'completed', 'failed', 'cancelled']);
const CHECK_STATUSES = new Set(['queued', 'in_progress', 'completed']);
const CHECK_CONCLUSIONS = new Set(['success', 'failure', 'neutral', 'cancelled', 'skipped', 'timed_out', 'action_required']);

function serviceBase(envName, fallback){
  return String(process.env[envName] || fallback).replace(/\/$/,'');
}

function agentId(){
  return String(process.env.TGG_KILON_AGENT_ID || 'kilo-code');
}

/* ---- Validation helpers (exported for tests) ---- */

export function validRepoName(value, label='repo'){
  if(!VALID_REPO_NAME.test(String(value||''))) throw new Error('invalid_'+label);
  return String(value);
}
export function validBranchName(value, label='branch'){
  const branch=String(value||'');
  if(!VALID_BRANCH_NAME.test(branch)||branch.startsWith('/')||branch.endsWith('/')||branch.includes('//')||branch.split('/').some(part=>!part||part==='.'||part==='..'||part.endsWith('.lock'))) throw new Error('invalid_'+label);
  return branch;
}
export function validSha(value, label='sha'){
  if(!VALID_SHA.test(String(value||''))) throw new Error('invalid_'+label);
  return String(value).toLowerCase();
}
export function validJobId(value, label='job_id'){
  if(!VALID_JOB_ID.test(String(value||''))) throw new Error('invalid_'+label);
  return String(value);
}
export function validAgentId(value, label='agent_id'){
  if(!VALID_AGENT_ID.test(String(value||''))) throw new Error('invalid_'+label);
  return String(value);
}
export function validProjectId(value, label='project_id'){
  if(!VALID_PROJECT_ID.test(String(value||''))) throw new Error('invalid_'+label);
  return String(value);
}
export function validJobStatus(value){
  const s=String(value||'');
  if(!JOB_STATUSES.has(s))throw new Error('invalid_job_status');
  return s;
}
export function validCheckStatus(value){
  const s=String(value||'completed');
  if(!CHECK_STATUSES.has(s))throw new Error('invalid_check_status');
  return s;
}
export function validCheckConclusion(value){
  if(value==null)return null;
  const s=String(value);
  if(!CHECK_CONCLUSIONS.has(s))throw new Error('invalid_check_conclusion');
  return s;
}

/*
 * TGG service JSON client. Thin wrapper over fetch with a hard timeout.
 * Never logs request/response bodies (secrets boundary). Returns a
 * normalized {ok, status, code, data} result.
 *
 * `code` is a stable programmatic error code:
 *   service_unreachable — the service could not be contacted (timeout / DNS / refused)
 *   invalid_json        — the service returned non-JSON
 *   http_<status>       — an HTTP error status
 *   ok                  — success
 *
 * Retry policy: idempotent GET requests are retried up to MAX_RETRIES times on
 * service_unreachable. State-changing methods (POST/PATCH/DELETE) are NOT
 * retried automatically, to avoid duplicate job/branch/commit creation.
 */
async function tggFetch(baseUrl, pathname, {method='GET', payload=null, headers={}, timeoutMs=DEFAULT_TIMEOUT_MS, retries=0}={}){
  const idempotent = method === 'GET' || method === 'HEAD';
  let lastError = null;
  const attempts = idempotent ? Math.max(1, Math.min(MAX_RETRIES, retries + 1)) : 1;

  for(let attempt = 0; attempt < attempts; attempt += 1){
    if(attempt > 0){
      await new Promise(resolve => setTimeout(resolve, RETRY_BACKOFF_MS * attempt));
    }
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(), timeoutMs);
    let response;
    try{
      response = await fetch(baseUrl + pathname, {
        method,
        headers: {...(payload === null ? {} : {'content-type':'application/json'}),...headers},
        body: payload === null ? undefined : JSON.stringify(payload),
        signal: controller.signal
      });
    }catch(error){
      clearTimeout(timeout);
      lastError = {code:'service_unreachable', detail:String(error.message||error)};
      continue;
    }finally{
      clearTimeout(timeout);
    }
    let data = {};
    try{
      const text = await response.text();
      data = text ? JSON.parse(text) : {};
    }catch{
      return {ok:false,status:response.status,code:'invalid_json',data:{ok:false,error:'invalid_json',status:response.status}};
    }
    const ok = response.ok && data.ok !== false;
    if(ok)return {ok:true,status:response.status,code:'ok',data};
    return {ok:false,status:response.status,code:'http_'+response.status,data:{ok:false,error:data.error||('HTTP '+response.status),status:response.status}};
  }
  return {ok:false,status:0,code:lastError ? lastError.code : 'service_unreachable',data:{ok:false,error:lastError ? lastError.detail : 'service_unreachable',status:0}};
}

/*
 * Sanitize an error message for inclusion in an HTTP response.
 * Never echo raw exception text that could contain stack paths, tokens or
 * internal details. Returns a safe, generic message plus an optional code.
 */
function safeError(error, code='internal_error'){
  const message = String(error?.message || error || 'internal_error');
  // Strip anything that looks like a secret token or file path leak.
  const safe = message.replace(/[A-Za-z0-9_\-]{32,}/g, '[redacted]').replace(/\/(?:[A-Za-z0-9_.\-]+\/?)+/g, '[path]');
  return {ok:false, code, error: safe.length > 200 ? safe.slice(0,200)+'…' : safe};
}

/*
 * TggAgent — Kilo Code integration layer for the TGG development ecosystem.
 *
 * Builds on top of existing TGG services only:
 *   TGG Source   (code host: repos, branches, commits, check-runs)
 *   TGG Projects (registry, snapshots/checkpoints, assets, events)
 *   TGG Higgsfield (job foundation: queued/running/completed/failed/cancelled)
 *
 * No undocumented Kilo APIs are invented. No existing TGG system is duplicated.
 * Job status is reported honestly: a job is never described as running unless
 * TGG Higgsfield has actually accepted it.
 */
export class TggAgent{
  constructor({agentId=null, sourceUrl=null, projectsUrl=null, higgsfieldUrl=null, patchApprovalSecret=null, projectsInternalToken=null}={}){
    this.agentId = validAgentId(agentId || agentId());
    this.sourceUrl = sourceUrl || serviceBase('TGG_SOURCE_URL', DEFAULT_SOURCE_URL);
    this.projectsUrl = projectsUrl || serviceBase('TGG_PROJECTS_URL', DEFAULT_PROJECTS_URL);
    this.higgsfieldUrl = higgsfieldUrl || serviceBase('TGG_HIGGSFIELD_URL', DEFAULT_HIGGSFIELD_URL);
    this.patchApprovalSecret = patchApprovalSecret ?? String(process.env.TGG_PATCH_APPROVAL_SECRET||'');
    this.projectsInternalToken = projectsInternalToken ?? String(process.env.TGG_PROJECTS_INTERNAL_TOKEN||'');
    this.status = 'idle'; // idle | registering | online | degraded
    this.registeredAt = null;
    this.lastError = null;
    this.healthFailures = 0;
  }

  capabilities(){
    return {
      owner:'TGG',
      agent:'kilo-code',
      agent_id:this.agentId,
      app:'tgg-agent',
      name:'Kilo Code TGG Agent',
      version:'agent-foundation-v2',
      status:this.status,
      integrates_with:['tgg-source','tgg-projects','tgg-higgsfield'],
      capabilities:[
        'agent-registration','agent-health',
        'source-repo','source-branch','source-commit','source-check-run','source-repos',
        'higgsfield-job','higgsfield-job-status','higgsfield-cancel','higgsfield-retry',
        'projects-checkpoint','projects-event','projects-registry','project-lens-read-only','navigator-search-read-only','navigator-fuzzy-paths-read-only','code-doctor-read-only','refactor-patch-preview-read-only','refactor-approval-issue-internal','refactor-branch-only-apply-internal','agent-recovery'
      ],
      job_states:['queued','running','completed','failed','cancelled'],
      honest_job_status:true,
      retry_policy:{idempotent_get_retries:MAX_RETRIES, state_changing_retries:0},
      external_connection_required:'none (uses existing TGG Source/Projects/Higgsfield HTTP APIs)',
      endpoints:{
        health:'/health',
        manifest:'/.well-known/tgg-agent.json',
        status:'/v1/agent/status',
        jobs:'/v1/agent/jobs',
        source:'/v1/agent/source',
        checkpoints:'/v1/agent/checkpoints',
        events:'/v1/agent/events',
        registry:'/v1/agent/registry',
        project_lens:'/v1/agent/visual-intelligence/project-lens',
        navigator_search:'/v1/agent/visual-intelligence/navigator/search',
        navigator_paths:'/v1/agent/visual-intelligence/navigator/paths',
        code_doctor:'/v1/agent/visual-intelligence/code-doctor/analyze',
        refactor_preview:'/v1/agent/visual-intelligence/refactor/preview',
        refactor_approve:'/v1/agent/visual-intelligence/refactor/approve',
        refactor_apply:'/v1/agent/visual-intelligence/refactor/apply',
        refactor_rollback:'/v1/agent/visual-intelligence/refactor/rollback'
      }
    };
  }

  async health(){
    const [source, projects, higgsfield] = await Promise.all([
      tggFetch(this.sourceUrl,'/health',{retries:1}),
      tggFetch(this.projectsUrl,'/health',{retries:1}),
      tggFetch(this.higgsfieldUrl,'/health',{retries:1})
    ]);
    const ok = source.ok && projects.ok && higgsfield.ok;
    if(ok){
      this.status = 'online';
      this.healthFailures = 0;
      this.lastError = null;
    }else{
      this.status = 'degraded';
      this.healthFailures += 1;
      const down = [];
      if(!source.ok)down.push('tgg-source');
      if(!projects.ok)down.push('tgg-projects');
      if(!higgsfield.ok)down.push('tgg-higgsfield');
      this.lastError = {code:'services_degraded', down, checked_at:new Date().toISOString()};
    }
    return {
      ok,
      agent:this.agentId,
      status:this.status,
      health_failures:this.healthFailures,
      last_error:this.lastError,
      services:{
        tgg_source:{url:this.sourceUrl,ok:source.ok,code:source.code,data:source.data},
        tgg_projects:{url:this.projectsUrl,ok:projects.ok,code:projects.code,data:projects.data},
        tgg_higgsfield:{url:this.higgsfieldUrl,ok:higgsfield.ok,code:higgsfield.code,data:higgsfield.data}
      },
      checked_at:new Date().toISOString()
    };
  }

  async getStatus(){
    await this.health();
    return {
      ok: this.status === 'online',
      agent_id: this.agentId,
      agent: 'kilo-code',
      status: this.status,
      registered_at: this.registeredAt,
      last_error: this.lastError,
      health_failures: this.healthFailures,
      integrates_with: ['tgg-source','tgg-projects','tgg-higgsfield'],
      job_states: ['queued','running','completed','failed','cancelled'],
      capabilities: this.capabilities().capabilities,
      checked_at: new Date().toISOString()
    };
  }

  /* Register the Kilo Code agent in TGG Projects as an asset + event. */
  async register({projectId='tgg-kilo', repository='tggm803sc/tggm', branch='kilo/tgg-agent-integration-foundation'}={}){
    validProjectId(projectId);
    validRepoName(repository.split('/').pop(), 'repository');
    validBranchName(branch.split('/').pop(), 'branch');

    this.status = 'registering';
    const health = await this.health();

    const eventPayload = {
      project_id: projectId,
      type: 'kilo-agent-registered',
      source_service: 'tgg-agent',
      source_id: this.agentId,
      repository,
      branch,
      title: 'Kilo Code TGG agent registered',
      status: health.ok ? 'online' : 'degraded',
      metadata: {
        agent_id: this.agentId,
        agent: 'kilo-code',
        integrates_with: ['tgg-source','tgg-projects','tgg-higgsfield'],
        services: health.services,
        capabilities: this.capabilities().capabilities,
        health_failures: this.healthFailures
      }
    };

    const assetPayload = {
      project_id: projectId,
      type: 'kilo-agent',
      source_service: 'tgg-agent',
      source_id: this.agentId,
      title: 'Kilo Code TGG Agent',
      status: health.ok ? 'online' : 'degraded',
      outputs: [],
      metadata: {
        agent_id: this.agentId,
        capabilities: this.capabilities().capabilities,
        health: health.services
      }
    };

    const [created, asset] = await Promise.all([
      tggFetch(this.projectsUrl,'/v1/events',{method:'POST', payload: eventPayload}),
      tggFetch(this.projectsUrl,'/v1/projects/'+encodeURIComponent(projectId)+'/assets',{method:'POST', payload: assetPayload})
    ]);

    const ok = created.ok && asset.ok;
    this.registeredAt = new Date().toISOString();
    this.status = ok ? (health.ok ? 'online' : 'degraded') : 'degraded';
    if(!ok){
      this.lastError = {
        code:'registration_failed',
        event: created.ok ? null : created.data,
        asset: asset.ok ? null : asset.data
      };
    }else{
      this.lastError = null;
    }
    return {
      ok,
      agent_id: this.agentId,
      status: this.status,
      event: created.data,
      asset: asset.data,
      services: health.services,
      last_error: this.lastError
    };
  }

  /* ---- TGG Source (code host) ---- */

  async listSourceRepos(){
    return tggFetch(this.sourceUrl,'/v1/repos',{retries:1});
  }

  async createSourceRepo({repo}){
    validRepoName(repo);
    return tggFetch(this.sourceUrl,'/v1/repos',{method:'POST', payload:{name: repo}});
  }

  async createSourceBranch({repo, branch, from='HEAD'}){
    validRepoName(repo);
    validBranchName(branch);
    return tggFetch(this.sourceUrl,`/v1/repos/${encodeURIComponent(repo)}/branches`,{
      method:'POST', payload:{name: branch, from}
    });
  }

  async createSourceCommit({repo, branch, message, files=[], expectedHead=null}){
    validRepoName(repo);
    validBranchName(branch);
    if(!message || typeof message !== 'string') throw new Error('message_required');
    if(!Array.isArray(files) || files.length === 0) throw new Error('files_required');
    for(const f of files){
      if(!f || !f.path) throw new Error('file_path_required');
    }
    return tggFetch(this.sourceUrl,`/v1/repos/${encodeURIComponent(repo)}/commits`,{
      method:'POST', payload:{branch, message, files, ...(expectedHead?{expected_head:validSha(expectedHead,'expected_head')}: {})}
    });
  }

  async createSourceCheckRun({repo, sha, name='tgg-kilo', status='completed', conclusion='success', summary='Kilo Code agent check', details_url=null}){
    validRepoName(repo);
    validSha(sha);
    validCheckStatus(status);
    validCheckConclusion(conclusion);
    if(name && !/^[A-Za-z0-9._-]{1,120}$/.test(name)) throw new Error('invalid_check_name');
    return tggFetch(this.sourceUrl,`/v1/repos/${encodeURIComponent(repo)}/check-runs`,{
      method:'POST', payload:{sha, name, status, conclusion, summary, details_url}
    });
  }

  /* ---- TGG Higgsfield (job foundation — reused, not duplicated) ---- */

  async createJob({projectId='tgg-kilo', mode='image', preset='tgg-cinematic-world', prompt,
                   sourceRepo='tggm803sc/tggm', sourceBranch=null, sourceSha=null, projectContext=null}={
  }){
    validProjectId(projectId);
    if(!prompt || typeof prompt !== 'string') throw new Error('prompt_required');
    if(sourceSha !== null && sourceSha !== undefined) validSha(sourceSha, 'source_sha');

    const payload = {
      project_id: projectId,
      mode,
      preset,
      prompt,
      source_repo: sourceRepo,
      source_branch: sourceBranch || null,
      source_sha: sourceSha || null,
      project_context: projectContext || {
        canonical_repository: 'tggm803sc/tggm',
        world_project_id: 'tgg-world',
        save_target: 'tgg-projects',
        source_host: 'tgg-source',
        assigned_agent: this.agentId
      }
    };
    const result = await tggFetch(this.higgsfieldUrl,'/v1/jobs',{method:'POST', payload});

    // Honest job status: only report what Higgsfield actually returned. A job is
    // 'queued' upon acceptance; it is never claimed 'running' until Higgsfield's
    // worker (or a status read) transitions it.
    const job = result.data && result.data.job ? result.data.job : null;
    return {
      ok: result.ok,
      status: result.status,
      code: result.code,
      job,
      project_saved: result.data && result.data.project_saved === true,
      error: result.ok ? null : (result.data && result.data.error)
    };
  }

  async getJob(id){
    validJobId(id);
    return tggFetch(this.higgsfieldUrl,'/v1/jobs/'+encodeURIComponent(id),{retries:1});
  }

  async listJobs({status=null, projectId='tgg-kilo'}={}){
    if(projectId) validProjectId(projectId);
    if(status !== null && status !== undefined) validJobStatus(status);
    const qs = new URLSearchParams();
    if(status) qs.set('status', status);
    if(projectId) qs.set('project_id', projectId);
    qs.set('limit','100');
    return tggFetch(this.higgsfieldUrl,'/v1/jobs?'+qs.toString(),{retries:1});
  }

  async cancelJob(id){
    validJobId(id);
    return tggFetch(this.higgsfieldUrl,'/v1/jobs/'+encodeURIComponent(id)+'/cancel',{method:'POST'});
  }

  async retryJob(id){
    validJobId(id);
    return tggFetch(this.higgsfieldUrl,'/v1/jobs/'+encodeURIComponent(id)+'/retry',{method:'POST'});
  }

  /* ---- TGG Projects (checkpoints / events / registry) ---- */

  async createCheckpoint({projectId='tgg-kilo', repository='tggm803sc/tggm', branch=null, sha=null,
                          build=null, release=null, title='Kilo Code checkpoint', notes='',
                          metadata={}}={}){
    validProjectId(projectId);
    if(repository) validRepoName(repository.split('/').pop(), 'repository');
    if(branch !== null && branch !== undefined) validBranchName(branch);
    if(sha !== null && sha !== undefined) validSha(sha, 'sha');
    if(!title || typeof title !== 'string') throw new Error('title_required');
    return tggFetch(this.projectsUrl,'/v1/snapshots',{
      method:'POST',
      payload:{project_id: projectId, repository, branch, sha, build, release,
               status:'saved', title, notes, metadata}
    });
  }

  async recordEvent({projectId='tgg-kilo', type='kilo-agent-event', sourceId=null, repository='tggm803sc/tggm',
                     branch=null, sha=null, title='Kilo Code agent event', status='saved', metadata={}}={
  }){
    validProjectId(projectId);
    if(!type || typeof type !== 'string') throw new Error('type_required');
    if(!title || typeof title !== 'string') throw new Error('title_required');
    if(repository) validRepoName(repository.split('/').pop(), 'repository');
    if(branch !== null && branch !== undefined) validBranchName(branch);
    if(sha !== null && sha !== undefined) validSha(sha, 'sha');
    return tggFetch(this.projectsUrl,'/v1/events',{
      method:'POST',
      payload:{project_id: projectId, type, source_service:'tgg-agent', source_id: sourceId,
               repository, branch, sha, title, status, metadata}
    });
  }

  async getRegistry(){
    return tggFetch(this.projectsUrl,'/v1/projects',{retries:1});
  }

  /* Read-only Navigator search delegates to TGG Source's literal git-grep API. */
  async searchNavigator({repo, query, ref='HEAD', limit=100}={}){
    validRepoName(repo);
    const q=String(query||'').trim();
    if(!q)throw new Error('query_required');
    if(q.length>500)throw new Error('query_too_long');
    const revision=String(ref||'HEAD');
    if(revision.length>200 || /[\\r\\n]/.test(revision))throw new Error('invalid_ref');
    const max=Math.max(1,Math.min(200,Number(limit)||100));
    const params=new URLSearchParams({q,ref:revision,limit:String(max)});
    return tggFetch(this.sourceUrl, '/v1/repos/'+encodeURIComponent(repo)+'/search?'+params.toString(), {retries:1});
  }

  /* Read-only fuzzy path discovery ranks the authoritative TGG Source tree. */
  async searchNavigatorPaths({repo, query, ref='HEAD', limit=50, extensions=[]}={}){
    validRepoName(repo);
    const revision=String(ref||'HEAD');
    if(revision.length>200 || /[\\r\\n]/.test(revision))throw new Error('invalid_ref');
    const params=new URLSearchParams({ref:revision});
    const tree=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(repo)+'/tree?'+params.toString(),{retries:1});
    if(!tree.ok) return tree;
    const results=rankNavigatorPaths(tree.data?.files,query,{limit,extensions});
    return {ok:true,results,ref:revision,source:'tgg-source-tree',mode:'read-only-fuzzy-paths'};
  }

  /* Analyze only caller-supplied logs; no command execution or external provider. */
  analyzeCodeDoctor({log, maxDiagnostics=100}={}){
    return analyzeBuildLog(log,{maxDiagnostics});
  }

  /* Read-only patch preview anchored to the exact current TGG Source branch head. */
  async previewPatch({repo,baseSha,branch=null,files=[]}={}){
    validRepoName(repo);
    validSha(baseSha,'base_sha');
    if(!Array.isArray(files)||files.length===0)throw new Error('files_required');
    const repoResult=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(repo),{retries:1});
    if(!repoResult.ok)return repoResult;
    const repository=repoResult.data?.repository;
    if(!repository)return {ok:false,status:502,code:'invalid_source_repository_response'};
    const targetBranch=String(branch||repository.branch||'main');
    validBranchName(targetBranch);
    const branchResult=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(repo)+'/branches',{retries:1});
    if(!branchResult.ok)return branchResult;
    const branchInfo=(branchResult.data?.branches||[]).find(item=>item.name===targetBranch);
    if(!branchInfo)return {ok:false,status:404,code:'branch_not_found'};
    if(String(branchInfo.sha||'').toLowerCase()!==String(baseSha).toLowerCase()){
      return {ok:false,status:409,code:'stale_base',branch:targetBranch,current_head:branchInfo.sha||null,expected_base:baseSha};
    }
    const baseFiles=Object.create(null);
    for(const item of files){
      const filePath=validatePatchPath(item?.path);
      const params=new URLSearchParams({path:filePath,ref:baseSha});
      const existing=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(repo)+'/file?'+params.toString(),{retries:1});
      if(existing.ok){
        if(item.create===true)throw new Error('create_flag_on_existing_file');
        baseFiles[filePath]=String(existing.data?.file?.content??'');
      }else if(existing.status===404){
        if(item.delete===true)throw new Error('delete_missing_file');
        if(item.create!==true)throw new Error('new_file_requires_create_flag');
      }else return existing;
    }
    const preview=buildPatchPreview({repo,baseSha,files,baseFiles});
    return {...preview,branch:targetBranch,source:'tgg-source-verified-head'};
  }
  async preparePatchApproval({repo,baseSha,baseBranch='main',files=[],approver='tgg-owner-auto-approval'}={}){
    if(!this.patchApprovalSecret||Buffer.byteLength(this.patchApprovalSecret)<32)return {ok:false,status:503,code:'patch_approval_secret_not_configured'};
    const preview=await this.previewPatch({repo,baseSha,branch:baseBranch,files});
    if(!preview.ok)return preview;
    const nonce=crypto.randomUUID();
    const patchBranch='tgg/patch/'+nonce;
    const plan={
      repo,branch:patchBranch,base_sha:String(baseSha).toLowerCase(),
      files:preview.files.map(({path,status,base_hash,proposed_hash})=>({path,status,base_hash,proposed_hash}))
    };
    const approval=issuePatchApproval({plan,approver,secret:this.patchApprovalSecret,nonce});
    return {ok:true,mode:'approval-ready-not-applied',preview,plan,patch_branch:patchBranch,approval};
  }

  async deleteSourcePatchBranch({repo,branch,expectedHead,baseSha,base='main'}={}){
    validRepoName(repo);validBranchName(branch);validSha(expectedHead,'expected_head');validSha(baseSha,'base_sha');validBranchName(base);
    return tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(repo)+'/branches/'+encodeURIComponent(branch),{
      method:'DELETE',payload:{expected_head:expectedHead,base_sha:baseSha,base}
    });
  }

  async rollbackApprovedPatch({repo,baseBranch='main',patchBranch,baseSha,expectedHead,pullNumber}={}){
    if(!this.projectsInternalToken||Buffer.byteLength(this.projectsInternalToken)<32)return {ok:false,status:503,code:'projects_internal_token_not_configured'};
    const adapters={
      getPull:async({repo:sourceRepo,pullNumber:number})=>{
        const result=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(sourceRepo)+'/pulls/'+encodeURIComponent(number),{retries:1});
        if(!result.ok)return result;
        return {ok:true,data:{pull:result.data?.pull||result.data}};
      },
      readBranchHead:async({repo:sourceRepo,branch})=>{
        const result=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(sourceRepo)+'/branches',{retries:1});
        if(!result.ok)return result;
        const found=(result.data?.branches||[]).find(item=>item.name===branch);
        return found?{ok:true,sha:found.sha}:{ok:false,status:404,code:'branch_not_found'};
      },
      closePull:({repo:sourceRepo,pullNumber:number})=>tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(sourceRepo)+'/pulls/'+encodeURIComponent(number),{method:'PATCH',payload:{state:'closed'}}),
      deleteBranch:input=>this.deleteSourcePatchBranch(input),
      recordEvent:input=>this.recordEvent({
        projectId:'tgg-visual-intelligence',type:'patch-rollback',
        sourceId:input.repo+'#pull-'+String(input.pull_number||'none'),
        repository:'tggm803sc/tggm',branch:input.branch,sha:input.expected_head,
        title:'TGG patch rollback · '+input.branch,status:'completed',
        metadata:{base_sha:input.base_sha,pull_number:input.pull_number,reason:input.reason}
      })
    };
    return runPatchRollback({repo,baseBranch,patchBranch,baseSha,expectedHead,pullNumber,adapters});
  }

  async applyApprovedPatch({repo,baseSha,baseBranch='main',files=[],patchBranch,token}={}){
    if(!this.patchApprovalSecret||Buffer.byteLength(this.patchApprovalSecret)<32)return {ok:false,status:503,code:'patch_approval_secret_not_configured'};
    if(!this.projectsInternalToken||Buffer.byteLength(this.projectsInternalToken)<32)return {ok:false,status:503,code:'projects_internal_token_not_configured'};
    const auth={authorization:'Bearer '+this.projectsInternalToken};
    const adapters={
      preview:input=>this.previewPatch(input),
      checkpoint:input=>this.createCheckpoint({
        projectId:'tgg-visual-intelligence',repository:'tggm803sc/tggm',
        branch:input.branch,sha:input.sha,
        title:'Pre-apply patch checkpoint · '+input.approval_nonce,
        notes:'Checkpoint captured before an approval-bound Visual Intelligence patch write.',
        metadata:{patch_branch:input.patch_branch,approval_nonce:input.approval_nonce,patch_digest:input.patch_digest,files:input.files}
      }),
      recordApproval:input=>tggFetch(this.projectsUrl,'/v1/patch-approvals',{method:'POST',payload:input,headers:auth}),
      readBranchHead:async({repo:sourceRepo,branch})=>{
        const result=await tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(sourceRepo)+'/branches',{retries:1});
        if(!result.ok)return result;
        const found=(result.data?.branches||[]).find(item=>item.name===branch);
        return found?{ok:true,sha:found.sha}:{ok:false,status:404,code:'branch_not_found'};
      },
      createBranch:async({repo:sourceRepo,branch,from})=>{
        const result=await this.createSourceBranch({repo:sourceRepo,branch,from});
        if(!result.ok)return result;
        const found=(result.data?.branches||[]).find(item=>item.name===branch);
        return found?{ok:true,sha:found.sha}:{ok:false,status:502,code:'created_patch_branch_not_returned'};
      },
      consumeApproval:input=>tggFetch(this.projectsUrl,'/v1/patch-approvals/'+encodeURIComponent(input.nonce)+'/consume',{method:'POST',payload:{
        repo:input.repo,branch:input.branch,base_sha:input.base_sha,patch_digest:input.patch_digest,transaction_id:input.transaction_id
      },headers:auth}),
      commit:input=>this.createSourceCommit({repo:input.repo,branch:input.branch,message:input.message,files:input.files,expectedHead:input.expectedHead}),
      cleanupBranch:input=>this.deleteSourcePatchBranch(input),
      createPull:input=>tggFetch(this.sourceUrl,'/v1/repos/'+encodeURIComponent(input.repo)+'/pulls',{method:'POST',payload:{
        head:input.head,base:input.base,title:input.title,body:input.body,draft:input.draft
      }})
    };
    return runApprovedPatch({repo,baseBranch,baseSha,files,patchBranch,token,secret:this.patchApprovalSecret,adapters});
  }

  /* Read-only Visual Intelligence Project Lens; reuses existing service APIs. */
  async getProjectLens(){
    const [registry, repositories, health] = await Promise.all([
      this.getRegistry(),
      this.listSourceRepos(),
      this.health()
    ]);
    const healthEvidence = {
      'tgg-source': health.services?.tgg_source?.data,
      'tgg-projects': health.services?.tgg_projects?.data,
      'tgg-agent': {ok:health.ok, service:'tgg-agent'}
    };
    const snapshot = buildProjectLensSnapshot({
      registry: registry.ok ? registry.data : null,
      repositories: repositories.ok ? repositories.data?.repositories : null,
      health: healthEvidence,
      generatedAt: new Date().toISOString()
    });
    return {
      ok: registry.ok && repositories.ok && health.ok,
      snapshot,
      upstream: {
        registry: registry.code,
        repositories: repositories.code,
        health: health.ok ? 'ok' : 'degraded'
      }
    };
  }

  /* Recovery: re-run health and re-register if previously registered. */
  async recover(){
    const health = await this.health();
    if(this.registeredAt && health.ok){
      const re = await this.register({projectId:'tgg-kilo'});
      return {recovered: true, health, registration: re};
    }
    return {recovered: false, health};
  }
}

export {tggFetch, safeError};

/*
 * Minimal HTTP agent command endpoint for mobile-first build control.
 * Exposes agent status, jobs, source operations, checkpoints and events.
 * No secrets are logged. No shell execution is exposed.
 */
export function createAgentServer({agent, port=Number(process.env.TGG_KILON_AGENT_PORT||10050),
                                   host=process.env.TGG_KILON_AGENT_HOST||'0.0.0.0'}={}){
  const ALLOWED_METHODS = new Set(['GET','POST','OPTIONS']);
  function requireInternalAuthorization(req){
    const expected=String(process.env.TGG_PROJECTS_INTERNAL_TOKEN||'');
    const supplied=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
    if(!expected||Buffer.byteLength(expected)<32||Buffer.byteLength(supplied)!==Buffer.byteLength(expected)||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){
      const error=new Error('internal_authorization_required');error.status=401;throw error;
    }
  }

  async function send(res, status, body, type='application/json; charset=utf-8'){
    res.writeHead(status, {
      'content-type': type,
      'cache-control': 'no-store',
      'x-tgg-owner':'TGG',
      'x-tgg-service':'tgg-agent',
      'x-tgg-agent-id': agent.agentId
    });
    res.end(type.startsWith('application/json') ? JSON.stringify(body, null, 2) : body);
  }

  async function body(req){
    return new Promise((resolve, reject)=>{
      const chunks = [];
      let received = 0;
      req.on('data', chunk=>{
        received += chunk.length;
        if(received > MAX_REQUEST_BODY){
          req.destroy();
          return reject({status: 413, code: 'request_entity_too_large', error: 'request_body_too_large'});
        }
        chunks.push(chunk);
      });
      req.on('end', ()=>{
        try{
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        }catch{
          resolve({status: 400, code: 'invalid_json', error: 'invalid_json_body'});
        }
      });
      req.on('error', ()=>reject({status: 400, code: 'request_read_error', error: 'unable_to_read_request_body'}));
    });
  }

  async function handle(req, res){
    try{
      if(!ALLOWED_METHODS.has(req.method)){
        return send(res, 405, {ok:false, code:'method_not_allowed', error: 'method_not_allowed', allowed: [...ALLOWED_METHODS]});
      }
      if(req.method === 'OPTIONS'){
        return send(res, 204, {ok:true});
      }

      const url = new URL(req.url, 'http://localhost');

      const routes = [
        {method:'GET', path:'/health', handler:()=>agent.health()},
        {method:'GET', path:'/.well-known/tgg-agent.json', handler:()=>agent.capabilities()},
        {method:'GET', path:'/v1/agent/status', handler:()=>agent.getStatus()},
        {method:'POST', path:'/v1/agent/register', handler:()=>agent.register()},
        {method:'GET', path:'/v1/agent/jobs', handler:()=>agent.listJobs({
          status: url.searchParams.get('status') || null,
          projectId: url.searchParams.get('project_id') || 'tgg-kilo'
        })},
        {method:'GET', path:'/v1/agent/registry', handler:()=>agent.getRegistry()},
        {method:'GET', path:'/v1/agent/visual-intelligence/project-lens', handler:()=>agent.getProjectLens()},
        {method:'GET', path:'/v1/agent/visual-intelligence/navigator/search', handler:()=>agent.searchNavigator({
          repo:url.searchParams.get('repo'),
          query:url.searchParams.get('q'),
          ref:url.searchParams.get('ref')||'HEAD',
          limit:url.searchParams.get('limit')||100
        })},
        {method:'GET', path:'/v1/agent/visual-intelligence/navigator/paths', handler:()=>agent.searchNavigatorPaths({
          repo:url.searchParams.get('repo'),
          query:url.searchParams.get('q'),
          ref:url.searchParams.get('ref')||'HEAD',
          limit:url.searchParams.get('limit')||50,
          extensions:url.searchParams.getAll('ext')
        })},
        {method:'POST', path:'/v1/agent/visual-intelligence/refactor/preview', handler:async()=>{
          const input=(await readBody(req))||{};
          return agent.previewPatch({repo:input.repo,baseSha:input.baseSha,branch:input.branch,files:input.files});
        }},
        {method:'POST', path:'/v1/agent/visual-intelligence/refactor/approve', handler:async()=>{
          requireInternalAuthorization(req);
          const input=(await readBody(req))||{};
          return agent.preparePatchApproval({repo:input.repo,baseSha:input.baseSha,baseBranch:input.baseBranch,files:input.files,approver:input.approver||'tgg-owner-auto-approval'});
        }},
        {method:'POST', path:'/v1/agent/visual-intelligence/refactor/apply', handler:async()=>{
          requireInternalAuthorization(req);
          const input=(await readBody(req))||{};
          return agent.applyApprovedPatch({repo:input.repo,baseSha:input.baseSha,baseBranch:input.baseBranch,files:input.files,patchBranch:input.patchBranch,token:input.token});
        }},
        {method:'POST', path:'/v1/agent/visual-intelligence/refactor/rollback', handler:async()=>{
          requireInternalAuthorization(req);
          const input=(await readBody(req))||{};
          return agent.rollbackApprovedPatch({repo:input.repo,baseBranch:input.baseBranch,patchBranch:input.patchBranch,baseSha:input.baseSha,expectedHead:input.expectedHead,pullNumber:input.pullNumber});
        }},
        {method:'POST', path:'/v1/agent/visual-intelligence/code-doctor/analyze', handler:async()=>{
          const input=(await readBody(req))||{};
          const log=input.log ?? input.text;
          if(typeof log!=='string'){
            const error=new Error('log_must_be_text');
            error.status=400;
            throw error;
          }
          return agent.analyzeCodeDoctor({log,maxDiagnostics:input.maxDiagnostics});
        }},
        {method:'POST', path:'/v1/agent/jobs', handler:async()=>agent.createJob(await readBody(req))},
        {method:'GET', pathRegex:/^\/v1\/agent\/jobs\/([^/]+)$/, handler:m=>agent.getJob(decodeURIComponent(m[1]))},
        {method:'POST', pathRegex:/^\/v1\/agent\/jobs\/([^/]+)\/(cancel|retry)$/, handler:m=>{
          const action = m[2];
          if(action === 'cancel') return agent.cancelJob(decodeURIComponent(m[1]));
          return agent.retryJob(decodeURIComponent(m[1]));
        }},
        {method:'GET', path:'/v1/agent/source/repos', handler:()=>agent.listSourceRepos()},
        {method:'POST', path:'/v1/agent/source/repos', handler:async()=>agent.createSourceRepo(await readBody(req))},
        {method:'POST', pathRegex:/^\/v1\/agent\/source\/repos\/([^/]+)\/branches$/, handler:async m=>agent.createSourceBranch({repo: decodeURIComponent(m[1]), ...(await readBody(req))})},
        {method:'POST', pathRegex:/^\/v1\/agent\/source\/repos\/([^/]+)\/commits$/, handler:async m=>agent.createSourceCommit({repo: decodeURIComponent(m[1]), ...(await readBody(req))})},
        {method:'POST', pathRegex:/^\/v1\/agent\/source\/repos\/([^/]+)\/check-runs$/, handler:async m=>agent.createSourceCheckRun({repo: decodeURIComponent(m[1]), ...(await readBody(req))})},
        {method:'POST', path:'/v1/agent/checkpoints', handler:async()=>agent.createCheckpoint(await readBody(req))},
        {method:'POST', path:'/v1/agent/events', handler:async()=>agent.recordEvent(await readBody(req))}
      ];

      let matched = false;
      for(const route of routes){
        const methodMatch = route.method === req.method;
        if(!methodMatch) continue;
        let m;
        if(route.pathRegex){ m = url.pathname.match(route.pathRegex); }
        else { m = url.pathname === route.path ? [] : null; }
        if(m === null) continue;
        matched = true;
        let result;
        if(route.handler.length === 1 && route.pathRegex){
          result = await route.handler(m);
        }else{
          result = await route.handler();
        }
        const status = result && result.ok === false && result.code ? (
          result.code === 'invalid_json_body' || result.code === 'request_entity_too_large' || result.code === 'request_read_error' ? 400 :
          result.code === 'service_unreachable' ? 502 :
          result.status || 500
        ) : 200;
        return send(res, status, result);
      }

      if(!matched){
        return send(res, 404, {ok:false, code:'not_found', error: 'not_found'});
      }
    }catch(error){
      const safe = safeError(error);
      const status = error && error.status ? error.status : 500;
      return send(res, status, {ok:false, ...safe});
    }
  }

  async function readBody(req){
    const parsed = await body(req);
    if(parsed && (parsed.status === 400 || parsed.status === 413) && parsed.code){
      const err = new Error(parsed.error || 'bad_request');
      err.status = parsed.status;
      err.code = parsed.code;
      throw err;
    }
    return parsed;
  }

  const server = http.createServer((req, res)=>{
    handle(req, res).catch(error=>{
      const safe = safeError(error);
      try{
        res.writeHead(error.status || 500, {
          'content-type':'application/json; charset=utf-8',
          'cache-control':'no-store',
          'x-tgg-owner':'TGG',
          'x-tgg-service':'tgg-agent',
          'x-tgg-agent-id': agent.agentId
        });
        res.end(JSON.stringify({ok:false, ...safe}, null, 2));
      }catch{}
    });
  });
  server.listen(port, host, ()=>console.log(JSON.stringify({ok:true, service:'tgg-agent', port, agent: agent.agentId})));
  return server;
}
