import { randomUUID, createHash } from 'node:crypto';
import { ADAPTER, PROJECT, OP, runOne } from './worker.mjs';
import { deterministic } from './house-builder.mjs';
import { validateRoom, FAMILY_BUILD_UNIT } from '../../world/src/world/life/furniture-room.js';

// Explicitly owner-started, bounded alternative layouts, not live edits.
// The general queue remains owner-approved; never approve remote tasks here.
export const PLAN=Object.freeze([
 'Chester living room sofa and lamp',
 'Chester living room TV and rug',
 'Chester living room chair and side table'
]);
export async function autoDrafts(admin,worker,{next=false,stopped=()=>false,log=()=>{},model=''}={}){
 const results=[];
 for(const prompt of PLAN.slice(0,next?PLAN.length:1)){
  if(stopped())break;
  const id=randomUUID();
  const envelope={schema:'tgg.connect.task.v1',task_id:id,created_at:new Date().toISOString(),requested_by:'local-star-auto',project_id:PROJECT,operation:OP,target_adapter:ADAPTER,idempotency_key:id,
   inputs:{prompt,draft:'',branch_policy:'isolated-draft-only'},approval:{required:true,policy:'owner-review'}};
  const posted=(await admin('/v1/tasks','POST',envelope)).task;
  if(posted?.task_id!==id||posted.status!=='blocked'||posted.project_id!==PROJECT||posted.target_adapter!==ADAPTER||posted.operation!==OP||posted.inputs?.prompt!==prompt||posted.inputs?.draft!==''||posted.inputs?.branch_policy!=='isolated-draft-only'||posted.approval?.required!==true)throw new Error('Unexpected draft receipt; Auto Next stopped');
  if(stopped())break;
  await admin('/v1/tasks/'+id+'/approve','POST',{actor:'local-studio-owner-auto-plan'});
  if(stopped())break;
  const built=await runOne(worker,{model,log,taskId:id});
  if(!built||built.failed)throw new Error('Draft worker failed; Auto Next stopped');
  const saved=(await admin('/v1/tasks/'+id)).task;
  const actual=saved?.outputs;
  const wanted=deterministic(prompt);
  if(saved?.task_id!==id||saved.status!=='succeeded'||actual?.liveSaveChanged!==false||actual.sha256!==built.sha256||actual.sha256!==createHash('sha256').update(JSON.stringify(actual.blueprint)).digest('hex')||!validateRoom(actual.blueprint,{unit:FAMILY_BUILD_UNIT}).ok||JSON.stringify(actual.blueprint.items.map(x=>x.catalogId).sort())!==JSON.stringify([...wanted].sort()))throw new Error('Draft validation receipt failed; Auto Next stopped');
  results.push(id); log('AUTO TEST PASS '+id+' ('+prompt+')');
 }
 return results;
}
