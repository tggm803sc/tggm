import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;
const login=/^[a-z0-9-]{1,39}$/i;
const checkName=/^[A-Za-z0-9 .,:_/()-]{1,100}$/;
const profiles={
  'public-world':['integration'],
  'public-world-visual':['integration','nonblank-visuals'],
  'android-preview':['signed-apk','permissions-audit','verified-download'],
  'android-public':['integration','signed-apk','permissions-audit','verified-download','physical-android'],
};
const artifactTests=new Set(['verified-download','signed-apk']);
function rowProof(row,s) {
  if(row.commit!==s.head||row.confirmed!==true)return false;
  switch(row.kind){
    case 'integration': return row.base===s.base&&row.testedMerge===s.integration;
    case 'nonblank-visuals': return row.testedMerge===s.integration&&row.inspected===true&&
      ['bedroom','street','studio'].every(scene=>row.scenes?.includes(scene))&&row.mobileFallback===true;
    case 'signed-apk':return row.signatureVerified===true&&digest.test(row.sha256??'');
    case 'verified-download':return row.bytesVerified===true&&digest.test(row.sha256??'')&&row.actualSha256===row.sha256;
    case 'permissions-audit':return row.noUnexpectedPermissions===true;
    case 'emulator-offline-launch':return row.emulatorVerified===true&&row.offline===true&&row.menuPassed===true;
    case 'physical-android':return row.physicalDeviceVerified===true&&row.gameplayPassed===true;
    default:return false;
  }
}
export function reviewReleaseEvidence(s) {
  const identity=s&&sha.test(s.head??'')&&sha.test(s.base??'')&&login.test(s.prAuthor??'')&&
    Object.hasOwn(profiles,s.profile)&&Array.isArray(s.requiredChecks)&&s.requiredChecks.length>0&&
    s.requiredChecks.length<=100&&s.requiredChecks.every(x=>typeof x==='string'&&checkName.test(x))&&
    new Set(s.requiredChecks).size===s.requiredChecks.length;
  const findings=[];
  let operatorSummary=null;
  const add=(code,subject)=>findings.push(subject?{code,subject}:{code});
  const out=()=>({ schema:'tgg-release-evidence-review-v1',head:identity?s.head:null,
    state:findings.length?'hold':'complete-for-independent-gate',findings,operatorSummary,
    createsApproval:false,authorizesRelease:false,changesRepository:false });
  if(!identity){add('snapshot-incomplete');return out();}
  const publicTarget=s.profile!=='android-preview';
  if(publicTarget&&s.intendedPublic!==true)add('public-intent-missing');
  if(publicTarget&&(!sha.test(s.integration??'')||s.target!=='main'||s.readyForReview!==true))add('release-target-not-ready');
  if(s.includesPrivate===true||s.publicScopeVerified!==true&&publicTarget)add('scope-unverified-or-private');
  const all=Array.isArray(s.checks)?s.checks:[];
  for(const name of s.requiredChecks){
    const current=all.filter(x=>x?.name===name&&x?.head===s.head);
    if(!current.length){add('check-missing-on-head',name);continue;}
    // A snapshot must resolve latest attempts before presenting one result.
    if(current.length!==1){add('check-attempt-ambiguous',name);continue;}
    if(current[0].status!=='completed')add('check-pending',name);
    else if(current[0].conclusion!=='success')add('check-not-passed',name);
    else if(publicTarget&&current[0].testedMerge!==s.integration)add('check-stale-integration',name);
  }
  const proof=Array.isArray(s.proof)?s.proof:[];
  const recognized=new Map();
  for(const kind of profiles[s.profile]){
    const m=proof.filter(x=>x?.kind===kind&&rowProof(x,s));
    if(m.length!==1)add(m.length?'evidence-ambiguous':'evidence-missing',kind);
    else recognized.set(kind,m[0]);
  }
  if([...artifactTests].every(k=>recognized.has(k))&&
      recognized.get('signed-apk').sha256!==recognized.get('verified-download').sha256){
    add('download-differs-from-signed-apk');
  }
  const publicReview={independent:'not-required-for-this-private-preview'};
  operatorSummary={publicReview,android:null};
  if(s.profile.startsWith('android-')){
    const signed=recognized.get('signed-apk');
    const signedStatus=signed?'verified':proof.filter(x=>x?.kind==='signed-apk'&&rowProof(x,s)).length>1?'ambiguous':'missing';
    function packageStatus(kind){
      const matches=proof.filter(x=>x?.kind===kind&&rowProof(x,s));
      if(matches.length!==1)return matches.length?'ambiguous':'missing';
      if(!signed||!digest.test(matches[0].sha256??''))return 'unbound-to-signed-apk';
      return matches[0].sha256===signed.sha256?'verified-on-signed-apk':'different-apk';
    }
    operatorSummary.android={
      signedApk:signedStatus,
      checksumVerifiedDownload:packageStatus('verified-download'),
      offlineEmulatorMenu:packageStatus('emulator-offline-launch'),
      physicalGameplay:packageStatus('physical-android'),
    };
    if(s.profile==='android-public'&&recognized.has('physical-android')&&
        operatorSummary.android.physicalGameplay!=='verified-on-signed-apk'){
      add('physical-proof-not-bound-to-signed-apk');
    }
  }
  if(publicTarget){
    const rows=Array.isArray(s.reviews)?s.reviews:[];
    const latest=new Map();
    for(const row of rows){
      if(!login.test(row?.reviewer??'')||row?.source!=='github'||!Number.isSafeInteger(row.eventOrder))continue;
      if(!['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(row.state))continue;
      const k=row.reviewer.toLowerCase();
      const old=latest.get(k);
      if(!old||old.eventOrder<row.eventOrder)latest.set(k,row);
    }
    const v=[...latest.values()];
    const blocked=v.some(x=>x.state==='CHANGES_REQUESTED');
    const approved=v.some(x=>x.state==='APPROVED'&&x.commit===s.head&&x.human===true&&x.authorityVerified===true&&x.reviewer.toLowerCase()!==s.prAuthor.toLowerCase());
    publicReview.independent=blocked?'changes-requested':approved?'verified-on-exact-revision':'missing-on-exact-revision';
    if(blocked)add('changes-requested');
    if(!approved)add('independent-approval-missing');
  }
  return out();
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try {
    if(process.argv.length!==3)throw Error('one_snapshot_path_required');
    const bytes=await readFile(process.argv[2]);
    if(bytes.length>65536)throw Error('snapshot_too_large');
    console.log(JSON.stringify(reviewReleaseEvidence(JSON.parse(bytes)),null,2));
  } catch { console.error('TGG reviewer: missing, oversized, or malformed evidence snapshot.');process.exitCode=2; }
}
