import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export const manifest = JSON.parse(readFileSync(new URL('./baseline.json', import.meta.url)));
export const branch = 'star/release-assurance-101-110-20261224';
export const ownPaths = ['tools/star-release-assurance/', '.github/workflows/star-release-assurance.yml'];
const profiles = Object.keys(manifest.profiles);
const statuses = ['passed','failed','untested'];
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const id = x => typeof x === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(x);
const exactKeys = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k));
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const require = (condition, message) => { if (!condition) throw Error(message); };
const key = r => r.profile + ':' + r.id;
const canonical = new Map(profiles.flatMap(profile => manifest.checks.map(c => [key({...c,profile}),{...c,profile}])));
require(canonical.size === 172 && manifest.checks.length === 43, 'manifest must contain 172 unique rows');

export function allowedPath(path) {
  return typeof path === 'string' && /^[a-zA-Z0-9._/-]+$/.test(path) &&
    !path.split('/').some(p=>!p || p==='.' || p==='..') &&
    ownPaths.some(p=>p.endsWith('/') ? path.startsWith(p) : path===p);
}

// Only the dedicated branch and explicit new paths may be claimed. No Git commands.
export function validateClaim(claim, active = []) {
  require(claim?.worker === 'star-release-assurance' && claim.branch === branch, 'unowned branch or worker');
  require(sha(claim.baseSha) && Array.isArray(claim.paths) && claim.paths.length > 0 &&
    claim.paths.every(allowedPath) && new Set(claim.paths).size === claim.paths.length,'invalid write scope');
  require(Array.isArray(active),'active claims required');
  for (const other of active) {
    require(typeof other?.branch === 'string' && typeof other.worker === 'string' &&
      Array.isArray(other.paths) && other.paths.every(p=>typeof p==='string' && p.length>0),'invalid active claim');
    require(other.branch !== claim.branch && other.worker !== claim.worker,'duplicate branch or worker');
    for (const a of claim.paths) for (const b of other.paths) {
      const aa=a.replace(/\/$/,'').toLowerCase(), bb=b.replace(/\/$/,'').toLowerCase();
      require(!(aa===bb || aa.startsWith(bb+'/') || bb.startsWith(aa+'/')),'overlapping worker path');
    }
  }
  return true;
}

// The receipt MUST be supplied from independently trusted CI metadata, not by a scorecard.
export function evaluateBrowser(bytes, receipt, expectedSha) {
  require(Buffer.isBuffer(bytes) && bytes.length<=2_000_000,'scorecard must be bounded raw bytes');
  require(sha(expectedSha) && receipt?.candidate_sha === expectedSha && sha(receipt.execution_sha) &&
    Number.isSafeInteger(receipt.run_id) && receipt.run_id>0 && Number.isSafeInteger(receipt.artifact_id) &&
    receipt.artifact_id>0 && receipt.scope==='synthetic-browser' && receipt.repository===manifest.repository &&
    receipt.status==='completed' && ['success','failure'].includes(receipt.conclusion) &&
    digest(receipt.scorecard_sha256) && hash(bytes)===receipt.scorecard_sha256,'untrusted, stale or corrupt receipt');
  const r=JSON.parse(bytes);
  require(r.version===1 && r.mode==='scene-bank' && r.inProgress===false && r.setupError===null &&
    r.physicalDevicesTested===false && r.renderer==='SwiftShader' &&
    typeof r.engine==='string' && r.engine.startsWith('Chromium'),'invalid report scope or incomplete run');
  require(exactKeys(r.profiles,profiles),'invalid profiles');
  for (const p of profiles) {
    const spec=manifest.profiles[p];
    require(exactKeys(r.profiles[p],Object.keys(spec)) && Object.entries(spec).every(([k,v])=>r.profiles[p][k]===v),'profile definition changed: '+p);
  }
  require(Array.isArray(r.rows) && r.rows.length===172,'expected 172 rows');
  const seen=new Set(), summary={passed:0,failed:0,untested:0}, regressions=[];
  const byProfile=Object.fromEntries(profiles.map(p=>[p,{passed:0,failed:0,untested:0}]));
  for (const row of r.rows) {
    require(row && typeof row.id==='string' && typeof row.profile==='string','invalid row');
    const k=key(row), expected=canonical.get(k);
    require(expected && row.id===expected.id && row.profile===expected.profile &&
      row.tier===expected.tier && row.scene===expected.scene && !seen.has(k) && statuses.includes(row.status),'unknown, altered or duplicate check: '+k);
    seen.add(k); summary[row.status]++; byProfile[row.profile][row.status]++;
    if (row.status!=='passed') regressions.push({profile:row.profile,id:row.id,status:row.status});
  }
  require(exactKeys(r.summary,statuses) && statuses.every(s=>r.summary[s]===summary[s]),'score totals disagree');
  return {summary,byProfile,regressions,passPercent:Math.round(summary.passed/172*10000)/100,
    complete:receipt.conclusion==='success' && summary.passed===172,scope:'synthetic-browser',candidateSha:expectedSha,runId:receipt.run_id};
}

