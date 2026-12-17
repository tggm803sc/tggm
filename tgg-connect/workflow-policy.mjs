import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {constants as fsConstants} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execFileAsync=promisify(execFile);
const WINDOWS_POLICY_ACL=String.raw`
$ErrorActionPreference = 'Stop'
$sidType = [System.Security.Principal.SecurityIdentifier]
$owner = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$admin = 'S-1-5-32-544'
$system = 'S-1-5-18'
# Windows owns OS volume roots through NT SERVICE\\TrustedInstaller on hosted runners.
$trustedInstaller = 'S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464'
$policyPath = [System.IO.Path]::GetFullPath($env:TGG_CONNECT_ACL_POLICY_PATH)
if (([System.IO.File]::GetAttributes($policyPath) -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
  throw 'Policy file must not be a reparse point.'
}
$acl = [System.IO.File]::GetAccessControl($policyPath)
if (-not $acl.AreAccessRulesProtected -or $acl.GetOwner($sidType).Value -ne $owner) {
  throw 'Policy must have a protected ACL owned by the running relay identity.'
}
$allows = @($acl.GetAccessRules($true, $true, $sidType) | Where-Object { $_.AccessControlType -eq 'Allow' })
if ($allows.Count -eq 0 -or @($allows | Where-Object { $_.IdentityReference.Value -ne $owner }).Count -gt 0) {
  throw 'Policy ACL must grant access only to the relay identity.'
}
# The immediate policy directory must also be owner-controlled and protected.
# Ancestors may permit creating unrelated siblings (Windows volume roots do).
# Reject non-owner rights to delete a path component, delete a child, change its
# ACL or take ownership; the immediate private directory is stricter (owner-only).
$danger = [int](
  [System.Security.AccessControl.FileSystemRights]::Delete -bor
  [System.Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles -bor
  [System.Security.AccessControl.FileSystemRights]::ChangePermissions -bor
  [System.Security.AccessControl.FileSystemRights]::TakeOwnership
)
$directory = [System.IO.Path]::GetDirectoryName($policyPath)
$volumeRoot = [System.IO.Path]::GetPathRoot($policyPath)
$depth = 0
while ($directory) {
  if (([System.IO.File]::GetAttributes($directory) -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
    throw 'Policy directory chain must not contain reparse points.'
  }
  $dirAcl = [System.IO.Directory]::GetAccessControl($directory)
  $dirOwner = $dirAcl.GetOwner($sidType).Value
  $dirAllows = @($dirAcl.GetAccessRules($true, $true, $sidType) |
    Where-Object { $_.AccessControlType -eq 'Allow' -and
      ($_.PropagationFlags -band [System.Security.AccessControl.PropagationFlags]::InheritOnly) -eq 0 })
  if ($depth -eq 0) {
    if (-not $dirAcl.AreAccessRulesProtected -or $dirOwner -ne $owner -or $dirAllows.Count -eq 0 -or
      @($dirAllows | Where-Object { $_.IdentityReference.Value -ne $owner }).Count -gt 0) {
      throw 'The containing directory must have a protected owner-only ACL.'
    }
  } else {
    if ($dirOwner -notin @($owner, $admin, $system, $trustedInstaller)) {
      throw 'An ancestor directory has an untrusted owner.'
    }
    foreach ($rule in $dirAllows) {
      if ($rule.IdentityReference.Value -notin @($owner, $admin, $system, $trustedInstaller) -and
          ([int]$rule.FileSystemRights -band $danger) -ne 0) {
        throw 'An ancestor directory grants write/delete privileges to a non-owner.'
      }
    }
  }
  if ($directory.TrimEnd('\') -eq $volumeRoot.TrimEnd('\')) { break }
  $next = [System.IO.Path]::GetDirectoryName($directory.TrimEnd('\'))
  if (-not $next -or $next -eq $directory) { throw 'Invalid policy directory chain.' }
  $directory = $next
  $depth++
}
`;

async function assertWindowsPolicyAcl(file){
  const root=process.env.SystemRoot;
  if(!root||!path.isAbsolute(root))throw new Error('unsafe_workflow_policy_file');
  const powershell=path.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
  try{
    await execFileAsync(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',WINDOWS_POLICY_ACL],{
      env:{...process.env,TGG_CONNECT_ACL_POLICY_PATH:file},
      windowsHide:true,timeout:8000,maxBuffer:16*1024
    });
  }catch{
    throw new Error('unsafe_workflow_policy_file');
  }
}

