import {createHash, randomUUID} from 'node:crypto';
import {renderBoard} from '../tgg-higgsfield/live-generator.mjs';

// Pure preview contract: no registration, filesystem, worker launch, or network call.
const operations = Object.freeze({blender:'blender.render.preview', unreal:'unreal.render.preview'});
const adapter = 'tgg-offline-render-review';
const scenes = Object.freeze({
  living_room: {brief:'Warm golden studio living room with dry courtyard', layout:['sofa facing screen','clear walkway','warm practical lighting']},
  streetscape: {brief:'Golden urban street with dry pavement', layout:['sidewalk continuity','readable door entrances','street trees']},
  studio: {brief:'Midnight urban studio with warm amber lighting', layout:['console and monitor sightline','clear booth access','acoustic treatment']}
});
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha256 = v => typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const sha = v => typeof v==='string' && /^[a-f0-9]{40}$/.test(v);
const project = v => typeof v==='string' && /^[a-z][a-z0-9-]{1,63}$/.test(v);
const exact = (v, keys) => v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
const own = (v,k) => Object.hasOwn(v,k);
const requireThat = (condition, reason) => {if(!condition) throw new Error(reason);};
const dimension = n => Number.isSafeInteger(n)&&n>=1&&n<=4096;

export function createCreativeDraft(input) {
  requireThat(exact(input,['project_id','build_sha','engine','scene','reference']), 'invalid_creative_input');
  requireThat(project(input.project_id)&&sha(input.build_sha)&&own(operations,input.engine)&&own(scenes,input.scene),'invalid_creative_scope');
  const ref=input.reference;
  requireThat(exact(ref,['sha256','width','height','format','rights'])&&sha256(ref.sha256)&&dimension(ref.width)&&dimension(ref.height)&&
    ['png','jpg'].includes(ref.format)&&['original','approved_reference'].includes(ref.rights),'invalid_reference_metadata');
  // No arbitrary imported paths. Real workers must independently resolve/check containment,
  // symlinks and hash from an isolated, read-only reference root.
  const reference={sha256:ref.sha256,width:ref.width,height:ref.height,format:ref.format,rights:ref.rights,
    relative_path:'references/'+ref.sha256+'.'+ref.format};
  const scene=scenes[input.scene];
  const board=renderBoard(scene.brief);
  const proposal={schema:'tgg.creative.preview.v1',project_id:input.project_id,build_sha:input.build_sha,
    engine:input.engine,scene:input.scene,reference,concept_board_sha256:board.sha256,
    layout:[...scene.layout],render:{width:960,height:540,frames:1,output_format:'png'},
    scope:'isolated_preview_only'};
  const proposal_sha256=hash(proposal);
  return {proposal,proposal_sha256,board,
    task:{schema:'tgg.connect.task.v1',task_id:randomUUID(),created_at:new Date().toISOString(),
      requested_by:'creative-preview-review',project_id:input.project_id,operation:operations[input.engine],
      target_adapter:adapter,idempotency_key:'creative-preview-'+proposal_sha256,
      inputs:{proposal,proposal_sha256,output_relative_path:'previews/'+proposal_sha256+'.png'},
      credential_refs:[],approval:{required:true,policy:'human_review_exact_creative_preview'}}};
}

// Validate an already claimed Connect task against a freshly regenerated canonical proposal.
// This is not an execution authorization or registration; a real worker needs scoped identity,
// exact approved build and staging roots, and must independently check reference bytes.
export function validateCreativeClaim(task, claimId) {
  requireThat(task?.schema==='tgg.connect.task.v1'&&task.status==='running'&&task.target_adapter===adapter&&
    task.claimed_by===adapter&&typeof claimId==='string'&&claimId.length>0&&task.claim_id===claimId&&
    Date.parse(task.lease_expires_at)>Date.now()&&task.approval?.required===true&&task.approval.approved===true&&
    typeof task.approval.approved_by==='string'&&!!task.approval.approved_by.trim()&&
    Number.isFinite(Date.parse(task.approval.approved_at))&&task.approval.policy==='human_review_exact_creative_preview'&&
    Array.isArray(task.credential_refs)&&task.credential_refs.length===0,'creative_claim_not_approved');
  const p=task.inputs?.proposal;
  requireThat(p?.reference&&exact(task.inputs,['proposal','proposal_sha256','output_relative_path']),'invalid_creative_task_inputs');
  const {sha256:refSha,width,height,format,rights}=p.reference;
  const expected=createCreativeDraft({project_id:p.project_id,build_sha:p.build_sha,engine:p.engine,scene:p.scene,
    reference:{sha256:refSha,width,height,format,rights}});
  requireThat(hash(p)===expected.proposal_sha256&&task.inputs.proposal_sha256===expected.proposal_sha256&&
    task.inputs.output_relative_path===expected.task.inputs.output_relative_path&&task.project_id===p.project_id&&
    task.operation===expected.task.operation&&task.idempotency_key===expected.task.idempotency_key,'creative_task_mismatch');
  return expected.proposal_sha256;
}

// Structural evidence matching only. Actual output bytes/hash, model/build identity,
// successful rendering and visual quality must still be independently verified.
export function matchCreativeReceipt(task, claimId, receipt) {
  const digest=validateCreativeClaim(task,claimId);
  requireThat(exact(receipt,['schema','task_id','claim_id','proposal_sha256','build_sha','engine','output_relative_path','output_sha256','status'])&&
    receipt.schema==='tgg.creative.render.receipt.v1'&&receipt.task_id===task.task_id&&receipt.claim_id===claimId&&
    receipt.proposal_sha256===digest&&receipt.build_sha===task.inputs.proposal.build_sha&&
    receipt.engine===task.inputs.proposal.engine&&receipt.output_relative_path===task.inputs.output_relative_path&&
    sha256(receipt.output_sha256)&&receipt.status==='rendered','creative_receipt_mismatch');
  return {metadata_matches:true,bytes_verified:false,visual_verified:false,play_tested:false};
}
