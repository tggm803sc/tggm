import {readFileSync} from 'node:fs';
import {inspectStack} from '../stack/report.mjs';
export const pins = JSON.parse(readFileSync(new URL('./pins.json', import.meta.url),'utf8'));
const sha=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const required=(value,message)=>{if(!value)throw new TypeError(message);};
const product=['stack','seat','sign'];
const statuses=new Set(['pass','fail','pending','skipped','neutral','cancelled']);
const checkValid=c=>c&&sha(c.headSha)&&sha(c.baseSha)&&typeof c.name==='string'&&statuses.has(c.status);
export function inspectMerger(snapshot,lock=pins) {
  required(snapshot?.schema==='tgg.merger.snapshot.v1'&&snapshot.repository===lock.repository,'Invalid compatibility snapshot.');
  const blockers=[], stage=snapshot.combination??{}, live=snapshot.live??{};
  for(const [key,pin] of Object.entries(lock.pins)){
    if(live[key]!==pin.sha) blockers.push('stale_input:'+key);
    if(stage.inputs?.[key]!==pin.sha) blockers.push('stale_combination_input:'+key);
  }
  if(!sha(live.combined)||stage.headSha!==live.combined) blockers.push('stale_combination_head');
  if(stage.conflicts!==false) blockers.push(stage.conflicts===true?'conflict':'conflict_check_missing');
  if(stage.ancestry!==true) blockers.push('ancestry_missing_or_failed');
  if(stage.exactBlobs!==true) blockers.push('candidate_blob_mismatch');
  const separate=[];
  for(const key of product){
    const origin=snapshot.components?.[key]??{}, pin=lock.pins[key];
    const provided=Array.isArray(origin.checks)?origin.checks:[], check=pin.check;
    const observations=provided.filter(c=>c.run===check.run&&checkValid(c));
    const {layers:[report]}=inspectStack({schema:'tgg.pr-stack.v1',repository:lock.repository,
      trunk:{branch:lock.pins.trunk.branch,sha:lock.pins.trunk.sha},
      layers:[{number:pin.number,headRepo:lock.repository,baseRepo:lock.repository,head:pin.branch,
        base:lock.pins.trunk.branch,headSha:pin.sha,baseSha:origin.baseSha??lock.pins.trunk.sha,
        state:'open',draft:true,requiredChecks:[check.name],checks:observations,review:{state:'unknown'}}]});
    for(const b of report.blockers) if(b!=='draft'&&b!=='review_unknown') blockers.push(key+':'+b);
    if(origin.baseSha!==lock.pins.trunk.sha) blockers.push('component_base_missing_or_stale:'+key);
    separate.push({component:key,number:pin.number,run:check.run,releaseBlockers:report.blockers});
  }
  const combined=Array.isArray(stage.checks)?stage.checks:[];
  for(const name of lock.combinedChecks){
    const seen=combined.filter(c=>checkValid(c)&&c.name===name&&c.headSha===stage.headSha&&c.baseSha===lock.pins.trunk.sha);
    if(!seen.length) blockers.push('missing_or_stale_combined_check:'+name);
    else if(seen.length!==1) blockers.push('ambiguous_combined_check:'+name);
    else if(seen[0].status!=='pass') blockers.push('combined_check_'+seen[0].status+':'+name);
  }
  return {schema:'tgg.merger.receipt.v1',repository:lock.repository,status:blockers.length?'blocked':'compatible_for_exact_inputs',
    observedAt:snapshot.observedAt??null,inputs:Object.fromEntries(Object.entries(lock.pins).map(([id,p])=>[id,p.sha])),
    headSha:stage.headSha??null,blockers,components:separate,combinedChecks:lock.combinedChecks,
    advisoryOnly:true,releaseAuthorized:false,independentReviewRequired:true};
}