// These are the only repository-writing operations CONNECT currently recognizes.
// Approval policies live in a private relay-owned file, never in a task envelope.
export const CODE_MUTATION_OPERATIONS=Object.freeze([
  'git.push','git.bundle.import','git.pull-request',
  'git.pull-request.create','git.pull-request.update'
]);
const MUTATIONS=new Set(CODE_MUTATION_OPERATIONS);
export const WORKFLOW_REPOSITORY='tggm803sc/tggm';
const REPO_NAME=/^[a-z0-9](?:[a-z0-9-]{0,38})\/[a-z0-9_.-]{1,100}$/i;
function sandboxPolicy(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).sort().join(',')!=='repository,repository_id'||
    typeof value.repository!=='string'||!REPO_NAME.test(value.repository)||
    value.repository.toLowerCase()===WORKFLOW_REPOSITORY||/\/(?:\.|\.\.)$/.test(value.repository)||
    !Number.isSafeInteger(value.repository_id)||value.repository_id<1)
    throw new Error('invalid_private_sandbox_target');
  return Object.freeze({sandbox_repository:value.repository.toLowerCase(),sandbox_repository_id:value.repository_id});
}
export function githubWorkflowRepository(policy){
  return policy?.sandbox_repository??WORKFLOW_REPOSITORY;
}
function repositoryMatches(policy,repo){
  return typeof repo?.full_name==='string'&&repo.full_name.toLowerCase()===githubWorkflowRepository(policy)&&
    (!policy?.sandbox_repository||(repo.id===policy.sandbox_repository_id&&repo.private===true&&repo.visibility!=='internal'));
}
export function assertPrivateSandboxIdentity(policy,repo){
  if(!policy?.sandbox_repository||!repositoryMatches(policy,repo)||repo.visibility!=='private')
    throw new Error('github_private_repository_mismatch');
}
const DRAFT_CREATE='git.pull-request.create';
const ID=/^[1-9][0-9]{0,17}$/;
const WORKFLOW_PATH=/^\.github\/workflows\/[a-z0-9_-]+\.ya?ml$/i;
const SHA=/^[a-f0-9]{40}$/;
const SHA256=/^[a-f0-9]{64}$/;
const MAX_FILE_BYTES=256*1024;
const MAX_ARCHIVE_BYTES=1024*1024;

function validateEntry(operation,value){
  if(!MUTATIONS.has(operation)||!value||typeof value!=='object'||Array.isArray(value))
    throw new Error('invalid_workflow_policy');
  const keys=Object.keys(value).sort();
  if(keys.join(',')!==(operation===DRAFT_CREATE?'base_branch,draft_author,event,path,workflow_id':'event,path,workflow_id'))
    throw new Error('invalid_workflow_policy');
  if(operation===DRAFT_CREATE&&(!/^[-a-z0-9_./]{1,120}$/i.test(String(value.base_branch||''))||
    !/^[a-z0-9](?:[a-z0-9-]{0,38})(?:\[bot\])?$/i.test(String(value.draft_author||''))))
    throw new Error('invalid_workflow_policy');
  if(!ID.test(String(value.workflow_id))||!WORKFLOW_PATH.test(value.path)||value.event!=='pull_request')
    throw new Error('invalid_workflow_policy');
  return Object.freeze({workflow_id:String(value.workflow_id),path:value.path,event:'pull_request',
    ...(operation===DRAFT_CREATE?{base_branch:value.base_branch,draft_author:value.draft_author.toLowerCase()}:{})});
}
// A mode-0600 policy is not private when its owner differs from the relay:
// e.g. root can read it while the original untrusted owner can still edit it.
// Use full-width uid stats on POSIX, and retain Windows' separate protected ACL.
function safePosixPolicyFileOwner(stat){
  if(process.platform==='win32')return true;
  const euid=process.geteuid?.();
  return Number.isInteger(euid)&&stat.uid===BigInt(euid);
}
function samePolicyIdentity(before,after){
  // Always compare full-width identifiers; NTFS inode numbers may exceed
  // Number.MAX_SAFE_INTEGER, and fractional millisecond times lose precision.
  return before.isFile()&&after.isFile()&&!before.isSymbolicLink()&&!after.isSymbolicLink()
    &&safePosixPolicyFileOwner(before)&&safePosixPolicyFileOwner(after)
    &&before.dev===after.dev&&before.ino===after.ino
    &&before.size===after.size&&before.mtimeNs===after.mtimeNs
    &&before.ctimeNs===after.ctimeNs&&before.birthtimeNs===after.birthtimeNs;
}

