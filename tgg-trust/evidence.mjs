/**
 * TGG Trust Studio evidence: offline byte-identity verification only.
 * A manifest is not a signature or an independent approval. Verify it against
 * an externally pinned digest from a trusted collector; never auto-promote.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

export const ARTIFACTS=Object.freeze([
  'dependency-inventory.json','fix-previews.json','index.html','security-report.json','summary.md','triage-queue.json'
]);
const MANIFEST='evidence-manifest.json',MAX_ARTIFACT=16*1024*1024,MAX_MANIFEST=64*1024;
const SHA=/^[a-f0-9]{40}$/,HASH=/^[a-f0-9]{64}$/;
const REPORT_STATES=new Set(['REVIEW_INCOMPLETE','SECURITY_REVIEW_REQUIRED','NO_HIGH_STATIC_SIGNAL']);
export const sha256=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const fail=()=>{throw Error('trust_evidence_invalid_or_tampered');};
const need=condition=>{if(!condition)fail();};

async function fixedDirectory(dir){
  const absolute=path.resolve(dir),stat=await fs.lstat(absolute);
  need(stat.isDirectory()&&!stat.isSymbolicLink()&&await fs.realpath(absolute)===absolute);
  return absolute;
}
async function exactFileSet(dir,withManifest){
  const expected=[...ARTIFACTS,...(withManifest?[MANIFEST]:[])].sort();
  const entries=await fs.readdir(dir,{withFileTypes:true});
  need(entries.every(e=>e.isFile()&&!e.isSymbolicLink()));
  need(isDeepStrictEqual(entries.map(e=>e.name).sort(),expected));
}
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
async function readRegular(dir,name,limit=MAX_ARTIFACT){
  const full=path.join(dir,name),before=await fs.lstat(full,{bigint:true});
  need(before.isFile()&&!before.isSymbolicLink()&&before.size<=BigInt(limit)&&await fs.realpath(full)===full);
  const handle=await fs.open(full,constants.O_RDONLY|(constants.O_NOFOLLOW||0));
  try{
    const opened=await handle.stat({bigint:true});need(same(before,opened));
    const bytes=Buffer.alloc(Number(opened.size));
    let got=0;
    while(got<bytes.length){
      const {bytesRead}=await handle.read(bytes,got,bytes.length-got,got);
      need(bytesRead>0);got+=bytesRead;
    }
    const after=await handle.stat({bigint:true}),current=await fs.lstat(full,{bigint:true});
    need(same(opened,after)&&same(after,current)&&bytes.length===Number(after.size));
    return bytes;
  }finally{await handle.close();}
}
function inspectJson(bytes){
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{fail();}
}
function checkReportBindings(files,{headSha,reportStatus}){
  const report=inspectJson(files['security-report.json']);
  const queue=inspectJson(files['triage-queue.json']);
  const inventory=inspectJson(files['dependency-inventory.json']);
  const fixes=inspectJson(files['fix-previews.json']);
  need(report?.schema==='tgg.trust.v1'&&report.source?.headSha===headSha&&
    report.source.snapshot==='immutable-git-head-blobs'&&report.source.workingTreeRead===false&&
    report.source.readOnly===true&&report.source.networkCalls===0&&report.source.sourceUploads===0&&
    report.source.executedUntrustedProjectCode===false&&report.status===reportStatus&&REPORT_STATES.has(reportStatus));
  need(report?.risk?.requiresHumanReview===true&&report.risk.fixesApplied===0&&
    report.approval?.ownerApproved===false&&report.approval.readyToMerge===false&&
    report.approval.merge===false&&report.approval.deploy===false&&report.approval.liveScanning===false&&report.approval.studioStartup===false);
  need(report.dependencies?.cveDatabaseConsulted===false&&report.dependencies.malwareTested===false&&
    report.capabilities?.liveCVEVerification===false&&report.capabilities.pentestExecuted===false&&
    report.capabilities.cloudLiveVerification===false&&report.capabilities.autofixMerged===false);
  if(reportStatus==='NO_HIGH_STATIC_SIGNAL')
    need(report.coverage?.complete===true&&report.risk.highOrCriticalSignals===0&&report.dependencies.coverage?.status!=='HOLD');
  need(queue?.schema==='tgg.trust.queue.v1'&&queue.status==='ADVISORY_NOT_APPROVED'&&
    queue.approvals?.owner===false&&queue.approvals.reviewer===false&&queue.approvals.merge===false&&queue.approvals.deploy===false&&
    queue.automation?.autoFixApply===false&&queue.automation.autoApprove===false&&queue.automation.autoPRCreation===false);
  need(inventory?.schema==='tgg.trust.sbom-inventory.v1'&&inventory.sourceHeadSha===headSha&&
    inventory.vulnerabilityDatabaseChecked===false&&inventory.notCycloneDxOrSpdx===true&&
    isDeepStrictEqual(inventory.coverage,report.dependencies.coverage)&&
    isDeepStrictEqual(inventory.components,report.dependencies.inventory));
  need(fixes?.schema==='tgg.trust.fixes.v1'&&fixes.changesApplied===0&&fixes.ownerApproved===false&&Array.isArray(fixes.fixes)&&
    fixes.fixes.every(f=>f.sourceHeadSha===headSha&&f.status==='PENDING_OWNER_REVIEW'&&
      f.changesApplied===0&&f.ownerApproved===false&&f.branchCreated===false&&f.mergePermitted===false&&f.deployPermitted===false));
}
export async function writeEvidenceManifest(dir,{headSha,reportStatus,reviewInputSha256}={}){
  need(SHA.test(headSha)&&REPORT_STATES.has(reportStatus)&&HASH.test(reviewInputSha256));
  const absolute=await fixedDirectory(dir);await exactFileSet(absolute,false);
  const files={},rows=[];
  for(const name of ARTIFACTS){const bytes=await readRegular(absolute,name);files[name]=bytes;rows.push({name,bytes:bytes.length,sha256:sha256(bytes)});}
  checkReportBindings(files,{headSha,reportStatus});
  const manifest={schema:'tgg.trust.evidence.v1',headSha,reportStatus,reviewInputSha256,files:rows,
    integrityOnly:true,ownerApproved:false,mergePermitted:false,deployPermitted:false};
  const encoded=Buffer.from(JSON.stringify(manifest,null,2)+'\n');
  await fs.writeFile(path.join(absolute,MANIFEST),encoded,{flag:'wx',mode:0o600});
  return {manifestSha256:sha256(encoded),files:rows.length,reportStatus,ownerApproved:false};
}
export async function verifyEvidence(dir,{headSha,manifestSha256}={}){
  need(SHA.test(headSha)&&HASH.test(manifestSha256));
  const absolute=await fixedDirectory(dir);await exactFileSet(absolute,true);
  const bytes=await readRegular(absolute,MANIFEST,MAX_MANIFEST);
  need(sha256(bytes)===manifestSha256);
  const manifest=inspectJson(bytes);
  need(manifest?.schema==='tgg.trust.evidence.v1'&&manifest.headSha===headSha&&REPORT_STATES.has(manifest.reportStatus)&&
    HASH.test(manifest.reviewInputSha256)&&manifest.integrityOnly===true&&manifest.ownerApproved===false&&manifest.mergePermitted===false&&manifest.deployPermitted===false);
  need(Array.isArray(manifest.files)&&manifest.files.length===ARTIFACTS.length&&
    isDeepStrictEqual(manifest.files.map(x=>x?.name),ARTIFACTS));
  const files={};
  for(const row of manifest.files){
    need(Number.isSafeInteger(row.bytes)&&row.bytes>=0&&HASH.test(row.sha256));
    const artifact=await readRegular(absolute,row.name);
    need(artifact.length===row.bytes&&sha256(artifact)===row.sha256);files[row.name]=artifact;
  }
  checkReportBindings(files,{headSha,reportStatus:manifest.reportStatus});
  await exactFileSet(absolute,true);
  return {schema:'tgg.trust.evidence-verification.v1',headSha,manifestSha256,integrity:'VERIFIED_BYTES_ONLY',
    reportStatus:manifest.reportStatus,releaseStatus:'HOLD_OWNER_REVIEW',files:ARTIFACTS.length,
    externallyPinnedManifestRequired:true,ownerApproved:false,readyToMerge:false,deployPermitted:false};
}
function argsOf(args){
  const opts={},allow=new Set(['--dir','--head','--manifest-sha256']);
  while(args.length){const name=args.shift();need(allow.has(name)&&!Object.hasOwn(opts,name)&&args.length>0);opts[name]=args.shift();}
  need(opts['--dir']&&opts['--head']&&opts['--manifest-sha256']);return opts;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  try{
    const args=argsOf(process.argv.slice(2));
    const receipt=await verifyEvidence(args['--dir'],{headSha:args['--head'],manifestSha256:args['--manifest-sha256']});
    console.log('TGG_TRUST_EVIDENCE',JSON.stringify(receipt));
  }catch{console.error('TGG_TRUST_EVIDENCE_HOLD');process.exitCode=1;}
}