export function baselineReceipt() {
  return {...manifest.baseline,repository:manifest.repository,status:'completed',conclusion:'success'};
}

// Deliberately narrow new interchange contract for disposable QA probes, not a career-save schema.
export function validateProbe(p) {
  require(exactKeys(p,['version','scope','engine','commit','scene','revision','position','objects']),'probe keys');
  require(p.version===1 && p.scope==='disposable-qa' && ['browser','unreal'].includes(p.engine) &&
    sha(p.commit) && id(p.scene) && Number.isSafeInteger(p.revision) && p.revision>=0,'probe identity');
  require(exactKeys(p.position,['x','y','z']) && Object.values(p.position).every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7),'probe position');
  require(Array.isArray(p.objects)&&p.objects.length<=500 && p.objects.every(id) && new Set(p.objects).size===p.objects.length,'probe objects');
  return {scene:p.scene,revision:p.revision,position:{x:p.position.x,y:p.position.y,z:p.position.z},objects:[...p.objects].sort()};
}
export function compareProbes(web,native,{browserSha,nativeSha}) {
  require(sha(browserSha)&&sha(nativeSha)&&web?.engine==='browser'&&native?.engine==='unreal'&&
    web.commit===browserSha&&native.commit===nativeSha,'incorrect engine or commit');
  assert.deepStrictEqual(validateProbe(web),validateProbe(native),'cross-engine QA snapshot differs');
  return true;
}

// Generate only a disposable fixture identifier. Never accepts paths or accesses saves.
export function qaFixtureId(identifier) {
  require(id(identifier) && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(identifier),'unsafe QA identifier');
  return 'tgg-qa-' + identifier;
}

// Independent receipt-replay audit for the controller worker, not a lock implementation.
export function auditRecovery(events, maxRetries=3) {
  require(Array.isArray(events)&&events.length>0&&events.length<=1000 &&
    Number.isInteger(maxRetries)&&maxRetries>=1&&maxRetries<=10,'invalid recovery trace');
  let fence=0, owner=null, step=null, retries=0, state='idle', lease=0, lastTime=-1;
  for (const e of events) {
    require(e && Number.isSafeInteger(e.at) && e.at>=0 && e.at>=lastTime && id(e.owner) &&
      Number.isSafeInteger(e.fence) && id(e.step),'invalid event');
    lastTime=e.at;
    require(!['blocked','complete'].includes(state),'terminal state cannot advance');
    if(e.type==='claim') {
      require((state==='idle'||e.at>=lease)&&e.fence===fence+1 &&
        Number.isSafeInteger(e.leaseUntil)&&e.leaseUntil>e.at && (step===null||step===e.step),'unsafe claim or restart');
      fence=e.fence; owner=e.owner; step=e.step; lease=e.leaseUntil; state='active'; continue;
    }
    require(state==='active' && e.owner===owner && e.fence===fence && e.step===step&&e.at<lease,'stale writer or expired lease');
    if(e.type==='heartbeat') {require(Number.isSafeInteger(e.leaseUntil)&&e.leaseUntil>lease,'heartbeat must extend lease');lease=e.leaseUntil;}
    else if(e.type==='failure') {retries++; if(retries>=maxRetries) state='blocked';}
    else if(e.type==='complete') {require(digest(e.receiptSha256),'missing receipt digest');state='complete';}
    else throw Error('invalid transition');
  }
  return {state,step,fence,retries,owner};
}

// Readiness keeps browser emulation, native and physical gates separate.
// No self-declared native/physical evidence can unlock this advisory report.
export function readiness(candidateSha,browserResult) {
  require(sha(candidateSha),'candidate SHA required');
  const browser=browserResult?.candidateSha===candidateSha&&browserResult.complete===true&&
    browserResult.scope==='synthetic-browser' ? 'PASS' : 'PENDING';
  return {candidateSha,release:'HOLD',gates:{browser,nativeStartup:'PENDING_INDEPENDENT_EVIDENCE',
    nativeGameplay:'PENDING',windowsPackage:'PENDING',androidPhysical:'PENDING',tvPhysical:'PENDING',
    xboxPhysical:'PENDING',exit65ContinuousTravel:'PENDING',personalSaveIsolationRuntime:'PENDING'}};
}