// A secure policy file is still replaceable if an attacker can rename its
// containing directory. On POSIX, constrain the *entire* parent chain to
// directories controlled by the relay uid or root. A root-owned sticky
// ancestor such as /tmp may be shared safely, but the immediate parent must
// never be writable by another user/group, even with a sticky bit.
function assertSafePosixPolicyParent(stat,immediate){
  if(process.platform==='win32')return; // Windows: separate ACL/reparse audit
  const euid=process.geteuid?.();
  if(!Number.isInteger(euid))throw new Error('unsafe_workflow_policy_file');
  if(stat.uid!==BigInt(euid)&&stat.uid!==0n)
    throw new Error('unsafe_workflow_policy_file');
  if((stat.mode&0o022n)!==0n){
    const trustedStickyAncestor=!immediate&&stat.uid===0n&&(stat.mode&0o1000n)!==0n;
    if(!trustedStickyAncestor)throw new Error('unsafe_workflow_policy_file');
  }
}

// Reject symlinked/junction path components on every platform, not only when
// the separate Windows ACL command checks reparse-point attributes.
async function capturePolicyParents(file){
  const parents=[];
  for(let directory=path.dirname(file);;){
    const stat=await fs.lstat(directory,{bigint:true});
    if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error('unsafe_workflow_policy_file');
    assertSafePosixPolicyParent(stat,parents.length===0);
    parents.push({directory,stat});
    const next=path.dirname(directory);
    if(next===directory)break;
    directory=next;
  }
  return parents;
}
async function assertPolicyParentsUnchanged(parents){
  for(let i=0;i<parents.length;i++){
    const {directory,stat}=parents[i];
    const current=await fs.lstat(directory,{bigint:true});
    if(!current.isDirectory()||current.isSymbolicLink()
      ||current.dev!==stat.dev||current.ino!==stat.ino)
      throw new Error('unsafe_workflow_policy_file');
    assertSafePosixPolicyParent(current,i===0);
    // Reject permission/ownership changes even if a path keeps the same inode.
    if(process.platform!=='win32'&&(current.uid!==stat.uid
      ||(current.mode&0o7777n)!==(stat.mode&0o7777n)))
      throw new Error('unsafe_workflow_policy_file');
  }
}

