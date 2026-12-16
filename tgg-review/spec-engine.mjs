/** TGG Spec Check: offline matching only; no providers, code execution or approval. */
const SHA=/^[a-f0-9]{40}$/;
const HASH=/^[a-f0-9]{64}$/;
const NAME=/^[a-z][a-z0-9_.-]{0,79}$/;
const kinds=new Set(['gameplay','build','decision']);
const outcomes=new Set(['pass','fail','not-run']);
const valid=(x,re)=>typeof x==='string'&&re.test(x);
function shape(value, allowed){
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).every(k=>allowed.includes(k));
}
export function normalizeSpec(spec){
  if(!shape(spec,['id','requirements'])||!valid(spec.id,NAME)||!Array.isArray(spec.requirements)||
    spec.requirements.length<1||spec.requirements.length>120)throw Error('invalid-spec');
  const ids=new Set();
  const requirements=spec.requirements.map(r=>{
    if(!shape(r,['id','kind','check'])||!valid(r.id,NAME)||!valid(r.check,NAME)||
       !kinds.has(r.kind)||ids.has(r.id))throw Error('invalid-requirement');
    ids.add(r.id);
    return {id:r.id,kind:r.kind,check:r.check};
  });
  return {id:spec.id,requirements};
}
export function checkSpec(packet, {revision,specSha256,artifactSha256}={}){
  if(!valid(revision,SHA)||!valid(specSha256,HASH)||
     (artifactSha256!==undefined&&!valid(artifactSha256,HASH)))throw Error('invalid-pinned-input');
  if(!shape(packet,['spec','evidence'])||!Array.isArray(packet.evidence)||
     packet.evidence.length>120)throw Error('invalid-packet');
  const spec=normalizeSpec(packet.spec),actualSpecSha256=digestSpec(spec);
  const reports=[];
  const byId=new Map(),expectedIds=new Set(spec.requirements.map(x=>x.id));
  let unrelated=false;
  for(const ev of packet.evidence){
    if(!shape(ev,['id','kind','check','revision','status','ref','artifactSha256'])||
       !valid(ev.id,NAME)||!valid(ev.check,NAME)||!valid(ev.revision,SHA)||
       !kinds.has(ev.kind)||!outcomes.has(ev.status)||!valid(ev.ref,NAME)||
       (ev.artifactSha256!==undefined&&!valid(ev.artifactSha256,HASH)))throw Error('invalid-evidence');
    if(!expectedIds.has(ev.id)){unrelated=true;continue;}
    const existing=byId.get(ev.id);
    byId.set(ev.id,existing?{duplicate:true}:ev);
  }
  for(const r of spec.requirements){
    const match=byId.get(r.id);
    let result='matched';
    if(actualSpecSha256!==specSha256)result='spec-digest-mismatch';
    else if(!match)result='missing-evidence';
    else if(match.duplicate)result='duplicate-evidence';
    else if(match.revision!==revision)result='revision-mismatch';
    else if(match.kind!==r.kind||match.check!==r.check)result='check-mismatch';
    else if(r.kind==='build'&&!artifactSha256)result='missing-artifact-pin';
    else if(r.kind==='build'&&match.artifactSha256!==artifactSha256)result='artifact-mismatch';
    else if(match.status!=='pass')result=match.status==='fail'?'reported-failure':'not-run';
    reports.push({id:r.id,kind:r.kind,check:r.check,result});
  }
  const reasons=unrelated?['unexpected-requirement-evidence']:[];
  return {schema:'tgg.spec-check.v1',specId:spec.id,revision,specSha256:actualSpecSha256,
    status:reasons.length||reports.some(r=>r.result!=='matched')?'hold':'pass',
    requirements:reports,reasons,approved:false,
    scope:'Matches supplied receipts only. Does not authenticate, retrieve or run evidence, or grant approval.'};
}
import {createHash} from 'node:crypto';
export const digestSpec=spec=>createHash('sha256').update(JSON.stringify(normalizeSpec(spec))).digest('hex');
