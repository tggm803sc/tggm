#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {uploadFile,downloadTransfer,getTransfer,waitForRelay} from './client.mjs';

const args=process.argv.slice(2);
const command=args.shift();
const baseUrl=String(process.env.TGG_CONNECT_URL||'').trim();
let token=String(process.env.TGG_CONNECT_TOKEN||'').trim();
if(!token&&process.env.TGG_CONNECT_TOKEN_FILE)token=(await fs.readFile(process.env.TGG_CONNECT_TOKEN_FILE,'utf8')).trim();
if(!token&&process.env.TGG_CONNECT_ENV_FILE){
  const envText=await fs.readFile(process.env.TGG_CONNECT_ENV_FILE,'utf8');
  const match=envText.match(/^TGG_CONNECT_TOKEN=(.*)$/m);
  if(match)token=match[1].trim();
}
function option(name,fallback=null){
  const index=args.indexOf('--'+name);
  if(index<0)return fallback;
  const value=args[index+1];
  args.splice(index,2);
  return value??fallback;
}
function usage(){
  process.stderr.write([
    'TGG CONNECT CLI',
    '  upload <file> [--project tgg-world] [--source freebuff] [--destination kilo] [--resume transfer-id]',
    '  download <transfer-id> <output-file>',
    '  status <transfer-id>',
    '  reconnect-check (read-only, at most six attempts)',
    '  task-create <operation> <adapter-id> --project tgg-world --transfer <id> [--repo path] [--source-branch branch] [--target-branch branch]',
    '  task-status <task-id>',
    '  task-approve <task-id>',
    '  adapters',
    '  credential-create <adapter-id> --scopes artifacts:read,artifacts:write --projects tgg-world',
    '  credential-revoke <credential-id>',
    'Environment: TGG_CONNECT_URL and TGG_CONNECT_TOKEN, TGG_CONNECT_TOKEN_FILE or TGG_CONNECT_ENV_FILE',
    ''
  ].join('\n'));
  process.exit(2);
}
async function api(route,options={}){
  const response=await fetch(new URL(route,baseUrl),{
    ...options,headers:{authorization:'Bearer '+token,...(options.headers||{})}
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'connect_http_'+response.status);
  return data;
}
if(!command)usage();
if(command==='reconnect-check'){
  if(!baseUrl)throw new Error('Set TGG_CONNECT_URL to the existing private relay.');
  const result=await waitForRelay({baseUrl});
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
  process.exitCode=result.ok?0:1;
} else {
if(!baseUrl||!token)throw new Error('Set TGG_CONNECT_URL and TGG_CONNECT_TOKEN before using the CLI.');

if(command==='upload'){
  const file=args.shift();if(!file)usage();
  const projectId=option('project','tgg-shared');
  const source=option('source','tgg-connect-cli');
  const destination=option('destination','');
  const transferId=option('resume',null);
  const result=await uploadFile({baseUrl,token,filePath:path.resolve(file),projectId,source,destination,transferId,onProgress:event=>process.stderr.write((event.phase==='ready'?'Resume transfer ID: '+event.id+'; ':'')+'Uploaded '+event.uploaded+'/'+event.total+' chunks\n')});
  process.stdout.write(JSON.stringify({ok:true,transfer:result},null,2)+'\n');
}else if(command==='download'){
  const id=args.shift(),output=args.shift();if(!id||!output)usage();
  const result=await downloadTransfer({baseUrl,token,id,destinationPath:path.resolve(output)});
  process.stdout.write(JSON.stringify({ok:true,...result},null,2)+'\n');
}else if(command==='status'){
  const id=args.shift();if(!id)usage();
  process.stdout.write(JSON.stringify({ok:true,transfer:await getTransfer({baseUrl,token,id})},null,2)+'\n');
}else if(command==='task-create'){
  const operation=args.shift(),target_adapter=args.shift();
  if(!operation||!target_adapter)usage();
  const project_id=option('project','tgg-shared');
  const transfer_id=option('transfer',null);
  const repo_path=option('repo',null);
  const source_branch=option('source-branch',null);
  const target_branch=option('target-branch',null);
  const idempotency_key=option('idempotency',crypto.randomUUID());
  const sensitive=/(push|merge|deploy|publish|delete|permission|credential|release|restore|import|export)/i.test(operation);
  const inputs={};
  if(transfer_id)inputs.transfer_id=transfer_id;
  if(repo_path)inputs.repo_path=path.resolve(repo_path);
  if(source_branch)inputs.source_branch=source_branch;
  if(target_branch)inputs.target_branch=target_branch;
  if(!transfer_id)throw new Error('--transfer is required for current worker operations');
  const result=await api('/v1/tasks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    schema:'tgg.connect.task.v1',task_id:crypto.randomUUID(),created_at:new Date().toISOString(),
    requested_by:option('requested-by','tgg-connect-cli'),project_id,operation,target_adapter,inputs,
    approval:{required:sensitive,policy:sensitive?'manual-operator-approval':'non-mutating-operation'},
    idempotency_key,credential_refs:[]
  })});
  process.stdout.write(JSON.stringify({ok:true,task:result.task},null,2)+'\n');
}else if(command==='task-status'){
  const id=args.shift();if(!id)usage();
  process.stdout.write(JSON.stringify(await api('/v1/tasks/'+encodeURIComponent(id)),null,2)+'\n');
}else if(command==='task-approve'){
  const id=args.shift();if(!id)usage();
  const actor=option('actor','tgg-connect-operator');
  process.stdout.write(JSON.stringify(await api('/v1/tasks/'+encodeURIComponent(id)+'/approve',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({actor})}),null,2)+'\n');
}else if(command==='adapters'){
  process.stdout.write(JSON.stringify(await api('/v1/adapters'),null,2)+'\n');
}else if(command==='credential-create'){
  const adapter=args.shift();if(!adapter)usage();
  const scopes=String(option('scopes','artifacts:read,artifacts:write')).split(',').filter(Boolean);
  const projects=String(option('projects','tgg-shared')).split(',').filter(Boolean);
  const expires_at=option('expires',null);
  const result=await api('/v1/credentials',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({adapter_id:adapter,scopes,projects,expires_at:expires_at||undefined})});
  process.stdout.write(JSON.stringify({ok:true,...result},null,2)+'\n');
}else if(command==='credential-revoke'){
  const id=args.shift();if(!id)usage();
  const result=await api('/v1/credentials/'+encodeURIComponent(id),{method:'DELETE'});
  process.stdout.write(JSON.stringify({ok:true,...result},null,2)+'\n');
}else usage();
}