export async function loadOperationWorkflowPolicy(file){
  // No private policy means no repository mutation is admitted.
  if(!file)return Object.freeze(Object.create(null));
  if(!path.isAbsolute(file))throw new Error('invalid_workflow_policy_path');
  const before=await fs.lstat(file,{bigint:true});
  if(!before.isFile()||before.isSymbolicLink()||before.size>16n*1024n
    ||(process.platform!=='win32'&&((before.mode&0o077n)!==0n
      ||!safePosixPolicyFileOwner(before)))
    ||(process.platform==='win32'&&before.ino===0n))throw new Error('unsafe_workflow_policy_file');
  const parents=await capturePolicyParents(file);
  // Read from the same opened handle that was identity-checked. The O_NOFOLLOW
  // flag is available on POSIX; Windows reparse points are rejected by the ACL
  // helper as well. Recheck both handle and pathname after validation and read.
  const flags=fsConstants.O_RDONLY | (process.platform==='win32'?0:(fsConstants.O_NOFOLLOW||0));
  const handle=await fs.open(file,flags);
  let policyText;
  try{
    if(!samePolicyIdentity(before,await handle.stat({bigint:true})))throw new Error('unsafe_workflow_policy_file');
    if(process.platform==='win32')await assertWindowsPolicyAcl(file);
    await assertPolicyParentsUnchanged(parents);
    if(!samePolicyIdentity(before,await fs.lstat(file,{bigint:true}))
      ||!samePolicyIdentity(before,await handle.stat({bigint:true})))throw new Error('unsafe_workflow_policy_file');
    policyText=await handle.readFile({encoding:'utf8'});
    if(!samePolicyIdentity(before,await handle.stat({bigint:true}))
      ||!samePolicyIdentity(before,await fs.lstat(file,{bigint:true})))throw new Error('unsafe_workflow_policy_file');
    await assertPolicyParentsUnchanged(parents);
  }finally{
    await handle.close();
  }
  const parsed=JSON.parse(policyText);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('invalid_workflow_policy');
  const policy=Object.create(null);
  const sandbox=Object.hasOwn(parsed,'sandbox_target')?sandboxPolicy(parsed.sandbox_target):null;
  for(const [operation,value] of Object.entries(parsed)){
    if(operation==='sandbox_target')continue;
    const entry=validateEntry(operation,value);
    policy[operation]=sandbox?Object.freeze({...entry,...sandbox}):entry;
  }
  return Object.freeze(policy);
}
export function requireTaskWorkflowPolicy(task,policies){
  if(!MUTATIONS.has(task.operation))throw new Error('workflow_policy_violation');
  const expected=policies[task.operation],snapshot=task.workflow_policy;
  if(!expected||!snapshot||typeof snapshot!=='object'
    ||Object.keys(snapshot).sort().join(',')!==Object.keys(expected).sort().join(',')
    ||Object.entries(expected).some(([key,value])=>snapshot[key]!==value))
    throw new Error('workflow_policy_violation');
  return expected;
}
export function attestGithubRun(task,policy,data,runId=task.inputs?.workflow_run_id){
  if(!data||!policy||!SHA.test(String(task.inputs?.commit_sha||'')))
    throw new Error('github_evidence_mismatch');
  const branch=task.inputs?.target_branch||task.inputs?.branch;
  if(!branch||!repositoryMatches(policy,data.repository)
    ||data.head_sha!==task.inputs.commit_sha||data.head_branch!==branch
    ||String(data.workflow_id)!==policy.workflow_id||data.path!==policy.path
    ||data.event!==policy.event||data.status!=='completed'||data.conclusion!=='success'
    ||String(data.id)!==String(runId))
    throw new Error('github_evidence_mismatch');
  return Object.freeze({source:'server-github-actions-api',verification_id:task.task_id,
    repository:githubWorkflowRepository(policy),...(policy.sandbox_repository?{repository_id:policy.sandbox_repository_id}:{}),head_sha:data.head_sha,workflow_id:policy.workflow_id,
    workflow_path:policy.path,workflow_run_id:Number(data.id),conclusion:'success',
    verified_at:new Date().toISOString()});
}

export function githubDraftReceiptIds(outputs){
  const run=String(outputs?.run_id||''),number=String(outputs?.pull_request_number||'');
  if(!ID.test(run)||!ID.test(number)||!Number.isSafeInteger(Number(run))||!Number.isSafeInteger(Number(number)))
    throw new Error('github_evidence_identifiers_required');
  return {run,number};
}
export function attestGithubDraftCreation(task,policy,run,pr,ids,now=Date.now()){
  if(task.operation!==DRAFT_CREATE||!policy?.base_branch||!policy?.draft_author)
    throw new Error('github_outcome_not_supported');
  const workflow=attestGithubRun(task,policy,run,ids.run);
  const branch=task.inputs?.target_branch||task.inputs?.branch;
  const commit=task.inputs?.commit_sha;
  const approved=Date.parse(task.approval?.approved_at??'');
  const created=Date.parse(pr?.created_at??'');
  const queued=Date.parse(run.created_at??'');
  const started=Date.parse(run.run_started_at??'');
  // GitHub dates have second precision; require the first whole second after
  // approval to rule out same-second artifacts that could predate approval.
  if(task.approval?.approved!==true||![approved,created,queued,started].every(Number.isFinite)
    ||created<(Math.floor(approved/1000)+1)*1000||queued<(Math.floor(approved/1000)+1)*1000
    ||started<Math.max(created,queued)||started>now||!repositoryMatches(policy,run.head_repository))
    throw new Error('github_evidence_freshness_mismatch');
  if(String(pr?.number)!==ids.number||pr.state!=='open'||pr.draft!==true||pr.merged!==false||pr.changed_files!==1
    ||String(pr.user?.login||'').toLowerCase()!==policy.draft_author
    ||!repositoryMatches(policy,pr.head?.repo)||pr.head?.ref!==branch||pr.head?.sha!==commit
    ||!repositoryMatches(policy,pr.base?.repo)||pr.base?.ref!==policy.base_branch
    ||typeof pr.body!=='string'||!pr.body.split(/\r?\n/).includes('TGG-CONNECT-TASK: '+task.task_id)
    ||!Array.isArray(run.pull_requests)||!run.pull_requests.some(link=>String(link?.number)===ids.number&&
      (!policy.sandbox_repository||(link?.head?.repo?.id===policy.sandbox_repository_id&&link?.base?.repo?.id===policy.sandbox_repository_id))))
    throw new Error('github_outcome_mismatch');
  const output={repository:workflow.repository,...(workflow.repository_id?{repository_id:workflow.repository_id}:{}),pull_request_number:Number(ids.number),draft:true,head_sha:commit,
    target_branch:branch,base_branch:policy.base_branch,author:policy.draft_author};
  return {output,attestation:Object.freeze({...workflow,operation:DRAFT_CREATE,outcome:'draft_pull_request',
    pull_request_number:output.pull_request_number,approved_at:task.approval.approved_at,pull_request_created_at:pr.created_at,
    run_started_at:run.run_started_at,author:output.author,target_branch:branch,base_branch:policy.base_branch})};
}

