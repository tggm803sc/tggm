import crypto from 'node:crypto';
import {validatePatchPath} from './patch-preview.mjs';

const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MAX_TTL_MS = 15 * 60 * 1000;
const VALID_SHA = /^[a-f0-9]{40}$/i;
const VALID_NAME = /^[A-Za-z0-9._-]{1,100}$/;
const PATCH_BRANCH = /^tgg\/patch\/[A-Za-z0-9._-]{1,80}$/;

function requiredSecret(secret){
  const value=String(secret??'');
  if(Buffer.byteLength(value,'utf8')<32)throw new Error('approval_secret_too_short');
  return value;
}

function safePlan(plan){
  if(!plan||typeof plan!=='object')throw new Error('approval_plan_required');
  const repo=String(plan.repo??'');
  const branch=String(plan.branch??'');
  const baseSha=String(plan.base_sha??plan.baseSha??'').toLowerCase();
  if(!VALID_NAME.test(repo))throw new Error('invalid_repo');
  if(!PATCH_BRANCH.test(branch))throw new Error('patch_branch_required');
  if(!VALID_SHA.test(baseSha))throw new Error('invalid_base_sha');
  if(!Array.isArray(plan.files)||plan.files.length===0||plan.files.length>20)throw new Error('invalid_patch_files');
  const files=plan.files.map(file=>{
    if(!file||typeof file!=='object'||typeof file.path!=='string'||!file.path)throw new Error('invalid_patch_file');
    return {
      path:validatePatchPath(file.path),
      status:String(file.status??''),
      base_hash:file.base_hash??null,
      proposed_hash:file.proposed_hash??null
    };
  }).sort((a,b)=>a.path.localeCompare(b.path));
  const paths=new Set();
  for(const file of files){
    if(paths.has(file.path))throw new Error('duplicate_patch_path');
    paths.add(file.path);
    if(!['added','modified','deleted','unchanged'].includes(file.status))throw new Error('invalid_patch_status');
    for(const hash of [file.base_hash,file.proposed_hash]){
      if(hash!==null&&!/^[a-f0-9]{64}$/i.test(String(hash)))throw new Error('invalid_patch_hash');
    }
  }
  return {repo,branch,base_sha:baseSha,files};
}

export function patchPlanDigest(plan){
  const canonical=safePlan(plan);
  return crypto.createHash('sha256').update(JSON.stringify(canonical),'utf8').digest('hex');
}

function sign(payload,secret){
  return crypto.createHmac('sha256',requiredSecret(secret)).update(payload,'utf8').digest('base64url');
}

/*
 * Produces a short-lived, signed approval envelope for one exact patch plan.
 * This primitive does not persist, consume, apply, commit, or deploy anything.
 * The apply service must persist/consume the nonce in TGG Projects before writing.
 */
export function issuePatchApproval({plan,approver,decision='approve',secret,now=Date.now(),ttlMs=DEFAULT_TTL_MS,nonce=crypto.randomUUID()}={}){
  if(decision!=='approve')throw new Error('patch_approval_not_granted');
  const actor=String(approver??'').trim();
  if(!actor||actor.length>160)throw new Error('approval_actor_required');
  const ttl=Number(ttlMs);
  if(!Number.isInteger(ttl)||ttl<1000||ttl>MAX_TTL_MS)throw new Error('invalid_approval_ttl');
  const canonical=safePlan(plan);
  const issuedAt=Number(now);
  if(!Number.isFinite(issuedAt)||issuedAt<0)throw new Error('invalid_approval_time');
  const body={
    v:1,
    decision:'approve',
    scope:'tgg-patch-apply',
    ...canonical,
    patch_digest:patchPlanDigest(canonical),
    approver:actor,
    nonce:String(nonce),
    issued_at:issuedAt,
    expires_at:issuedAt+ttl
  };
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.nonce))throw new Error('invalid_approval_nonce');
  const encoded=Buffer.from(JSON.stringify(body),'utf8').toString('base64url');
  return {token:encoded+'.'+sign(encoded,secret),approval:body};
}

export function verifyPatchApproval({token,plan,secret,now=Date.now()}={}){
  const parts=String(token??'').split('.');
  if(parts.length!==2||!parts[0]||!parts[1])throw new Error('invalid_approval_token');
  const expected=Buffer.from(sign(parts[0],secret));
  const supplied=Buffer.from(parts[1]);
  if(expected.length!==supplied.length||!crypto.timingSafeEqual(expected,supplied))throw new Error('invalid_approval_signature');
  let body;
  try{body=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));}catch{throw new Error('invalid_approval_payload');}
  const canonical=safePlan(plan);
  if(body.v!==1||body.decision!=='approve'||body.scope!=='tgg-patch-apply')throw new Error('invalid_approval_scope');
  if(body.repo!==canonical.repo||body.branch!==canonical.branch||body.base_sha!==canonical.base_sha)throw new Error('approval_target_mismatch');
  const digest=patchPlanDigest(canonical);
  if(body.patch_digest!==digest)throw new Error('approval_patch_mismatch');
  if(!body.approver||!body.nonce||!Number.isFinite(body.issued_at)||!Number.isFinite(body.expires_at))throw new Error('invalid_approval_payload');
  const current=Number(now);
  if(!Number.isFinite(current)||current<body.issued_at-30000)throw new Error('approval_not_yet_valid');
  if(current>=body.expires_at)throw new Error('approval_expired');
  if(body.expires_at-body.issued_at>MAX_TTL_MS)throw new Error('approval_ttl_exceeded');
  return {ok:true,approved:true,repo:body.repo,branch:body.branch,base_sha:body.base_sha,patch_digest:digest,approver:body.approver,nonce:body.nonce,issued_at:body.issued_at,expires_at:body.expires_at};
}
