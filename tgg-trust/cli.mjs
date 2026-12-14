#!/usr/bin/env node
/**
 * Exact-head, read-only source walker. No shell, no source uploads, no
 * arbitrary execution, no token read. All reports redact matched code lines.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {eligibleSource,scanRepository,LIMITS} from './engine.mjs';
import {buildTrustQueue,previewSafeFix} from './fix-and-triage.mjs';
import {renderTrustDashboard} from './dashboard.mjs';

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
function git(args){
  return execFileSync('git',args,{cwd:process.cwd(),encoding:'utf8',
    timeout:30000,maxBuffer:10*1024*1024,stdio:['ignore','pipe','pipe']});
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
  const reviewPath=path.resolve(opts['--review']);
  if(!reviewPath.startsWith(allowed+path.sep))throw Error('trust_review_outside_disposable_root');
  const reviewInfo=await fs.lstat(reviewPath);
  if(!reviewInfo.isFile()||reviewInfo.isSymbolicLink()||reviewInfo.size>1024*1024)
    throw Error('trust_untrusted_review_file');
  const review=JSON.parse(await fs.readFile(reviewPath,'utf8'));
  if(review?.schema!=='tgg.review.v1'||review?.change?.head!==expected)
    throw Error('trust_review_exact_head_mismatch');
  const names=git(['ls-files','-z','--cached','--']).split('\0').filter(Boolean).sort();
  const files=[],skipped=[];
  for(const name of names){
    if(!eligibleSource(name))continue;
    if(files.length>=LIMITS.maxFiles){
      skipped.push({path:name,reason:'file_count_limit'});continue;
    }
    const absolute=path.resolve(root,name);
    if(!absolute.startsWith(root+path.sep)){skipped.push({path:name,reason:'outside_repo'});continue;}
    try{
      const stat=await fs.lstat(absolute);
      if(!stat.isFile()||stat.isSymbolicLink()){skipped.push({path:name,reason:'not_regular_file'});continue;}
      if(stat.size>LIMITS.maxPerFileBytes){skipped.push({path:name,reason:'per_file_limit'});continue;}
      const real=await fs.realpath(absolute);
      if(!real.startsWith(root+path.sep)){skipped.push({path:name,reason:'symlink_path_component'});continue;}
      const content=await fs.readFile(real,'utf8');
      if(content.includes('\0')){skipped.push({path:name,reason:'binary_content'});continue;}
      files.push({path:name,content});
    }catch(e){
      if(e.code==='ENOENT'){skipped.push({path:name,reason:'missing_after_checkout'});continue;}
      throw e;
    }
  }
  const report=scanRepository({files,headSha:expected,review,skipped});
  const queue=buildTrustQueue(report,review);
  const fixes=[];
  for(const finding of report.findings.filter(x=>x.rule==='workflow-write-all').slice(0,5)){
    const file=files.find(x=>x.path===finding.path);
    try{fixes.push(previewSafeFix({finding,content:file?.content,headSha:expected}));}
    catch{/* a drifted proposal is not safe to suggest */}
  }
  await fs.mkdir(out,{recursive:true,mode:0o700});
  const realOut=await fs.realpath(out);
  if(realOut!==out)throw Error('trust_output_symlink_forbidden');
  const artifacts={
    'security-report.json':report,
    'triage-queue.json':queue,
    'dependency-inventory.json':{
      schema:'tgg.trust.sbom-inventory.v1',
      sourceHeadSha:expected,components:report.dependencies.inventory,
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
  if(process.env.GITHUB_STEP_SUMMARY)
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,markdown);
  console.log('TGG_TRUST_STUDIO',JSON.stringify({
    sha:expected,status:report.status,scanned:report.coverage.scanned,
    skipped:report.coverage.skipped,findings:report.findings.length,
    dependencies:report.dependencies.total,prFindings:review.findings.length,
    proposedFixes:fixes.length,ownerApproved:false,autoMerged:false,
    providerCalls:0,sourceUploads:0,
  }));
  return {report,queue,fixes};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  main().catch(error=>{console.error('TGG_TRUST_BLOCKED',String(error.message||error).slice(0,180));process.exitCode=1;});
}