export function approvedDraftChange(inputs){
  const file=inputs?.changed_file;
  if(!SHA.test(inputs?.commit_sha||'')||!file||typeof file!=='object'||Array.isArray(file)||
    Object.keys(file).sort().join(',')!=='path,sha256'||
    typeof file.path!=='string'||file.path.length>200||
    !file.path.split('/').every(part=>/^[a-z0-9_-][a-z0-9._-]*$/i.test(part))||
    !SHA256.test(file.sha256||'')||!SHA256.test(inputs.reviewed_artifact_sha256||''))
    throw new Error('invalid_draft_change_proof');
  return {path:file.path,sha256:file.sha256,artifactSha256:inputs.reviewed_artifact_sha256};
}
export function attestGithubDraftArtifact(task,verified,ids,listed,changed,content,now=Date.now()){
  const expected=approvedDraftChange(task.inputs);
  const artifactName='tgg-connect-'+task.task_id+'-'+verified.output.head_sha;
  if(!Array.isArray(listed?.artifacts)||!Number.isSafeInteger(listed.total_count)||
    listed.total_count!==listed.artifacts.length)
    throw new Error('github_artifact_metadata_mismatch');
  const matches=listed.artifacts.filter(item=>item?.name===artifactName);
  const item=matches[0];
  if(matches.length!==1||!Number.isSafeInteger(item.id)||item.id<1||
    item.expired!==false||!(Date.parse(item.expires_at)>now)||
    !(Date.parse(item.created_at)>=Date.parse(verified.attestation.run_started_at))||Date.parse(item.created_at)>now||
    item.digest!=='sha256:'+expected.artifactSha256||!Number.isSafeInteger(item.size_in_bytes)||
    item.size_in_bytes<1||item.size_in_bytes>MAX_ARCHIVE_BYTES||
    String(item.workflow_run?.id)!==ids.run||item.workflow_run?.head_sha!==verified.output.head_sha||
    item.workflow_run?.head_branch!==verified.output.target_branch||(verified.output.repository_id&&
    (item.workflow_run?.repository_id!==verified.output.repository_id||item.workflow_run?.head_repository_id!==verified.output.repository_id)))
    throw new Error('github_artifact_metadata_mismatch');
  const change=changed?.[0];
  if(!Array.isArray(changed)||changed.length!==1||!change||change.filename!==expected.path||
    !['added','modified'].includes(change.status)||!SHA.test(change.sha||'')||
    content?.type!=='file'||content.path!==expected.path||content.sha!==change.sha||
    content.encoding!=='base64'||!Number.isSafeInteger(content.size)||
    content.size<1||content.size>MAX_FILE_BYTES||typeof content.content!=='string'||
    content.content.length>Math.ceil(MAX_FILE_BYTES/3)*4+10000)
    throw new Error('github_changed_file_mismatch');
  const raw=content.content.replace(/[\r\n]/g,'');
  if(!/^[a-z0-9+/]+={0,2}$/i.test(raw)||raw.length%4!==0)throw new Error('github_changed_file_mismatch');
  const bytes=Buffer.from(raw,'base64');
  if(bytes.length!==content.size||createHash('sha256').update(bytes).digest('hex')!==expected.sha256)
    throw new Error('github_changed_file_mismatch');
  const evidence={artifact_id:item.id,artifact_name:artifactName,artifact_sha256:expected.artifactSha256,
    changed_file:expected.path,changed_file_sha256:expected.sha256};
  return {output:{...verified.output,...evidence},attestation:Object.freeze({...verified.attestation,...evidence})};
}
