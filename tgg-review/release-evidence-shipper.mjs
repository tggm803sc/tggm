/** Read-only status guide for TGG's existing public World release queue. */
import { reviewReleaseEvidence } from './release-evidence.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA=/^[a-f0-9]{40}$/;
const PUBLIC_PROFILES=new Set(['public-world','public-world-visual']);
const authorCheckCodes=new Set(['independent-approval-missing','changes-requested']);
const isSha=x=>typeof x==='string'&&SHA.test(x);
const noAction=Object.freeze({createsApproval:false,authorizesRelease:false,merged:false,deployed:false,mutated:false});

function receiptMatches(x,s){
  return x?.repository===s.repository && x?.number===s.number && x?.target===s.evidence.target &&
    x?.head===s.evidence.head && x?.base===s.evidence.base;
}

export function shipperStatus(s){
  const invalid={schema:'tgg.shipper.v1',state:'hold',blockers:['snapshot-incomplete'],did:noAction};
  if(s?.repository!=='tggm803sc/tggm'||!Number.isSafeInteger(s.number)||s.number<1||
    !PUBLIC_PROFILES.has(s.evidence?.profile)||s.evidence.target!=='main')return invalid;
  const checked=reviewReleaseEvidence(s.evidence);
  if(checked.head===null)return invalid;
  const rawCodes=checked.findings.map(x=>x.code);
  const blockers=new Set(rawCodes);
  const seen=new Set();
  let ambiguous=false;
  for(const x of Array.isArray(s.evidence.reviews)?s.evidence.reviews:[]){
    if(x?.source!=='github'||typeof x.reviewer!=='string'||!Number.isSafeInteger(x.eventOrder)||
      !['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(x.state))continue;
    const key=x.reviewer.toLowerCase()+':'+x.eventOrder;
    if(seen.has(key))ambiguous=true;
    seen.add(key);
  }
  if(ambiguous)blockers.add('review-order-ambiguous');

  const merge=s.merge;
  const isMerged=receiptMatches(merge,s)&&merge.verified===true&&isSha(merge.commit);
  const mergeIsBound=isMerged&&merge.testedMerge===s.evidence.integration;
  const baseCurrent=isSha(s.currentMain)&&s.currentMain===s.evidence.base;
  if(!isMerged&&!baseCurrent)blockers.add('main-base-changed-or-unknown');
  const tested=rawCodes.every(c=>authorCheckCodes.has(c))&&(isMerged?mergeIsBound:baseCurrent);
  if(isMerged&&!mergeIsBound)blockers.add('merge-not-bound-to-tested-integration');
  if(s.merge!==undefined&&!isMerged)blockers.add('merge-receipt-unverified');
  const independent=!ambiguous&&checked.operatorSummary?.publicReview.independent==='verified-on-exact-revision';
  const ownerShip=receiptMatches(s.ship,s)&&s.ship.explicit===true&&s.ship.current===true&&s.ship.ownerVerified===true;
  if(!ownerShip)blockers.add('exact-owner-ship-instruction-missing');
  if(s.releaseHold!==false)blockers.add('release-hold-active-or-unknown');

  // Deployment is an observation, not an instruction, and refers to the actual merge SHA
  // (which may differ from the tested integration SHA for an ordinary squash merge).
  const d=s.deployment;
  const live=isMerged&&receiptMatches(d,s)&&d.commit===merge.commit&&d.channel==='github-pages'&&
    d.verified===true&&d.publicSmokePassed===true;
  if(isMerged&&!live)blockers.add('live-exact-commit-smoke-not-verified');
  if(!isMerged&&d!==undefined)blockers.add('deployment-without-verified-merge');
  const state=live?'live-verified':isMerged?'merged-not-live':blockers.size===0?'ready-for-protected-review':tested?'tested-on-hold':'hold';
  return {schema:'tgg.shipper.v1',number:s.number,head:s.evidence.head,state,
    evidence:{tested,independentApproval:independent,ownerShipInstruction:ownerShip,
      merged:isMerged,liveVerified:live},
    blockers:[...blockers],did:noAction,
    note:'Advisory receipt matching only. Receipts must be collected independently. This tool never approves, merges, or deploys.'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try {
    if(process.argv.length!==2)throw Error('use stdin');
    const chunks=[];let length=0;
    for await(const piece of process.stdin){
      if((length+=piece.length)>128*1024)throw Error('input-limit');
      chunks.push(piece);
    }
    const output=shipperStatus(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    process.stdout.write(JSON.stringify(output,null,2)+'\n');
    process.exitCode=output.state==='hold'||output.state==='tested-on-hold'||output.state==='merged-not-live'?1:0;
  }catch{
    process.stderr.write('TGG Shipper blocked: malformed or oversized release snapshot.\n');
    process.exitCode=2;
  }
}
