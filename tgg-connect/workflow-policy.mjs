import fs from 'node:fs/promises';
import path from 'node:path';

// These are the only repository-writing operations CONNECT currently recognizes.
// Approval policies live in a private relay-owned file, never in a task envelope.
export const CODE_MUTATION_OPERATIONS=Object.freeze([
  'git.push','git.bundle.import','git.pull-request',
  'git.pull-request.create','git.pull-request.update'
]);
const MUTATIONS=new Set(CODE_MUTATION_OPERATIONS);
const REPOSITORY='tggm803sc/tggm';
const ID=/^[1-9][0-9]{0,17}$/;
const WORKFLOW_PATH=/^\.github\/workflows\/[a-z0-9_-]+\.ya?ml$/i;
const SHA=/^[a-f0-9]{40}$/i;

function validateEntry(operation,value){
  if(!MUTATIONS.has(operation)||!value||typeof value!=='object'||Array.isArray(value))
    throw new Error('invalid_workflow_policy');
  const keys=Object.keys(value).sort();
  if(keys.join(',')!=='event,path,workflow_id')throw new Error('invalid_workflow_policy');
  if(!ID.test(String(value.workflow_id))||!WORKFLOW_PATH.test(value.path)||value.event!=='pull_request')
    throw new Error('invalid_workflow_policy');
  return Object.freeze({workflow_id:String(value.workflow_id),path:value.path,event:'pull_request'});
}
export async function loadOperationWorkflowPolicy(file){
  // No private policy means no repository mutation is admitted.
  if(!file)return Object.freeze(Object.create(null));
  if(!path.isAbsolute(file))throw new Error('invalid_workflow_policy_path');
  const stat=await fs.lstat(file);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>16*1024
    ||(process.platform!=='win32'&&(stat.mode&0o077)!==0))throw new Error('unsafe_workflow_policy_file');
  const parsed=JSON.parse(await fs.readFile(file,'utf8'));
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('invalid_workflow_policy');
  const policy=Object.create(null);
  for(const [operation,value] of Object.entries(parsed))policy[operation]=validateEntry(operation,value);
  return Object.freeze(policy);
}
export function requireTaskWorkflowPolicy(task,policies){
  if(!MUTATIONS.has(task.operation))throw new Error('workflow_policy_violation');
  const expected=policies[task.operation],snapshot=task.workflow_policy;
  if(!expected||!snapshot||typeof snapshot!=='object'
    ||Object.keys(snapshot).sort().join(',')!=='event,path,workflow_id'
    ||snapshot.workflow_id!==expected.workflow_id
    ||snapshot.path!==expected.path||snapshot.event!==expected.event)
    throw new Error('workflow_policy_violation');
  return expected;
}
export function attestGithubRun(task,policy,data){
  if(!data||!policy||!SHA.test(String(task.inputs?.commit_sha||'')))
    throw new Error('github_evidence_mismatch');
  const branch=task.inputs?.target_branch||task.inputs?.branch;
  if(!branch||data.repository?.full_name!==REPOSITORY
    ||data.head_sha!==task.inputs.commit_sha||data.head_branch!==branch
    ||String(data.workflow_id)!==policy.workflow_id||data.path!==policy.path
    ||data.event!==policy.event||data.status!=='completed'||data.conclusion!=='success'
    ||String(data.id)!==String(task.inputs?.workflow_run_id))
    throw new Error('github_evidence_mismatch');
  return Object.freeze({source:'server-github-actions-api',verification_id:task.task_id,
    repository:REPOSITORY,head_sha:data.head_sha,workflow_id:policy.workflow_id,
    workflow_path:policy.path,workflow_run_id:Number(data.id),conclusion:'success',
    verified_at:new Date().toISOString()});
}
