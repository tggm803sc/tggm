/** Compose existing read-only Auto Next and Shipper results. No new reviewer or queue. */
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const repo='tggm803sc/tggm', number=720, target='main';
function exact(x, p){
  return x?.repository===repo&&x?.number===number&&x?.target===target&&
    x?.head===p.head&&x?.base===p.base&&x?.testedMerge===p.testedMerge;
}
export function reviewHandoff(packet, pins={}){
  const a=packet?.autoNext,s=packet?.shipper;
  const checks=[];
  if(![pins.head,pins.base,pins.testedMerge].every(sha)||!exact(packet?.candidate,pins)||
     packet.candidate.currentMain!==pins.base||packet.candidate.open!==true)
    checks.push('candidate-pins-unverified');
  if(!exact(a,pins)||a?.report?.readOnly!==true||a.report.head!==pins.head)
    checks.push('auto-next-receipt-missing-or-stale');
  else if(a.report.status!=='evidence_complete'||!Array.isArray(a.report.blockers)||a.report.blockers.length)
    checks.push('existing-auto-next-hold');
  if(!exact(s,pins)||s?.report?.schema!=='tgg.shipper.v1'||
     s.report.number!==number||s.report.head!==pins.head||
     !['createsApproval','authorizesRelease','merged','deployed','mutated'].every(k=>s.report.did?.[k]===false))
    checks.push('shipper-receipt-missing-or-stale');
  else if(s.report.state!=='ready-for-protected-review'||!Array.isArray(s.report.blockers)||s.report.blockers.length||
    s.report.evidence?.tested!==true||s.report.evidence?.independentApproval!==true||
    s.report.evidence?.ownerShipInstruction!==true||s.report.evidence?.merged!==false||
    s.report.evidence?.liveVerified!==false)
    checks.push('existing-shipper-hold');
  return {schema:'tgg.review-bridge.v1',repository:repo,number,state:checks.length?'hold':'handoff-only',
    blockers:checks,next:{role:'bonnie',destination:'existing-auto-next',
      action:checks.length?'record-existing-holds':'point-to-existing-protected-review'},
    approved:false,queued:false,merged:false,published:false,
    note:'Supplied receipts only. Does not collect, authenticate or recalculate either review, or change release state.'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(process.argv.length!==5)throw Error('three exact pins required');
    const chunks=[];let length=0;
    for await(const item of process.stdin){
      const piece=Buffer.isBuffer(item)?item:Buffer.from(item);
      if((length+=piece.length)>128*1024)throw Error('input too large');
      chunks.push(piece);
    }
    const [head,base,testedMerge]=process.argv.slice(2);
    const r=reviewHandoff(JSON.parse(Buffer.concat(chunks).toString('utf8')),{head,base,testedMerge});
    process.stdout.write(JSON.stringify(r,null,2)+'\n');process.exitCode=r.state==='hold'?1:0;
  }catch{
    process.stderr.write('TGG Review Bridge blocked: malformed snapshot or arguments.\n');process.exitCode=2;
  }
}
