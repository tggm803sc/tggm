import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ID=/^[a-z][a-z0-9._-]{1,79}$/;
const ALLOWED_SCOPES=new Set(['registry:read','tasks:read','tasks:write','tasks:approve','artifacts:read','artifacts:write','routine:run','input-lab:request']);
let FILE;
let queue=Promise.resolve();

const read=async()=>{try{return JSON.parse(await fs.readFile(FILE,'utf8'));}catch(error){if(error.code==='ENOENT')return [];throw error;}};
const write=async records=>{const tmp=FILE+'.tmp';await fs.writeFile(tmp,JSON.stringify(records,null,2),{mode:0o600});await fs.rename(tmp,FILE);};
const publicRecord=record=>({id:record.id,adapter_id:record.adapter_id,scopes:record.scopes,projects:record.projects,created_at:record.created_at,expires_at:record.expires_at,revoked_at:record.revoked_at});
function same(a,b){const left=Buffer.from(String(a)),right=Buffer.from(String(b));return left.length===right.length&&crypto.timingSafeEqual(left,right);}
export async function initCredentialStore(dataRoot){
  const root=path.join(dataRoot,'core');
  await fs.mkdir(root,{recursive:true,mode:0o700});
  FILE=path.join(root,'credentials.json');
}
export async function createCredential(input,adapters){
  const previous=queue;let release;queue=new Promise(resolve=>{release=resolve;});await previous;
  try{
    if(!input||!ID.test(String(input.adapter_id||'')))throw new Error('invalid_credential_adapter');
    if(!adapters.some(item=>item.adapter_id===input.adapter_id))throw new Error('credential_adapter_not_registered');
    if(!Array.isArray(input.scopes)||!input.scopes.length||input.scopes.some(scope=>!ALLOWED_SCOPES.has(scope)))throw new Error('invalid_credential_scopes');
    if(!Array.isArray(input.projects)||!input.projects.length||input.projects.some(project=>!ID.test(project)))throw new Error('invalid_credential_projects');
    if(input.scopes.includes('routine:run')&&(input.scopes.length!==1||input.projects.length!==1))throw new Error('invalid_routine_credential_must_be_exclusive_single_project');
    if(input.scopes.includes('input-lab:request')&&(input.scopes.length!==1||input.projects.length!==1||input.projects[0]!=='input-lab-fixture'||!['tgg-astro','tgg-skydrive'].includes(input.adapter_id)))throw new Error('invalid_input_lab_credential_must_be_exclusive_fixture_requester');
    const expiresAt=input.expires_at?Date.parse(input.expires_at):Date.now()+30*24*60*60*1000;
    if(!Number.isFinite(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+365*24*60*60*1000)throw new Error('invalid_credential_expiry');
    const token='tgc_'+crypto.randomBytes(32).toString('base64url');
    const record={
      id:crypto.randomUUID(),adapter_id:input.adapter_id,token_hash:crypto.createHash('sha256').update(token).digest('hex'),
      scopes:[...new Set(input.scopes)],projects:[...new Set(input.projects)],
      created_at:new Date().toISOString(),expires_at:new Date(expiresAt).toISOString(),revoked_at:null
    };
    const records=await read();records.push(record);await write(records);
    return {credential:publicRecord(record),token};
  }finally{release();}
}
export async function listCredentials(){
  return (await read()).map(publicRecord);
}
export async function revokeCredential(id){
  const records=await read(),record=records.find(item=>item.id===id);
  if(!record)throw new Error('credential_not_found');
  if(!record.revoked_at){record.revoked_at=new Date().toISOString();await write(records);}
  return publicRecord(record);
}
export async function authenticateToken(token,masterToken){
  if(typeof token!=='string'||!token)return null;
  if(same(token,masterToken))return {kind:'master',adapter_id:'tgg-connect',scopes:[...ALLOWED_SCOPES],projects:['*']};
  const digest=crypto.createHash('sha256').update(token).digest('hex');
  const record=(await read()).find(item=>same(item.token_hash,digest));
  if(!record||record.revoked_at||Date.parse(record.expires_at)<=Date.now())return null;
  return {kind:'adapter',credential_id:record.id,adapter_id:record.adapter_id,scopes:record.scopes,projects:record.projects};
}
export function hasScope(principal,scope,projectId=null){
  if(!principal)return false;
  if(principal.kind==='master')return true;
  if(!principal.scopes.includes(scope))return false;
  if(projectId&& !principal.projects.includes('*')&&!principal.projects.includes(projectId))return false;
  return true;
}
