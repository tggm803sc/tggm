import { select, buildBlueprint } from './house-builder.mjs';
export const ADAPTER='star-mobile', PROJECT='tggm', OP='studio.draft.review';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function client(base,token){
 if(!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(base)||typeof token!=='string'||token.length<32)throw new Error('Local authenticated CONNECT required');
 return async (path,method='GET',body)=>{
  const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(6000)});
  const data=await r.json();
  if(!r.ok||!data.ok)throw new Error(String(data.error||'CONNECT HTTP '+r.status).slice(0,150));return data;
 };
}
export function eligible(t){return !!t&&uuid.test(t.task_id)&&t.project_id===PROJECT&&t.target_adapter===ADAPTER&&t.operation===OP&&t.status==='queued'&&t.approval?.required===true&&t.approval?.approved===true&&t.inputs?.branch_policy==='isolated-draft-only';}
export async function runOne(api,{model='',log=()=>{},taskId=null}={}){
 const {tasks}=await api('/v1/tasks?status=queued&limit=100');
 const task=tasks.find(t=>eligible(t)&&(!taskId||t.task_id===taskId));if(!task)return null;
 const base='/v1/tasks/'+task.task_id;
 let claimed;
 try{claimed=(await api(base+'/claim','POST',{adapter_id:ADAPTER})).task;}catch(e){if(/not_claimable|scope_forbidden/.test(e.message))return null;throw e;}
 if(claimed.task_id!==task.task_id||claimed.claimed_by!==ADAPTER||!uuid.test(claimed.claim_id))throw new Error('Invalid claim receipt');
 const claim_id=claimed.claim_id;
 try{
  const input=claimed.inputs;
  const selection=await select(input.prompt,input.draft??'',model);
  const result=buildBlueprint(selection.ids);
  // Deadline bounded by 45s inference and at most 8 small placement searches; renew before publishing.
  await api(base+'/heartbeat','POST',{claim_id});
  const outputs={kind:'chester-living-room-blueprint',...result,selectionMethod:selection.method,liveSaveChanged:false,
   review:'Load blueprint in disposable Chester Build/Buy draft; live colliders and Jordan must be revalidated before Apply.'};
  await api(base+'/status','POST',{claim_id,status:'succeeded',outputs,evidence:[{type:'world.room-blueprint.validated',sha256:result.sha256,items:result.items}]});
  log('Draft completed '+task.task_id);return outputs;
 }catch(e){
  await api(base+'/status','POST',{claim_id,status:'failed',error:String(e.message||'draft failed').slice(0,180)}).catch(()=>{});
  log('Draft failed '+task.task_id);return {failed:true};
 }
}
