#!/usr/bin/env node
/**
 * Exact-head, read-only source walker. No shell, no source uploads, no
 * arbitrary execution, no token read. All reports redact matched code lines.
 */
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {eligibleSource,scanRepository,LIMITS} from './engine.mjs';
import {buildTrustQueue,previewSafeFix} from './fix-and-triage.mjs';
import {renderTrustDashboard} from './dashboard.mjs';
import {writeEvidenceManifest,sha256} from './evidence.mjs';

function argumentsOf(args){
  const opts={},valid=new Set(['--out','--review','--head']);
  while(args.length){
    const key=args.shift();
    if(!valid.has(key)||Object.hasOwn(opts,key)||!args.length)throw Error('trust_invalid_arguments');
    opts[key]=args.shift();
  }
  if(!opts['--out']||!opts['--review']||!opts['--head']||
    !/^[a-f0-9]{40}$/i.test(opts['--head']))throw Error('trust_exact_head_and_paths_required');
  return opts;
}
function git(args,{cwd=process.cwd(),binary=false}={}){
  return execFileSync('git',args,{cwd,encoding:binary?null:'utf8',
    env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'},
    timeout:30000,maxBuffer:10*1024*1024,stdio:['ignore','pipe','pipe']});
}
/** Read immutable tracked Git blobs, never mutable checkout file contents. */
export async function readTrackedSnapshot(root,expected){
  if(!/^[a-f0-9]{40}$/.test(expected))throw Error('trust_invalid_head');
  const cwd=await fs.realpath(root);
  const actual=git(['rev-parse','HEAD'],{cwd}).trim().toLowerCase();
  if(actual!==expected)throw Error('trust_stale_source_checkout');
  if(await fs.realpath(git(['rev-parse','--show-toplevel'],{cwd}).trim())!==cwd)
    throw Error('trust_repository_root_required');
  const treeBytes=git(['ls-tree','-r','-l','-z','--full-tree',expected],{cwd,binary:true});
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let listing;
  try{listing=decoder.decode(treeBytes);}catch{throw Error('trust_invalid_tree_encoding');}
  const entries=listing.split('\0').filter(Boolean).map(record=>{
    const m=record.match(/^(\d{6}) (blob|tree|commit) ([a-f0-9]{40})\s+(-|\d+)\t([\s\S]+)$/);
    if(!m)throw Error('trust_invalid_tree_record');
    return {mode:m[1],type:m[2],oid:m[3],size:m[4]==='-'?null:Number(m[4]),path:m[5]};
  }).sort((a,b)=>a.path.localeCompare(b.path));
  const files=[],skipped=[];
  let bytes=0;
  for(const entry of entries){
    const name=entry.path;
    if(!eligibleSource(name))continue;
    if(files.length>=LIMITS.maxFiles){skipped.push({path:name,reason:'file_count_limit'});continue;}
    if(entry.type!=='blob'||!['100644','100755'].includes(entry.mode)){
      skipped.push({path:name,reason:'unsupported_git_tree_entry'});continue;
    }
    if(!Number.isSafeInteger(entry.size)||entry.size<0)throw Error('trust_invalid_blob_size');
    if(entry.size>LIMITS.maxPerFileBytes){skipped.push({path:name,reason:'per_file_limit'});continue;}
    if(bytes+entry.size>LIMITS.maxTotalBytes){skipped.push({path:name,reason:'total_byte_limit'});continue;}
    const blob=git(['cat-file','blob',entry.oid],{cwd,binary:true});
    if(blob.length!==entry.size)throw Error('trust_blob_size_mismatch');
    // Verify actual bytes against the exact SHA-1 Git tree object identity.
    // No worktree reads, clean filters, repo commands or lazy network fetches.
    const digest=crypto.createHash('sha1').update('blob '+blob.length+'\0').update(blob).digest('hex');
    if(digest!==entry.oid)throw Error('trust_blob_identity_mismatch');
    let content;
    try{content=decoder.decode(blob);}catch{skipped.push({path:name,reason:'invalid_utf8'});continue;}
    if(content.includes('\0')){skipped.push({path:name,reason:'binary_content'});continue;}
    files.push({path:name,content});bytes+=blob.length;
  }
  // If the user moved HEAD during the scan, no new evidence may be issued.
  if(git(['rev-parse','HEAD'],{cwd}).trim().toLowerCase()!==expected)
    throw Error('trust_stale_source_checkout');
  return {files,skipped};
}
function mustBeWithin(root,file){
  const p=path.resolve(file),r=path.resolve(root);
  if(p===r||!p.startsWith(r+path.sep))throw Error('trust_output_outside_disposable_root');
  return p;
}
export async function main(argv=process.argv.slice(2)){
  const opts=argumentsOf([...argv]);
  const actualHead=git(['rev-parse','HEAD']).trim().toLowerCase();
  const expected=opts['--head'].toLowerCase();
  if(actualHead!==expected)throw Error('trust_stale_source_checkout');
  const root=await fs.realpath(process.cwd());
  const envRoot=process.env.TGG_TRUST_OUTPUT_ROOT;
  if(!envRoot||!path.isAbsolute(envRoot))throw Error('trust_disposable_root_required');
  const allowed=await fs.realpath(envRoot);
  const out=mustBeWithin(allowed,opts['--out']);
  // A fresh direct child avoids traversal through symlinked output parents.
  if(path.dirname(out)!==allowed)throw Error('trust_output_direct_child_required');
  const reviewPath=path.resolve(opts['--review']);
  if(!reviewPath.startsWith(allowed+path.sep))throw Error('trust_review_outside_disposable_root');
  const reviewInfo=await fs.lstat(reviewPath);
  if(!reviewInfo.isFile()||reviewInfo.isSymbolicLink()||reviewInfo.size>1024*1024)
    throw Error('trust_untrusted_review_file');
  if(await fs.realpath(reviewPath)!==reviewPath)throw Error('trust_untrusted_review_file');
  const reviewBytes=await fs.readFile(reviewPath);
  if(reviewBytes.length>1024*1024)throw Error('trust_untrusted_review_file');
  const review=JSON.parse(reviewBytes.toString('utf8'));
  const reviewInputSha256=sha256(reviewBytes);
  if(review?.schema!=='tgg.review.v1'||review?.change?.head!==expected)
    throw Error('trust_review_exact_head_mismatch');
  const {files,skipped}=await readTrackedSnapshot(root,expected);
  const scan=scanRepository({files,headSha:expected,review,skipped});
  const report={...scan,source:{...scan.source,snapshot:'immutable-git-head-blobs',workingTreeRead:false}};
  const queue=buildTrustQueue(report,review);
  const fixes=[];
  for(const finding of report.findings.filter(x=>x.rule==='workflow-write-all').slice(0,5)){
    const file=files.find(x=>x.path===finding.path);
    try{fixes.push(previewSafeFix({finding,content:file?.content,headSha:expected}));}
    catch{/* a drifted proposal is not safe to suggest */}
  }
  await fs.mkdir(out,{mode:0o700});
  const realOut=await fs.realpath(out);
  if(realOut!==out)throw Error('trust_output_symlink_forbidden');
  const artifacts={
    'security-report.json':report,
    'triage-queue.json':queue,
    'dependency-inventory.json':{
      schema:'tgg.trust.sbom-inventory.v1',
      sourceHeadSha:expected,components:report.dependencies.inventory,coverage:report.dependencies.coverage,
      vulnerabilityDatabaseChecked:false,notCycloneDxOrSpdx:true},
    'fix-previews.json':{schema:'tgg.trust.fixes.v1',fixes,changesApplied:0,ownerApproved:false},
  };
  const markdown=[
    '# TGG Trust Studio — owner-gated review',
    '',
    '- Exact head: `'+expected+'`',
    '- Scanner completed: yes (not proof of code safety)',
    '- Scanned text files: '+report.coverage.scanned,
    '- Static coverage partial: '+(!report.coverage.complete),
    '- Static findings: '+report.findings.length,
    '- High / critical signals: '+report.risk.highOrCriticalSignals,
    '- Package inventory entries: '+report.dependencies.total,
    '- Dependency evidence: '+report.dependencies.coverage.status,
    '- Source bytes: immutable Git head blobs (working tree not read)',
    '- PR review signals: '+review.findings.length,
    '- Fix previews: '+fixes.length+' (none applied)',
    '- Exploits proven: 0; live tests executed: 0; CVE feed queried: 0',
    '',
    'No automatic approval, merging, deployments, provider calls, Studio startup or live-save changes.',
    'Review the JSON + offline HTML and obtain independent sign-off before release.',
    '',
  ].join('\n');
  for(const [name,value] of Object.entries(artifacts))
    await fs.writeFile(path.join(out,name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
  await fs.writeFile(path.join(out,'index.html'),
    renderTrustDashboard({report,review,queue,fixes}),{flag:'wx',mode:0o600});
  await fs.writeFile(path.join(out,'summary.md'),markdown,{flag:'wx',mode:0o600});
  const manifestReceipt=await writeEvidenceManifest(out,{headSha:expected,reportStatus:report.status,reviewInputSha256});
  if(process.env.GITHUB_STEP_SUMMARY)
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,markdown);
  console.log('TGG_TRUST_STUDIO',JSON.stringify({
    sha:expected,status:report.status,scanned:report.coverage.scanned,
    skipped:report.coverage.skipped,findings:report.findings.length,
    dependencies:report.dependencies.total,prFindings:review.findings.length,
    proposedFixes:fixes.length,ownerApproved:false,autoMerged:false,
    evidenceManifestSha256:manifestReceipt.manifestSha256,dependencyEvidence:report.dependencies.coverage.status,
    providerCalls:0,sourceUploads:0,
  }));
  return {report,queue,fixes,manifestReceipt};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  main().catch(error=>{console.error('TGG_TRUST_BLOCKED',String(error.message||error).slice(0,180));process.exitCode=1;});
}
