#!/usr/bin/env node
/**
 * Reads a Git diff with fixed git argv; never executes issue/PR content.
 * Only compact findings are written; diff content is not persisted.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {publicPath,reviewSnapshot,reviewMarkdown} from './engine.mjs';
import {reviewGuide,guideMarkdown} from './guide.mjs';

const SHA=/^[a-f0-9]{40}$/i;
function parseArgs(argv){
  const params={},map={'--base':'base','--head':'head','--out':'out','--previous':'previous'};
  while(argv.length){
    const key=argv.shift();
    if(!map[key]||!argv.length||Object.hasOwn(params,map[key]))throw new Error('invalid_review_arguments');
    params[map[key]]=argv.shift();
  }
  if(!SHA.test(params.base||'')||!SHA.test(params.head||'')||!params.out)
    throw new Error('review_sha_and_output_required');
  return params;
}
function git(args,opts={}){
  return execFileSync('git',['--literal-pathspecs',...args],{
    cwd:process.cwd(),env:{...process.env,GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'},encoding:'utf8',maxBuffer:3*1024*1024,
    timeout:30_000,stdio:['ignore','pipe','pipe'],...opts
  });
}
function listChangedFiles(base,head){
  const raw=git(['diff','--name-status','--no-renames','-z',base,head]);
  const tokens=raw.split('\0').filter(Boolean),entries=[];
  for(let i=0;i<tokens.length;i+=2){
    const status=tokens[i],name=tokens[i+1];
    if(!status||!name||! /^[ACDMRTUXB]$/.test(status[0]))
      throw new Error('review_unexpected_git_diff');
    entries.push({status,path:publicPath(name)});
  }
  return entries;
}
function numstat(base,head){
  const raw=git(['diff','--numstat','--no-renames','-z',base,head]);
  const sizes=new Map();
  for(const token of raw.split('\0')){
    if(!token)continue;
    const match=token.match(/^(\d+|-)\t(\d+|-)\t([\s\S]+)$/);
    if(!match)throw new Error('review_invalid_git_numstat');
    sizes.set(publicPath(match[3]),{added:Number(match[1])||0,deleted:Number(match[2])||0});
  }
  return sizes;
}
async function main(){
  const args=parseArgs(process.argv.slice(2));
  git(['cat-file','-e',args.base+'^{commit}']);
  git(['cat-file','-e',args.head+'^{commit}']);
  const entries=listChangedFiles(args.base,args.head),sizes=numstat(args.base,args.head);
  if(entries.length>300)throw new Error('review_too_many_changed_files');
  const files=entries.map(({status,path:file})=>{
    let patch='',truncated=false;
    if(status!=='D'){
      try{
        patch=git(['diff','--no-ext-diff','--no-textconv','--no-renames',
          '--unified=0',args.base,args.head,'--',file]);
        if(patch.length>380000){patch=patch.slice(0,380000);truncated=true;}
      }catch(error){
        if(error.code==='ENOBUFS'||/maxBuffer/i.test(error.message||'')){
          patch='';truncated=true;
        }else throw error;
      }
    }
    return {path:file,status,patch,truncated,...(sizes.get(file)||{added:0,deleted:0})};
  });
  const report=reviewSnapshot({base:args.base,head:args.head,files});
  let prior=null;
  if(args.previous){
    const file=await fs.open(args.previous,'r');
    try{
      const stat=await file.stat();
      if(!stat.isFile()||stat.size>12*1024*1024)throw Error('invalid_previous_review_file');
      const buf=Buffer.alloc(stat.size+1);
      const {bytesRead}=await file.read(buf,0,buf.length,0);
      if(bytesRead!==stat.size)throw Error('changed_previous_review_file');
      prior=JSON.parse(buf.toString('utf8',0,bytesRead));
    }finally{await file.close();}
  }
  const guide=reviewGuide(report,prior);
  const dir=path.resolve(args.out);
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(path.join(dir,'review.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
  await fs.writeFile(path.join(dir,'review.md'),reviewMarkdown(report),{mode:0o600});
  await fs.writeFile(path.join(dir,'review-guide.json'),JSON.stringify(guide,null,2)+'\n',{mode:0o600});
  await fs.writeFile(path.join(dir,'review-guide.md'),guideMarkdown(guide),{mode:0o600});
  const summary=process.env.GITHUB_STEP_SUMMARY;
  if(summary)await fs.appendFile(summary,reviewMarkdown(report));
  process.stdout.write(JSON.stringify({
    schema:report.schema,priority:report.triage.priority,files:report.change.files,
    findings:report.findings.length,partiallyReviewed:report.change.partiallyReviewedFiles
  })+'\n');
  // Reviewer is advisory; findings never auto-merge, approve or mutate code.
}
main().catch(error=>{
  process.stderr.write('TGG Review blocked: '+String(error.message||'unknown_error').slice(0,120)+'\n');
  process.exitCode=1;
});
