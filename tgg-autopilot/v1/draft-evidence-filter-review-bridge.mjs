/** Compose existing read-only Auto Next and Shipper results. No new reviewer or queue. */
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const repo='tggm803sc/tggm', pilot=720, target='main';
const id=x=>Number.isSafeInteger(x)&&x>0;
function exact(x, p, number){
  return x?.repository===repo&&x?.number===number&&x?.target===target&&
    x?.head===p.head&&x?.base===p.base&&x?.testedMerge===p.testedMerge;
}
// Policy IDs are pinned outside the packet. The caller must authenticate REST
// data and separately bind its review context to the tested integration.
function checkAi(packet,pins,number){
  const policy=pins.ai;
  if(!id(policy?.appId)||!id(policy?.actorId)||!['formal-review','required-check'].includes(policy.mode)||
     (policy.mode==='required-check'&&(typeof policy.name!=='string'||!policy.name.trim()||policy.name.length>150)))
    return 'trusted-ai-policy-missing';
  const candidate=packet?.candidate, evidence=packet?.aiEvidence;
  if(!id(candidate?.authorId)||!Array.isArray(candidate.contributorIds)||!candidate.contributorIds.every(id)||
     !Array.isArray(candidate.authoringAppIds)||!candidate.authoringAppIds.every(id))
    return 'ai-independence-unverified';
  if([candidate.authorId,...candidate.contributorIds].includes(policy.actorId)||
     candidate.authoringAppIds.includes(policy.appId))return 'ai-reviewer-was-author';
  if(!exact(evidence,pins,number)||evidence?.appId!==policy.appId||
     evidence.actorId!==policy.actorId||evidence.mode!==policy.mode)
    return 'ai-receipt-missing-or-stale';
  if(policy.mode==='formal-review'){
    if(evidence.source!=='github-pull-request-reviews'||!Array.isArray(evidence.events)||
       evidence.events.length>200||!evidence.events.length)return 'formal-ai-review-missing';
    const ids=new Set(), timestamps=new Set(), decisions=[];
    for(const row of evidence.events){
      if(row?.user?.id!==policy.actorId||row.user.type!=='Bot')continue;
      if(!['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(row.state))continue;
      const time=typeof row.submitted_at==='string'?Date.parse(row.submitted_at):NaN;
      if(!id(row.id)||!Number.isFinite(time)||!sha(row.commit_id)||ids.has(row.id)||timestamps.has(time))
        return 'formal-ai-review-invalid-or-ambiguous';
      ids.add(row.id);timestamps.add(time);decisions.push({row,time});
    }
    const latest=decisions.sort((a,b)=>b.time-a.time)[0]?.row;
    return latest?.state==='APPROVED'&&latest.commit_id===pins.head?null:'formal-exact-ai-approval-missing';
  }
  const check=evidence.check;
  if(evidence.source!=='github-required-check-run'||!id(check?.id)||check.app?.id!==policy.appId||
     check.name!==policy.name||check.head_sha!==pins.head||check.status!=='completed'||check.conclusion!=='success')
    return 'required-exact-ai-check-missing-or-failed';
  return null;
}
function onlyMissingHuman(report,allowed){
  return Array.isArray(report?.blockers)&&report.blockers.length===1&&allowed(report.blockers[0]);
}
export function reviewHandoff(packet, pins={}){
  const number=pins.number===undefined?pilot:pins.number;
  const aiLane=pins.ai!==undefined;
  const aiBlocker=aiLane?checkAi(packet,pins,number):null;
  const a=packet?.autoNext,s=packet?.shipper;
  const checks=[];
  if(!id(number)||![pins.head,pins.base,pins.testedMerge].every(sha)||!exact(packet?.candidate,pins,number)||
     packet.candidate.currentMain!==pins.base||packet.candidate.open!==true||packet.candidate.merged!==false)
    checks.push('candidate-pins-unverified');
  if(!exact(a,pins,number)||a?.report?.readOnly!==true||a.report.head!==pins.head)
    checks.push('auto-next-receipt-missing-or-stale');
  else if(a.report.status!=='evidence_complete'||!Array.isArray(a.report.blockers)||a.report.blockers.length){
    if(!aiLane||aiBlocker||a.report.status!=='held'||!onlyMissingHuman(a.report,b=>
      b?.reason==='independent_exact_head_review_missing'&&b.gate==='human_review'))checks.push('existing-auto-next-hold');
  }
  if(!exact(s,pins,number)||s?.report?.schema!=='tgg.shipper.v1'||
     s.report.number!==number||s.report.head!==pins.head||
     !['createsApproval','authorizesRelease','merged','deployed','mutated'].every(k=>s.report.did?.[k]===false))
    checks.push('shipper-receipt-missing-or-stale');
  else if(s.report.state!=='ready-for-protected-review'||!Array.isArray(s.report.blockers)||s.report.blockers.length||
    s.report.evidence?.tested!==true||s.report.evidence?.independentApproval!==true||
    s.report.evidence?.ownerShipInstruction!==true||s.report.evidence?.merged!==false||
    s.report.evidence?.liveVerified!==false)
    {
      if(!aiLane||aiBlocker||s.report.state!=='tested-on-hold'||!onlyMissingHuman(s.report,b=>b==='independent-approval-missing')||
        s.report.evidence?.tested!==true||s.report.evidence?.ownerShipInstruction!==true||
        s.report.evidence?.merged!==false||s.report.evidence?.liveVerified!==false)checks.push('existing-shipper-hold');
    }
  if(aiBlocker)checks.push(aiBlocker);
  return {schema:'tgg.review-bridge.v1',repository:repo,number:id(number)?number:null,
    reviewEvidence:aiLane?(aiBlocker?'ai-held':pins.ai.mode):'existing-review',state:checks.length?'hold':'handoff-only',
    blockers:checks,next:{role:'bonnie',destination:'existing-auto-next',
      action:checks.length?'record-existing-holds':'point-to-existing-protected-review'},
    approved:false,queued:false,merged:false,published:false,
    note:'Supplied receipts only. Does not collect, authenticate or recalculate either review, or change release state.'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2), [head,base,testedMerge]=args.splice(0,3);
    const opts={};
    while(args.length){
      const flag=args.shift();
      if(!['--pr','--ai-app','--ai-actor','--ai-review','--ai-check'].includes(flag)||Object.hasOwn(opts,flag))
        throw Error('invalid option');
      if(flag==='--ai-review')opts[flag]=true;
      else if(!args.length||args[0].startsWith('--'))throw Error('missing option value');
      else opts[flag]=args.shift();
    }
    for(const k of ['--pr','--ai-app','--ai-actor'])
      if(Object.hasOwn(opts,k)&&!(/^[1-9][0-9]*$/).test(opts[k]))throw Error('bad identifier');
    const aiLane=Object.keys(opts).some(k=>k.startsWith('--ai-'));
    if(aiLane&&(Boolean(opts['--ai-review'])===Boolean(opts['--ai-check'])))throw Error('one AI receipt mode required');
    const number=opts['--pr']?Number(opts['--pr']):undefined;
    const ai=aiLane?{appId:Number(opts['--ai-app']),actorId:Number(opts['--ai-actor']),
      mode:opts['--ai-review']?'formal-review':'required-check',name:opts['--ai-check']}:undefined;
    const chunks=[];let length=0;
    for await(const item of process.stdin){
      const piece=Buffer.isBuffer(item)?item:Buffer.from(item);
      if((length+=piece.length)>128*1024)throw Error('input too large');
      chunks.push(piece);
    }
    const r=reviewHandoff(JSON.parse(Buffer.concat(chunks).toString('utf8')),{head,base,testedMerge,number,ai});
    process.stdout.write(JSON.stringify(r,null,2)+'\n');process.exitCode=r.state==='hold'?1:0;
  }catch{
    process.stderr.write('TGG Review Bridge blocked: malformed snapshot or arguments.\n');process.exitCode=2;
  }
}
