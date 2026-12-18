import {execFile} from 'node:child_process';
import {parseArgs,promisify} from 'node:util';
import {devNull} from 'node:os';
import {realpath} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const execFileAsync=promisify(execFile);
const gitEnvironment=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.toUpperCase().startsWith('GIT_')));
Object.assign(gitEnvironment,{GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'});

// Only honor opt-outs from ambient Git configuration. Never accept a
// caller-supplied config path, repository override or filter command.
if(process.env.GIT_CONFIG_NOSYSTEM==='1')gitEnvironment.GIT_CONFIG_NOSYSTEM='1';
if(process.env.GIT_CONFIG_GLOBAL===devNull)gitEnvironment.GIT_CONFIG_GLOBAL=devNull;

async function git(cwd,args){
  const {stdout}=await execFileAsync('git',['--no-pager','-c','core.fsmonitor=false',...args],{
    cwd,env:gitEnvironment,encoding:'buffer',maxBuffer:32*1024*1024
  });
  return new TextDecoder('utf-8',{fatal:true}).decode(stdout);
}

function treePath(value){
  if(typeof value!=='string'||!value||value.includes('\\')||value.includes('\0')||
    (value!=='.'&&value.split('/').some(segment=>!segment||segment==='.'||segment==='..'))){
    throw new Error('Use a repository-relative tree path or "."');
  }
  return value;
}

async function inventory(cwd,commit,root){
  const prefix=root==='.'?'':root+'/';
  const filter=prefix?['--',':(literal)'+root]:[];
  const records=await git(cwd,['ls-tree','-rz','--full-tree',commit,...filter]);
  const entries=new Map();
  for(const record of records.split('\0').filter(Boolean)){
    const tab=record.indexOf('\t');
    const filename=record.slice(tab+1);
    if(filename.startsWith(prefix))entries.set(filename.slice(prefix.length),record.slice(0,tab));
  }
  return entries;
}

function compareTrees(source,canonical){
  const paths={unchanged:0,modified:[],sourceOnly:[],canonicalOnly:[]};
  for(const [name,entry] of source){
    if(!canonical.has(name))paths.sourceOnly.push(name);
    else if(canonical.get(name)===entry)paths.unchanged++;
    else paths.modified.push(name);
  }
  for(const name of canonical.keys()){
    if(!source.has(name))paths.canonicalOnly.push(name);
  }
  return paths;
}

async function requireRoot(checkout){
  const [directory,top]=await Promise.all([
    realpath(checkout),
    git(checkout,['rev-parse','--show-toplevel'])
  ]);
  if(directory!==await realpath(top.trimEnd())){
    throw new Error('Use the root of each Git workspace and specify its project tree separately');
  }
}

async function requireSafeStatus(source){
  let drivers;
  try{
    drivers=await git(source,['config','--name-only','--get-regexp','^filter\\.']);
  }catch(error){
    if(error.code!==1)throw error;
  }
  if(drivers)throw new Error('Source uses Git content filters. Review a trusted unfiltered checkout instead.');
  return git(source,['status','--porcelain=v1','-z','--untracked-files=all','--ignore-submodules=all']);
}

export async function inspectRecovery({source,canonical,canonicalCommit,sourcePath='.',canonicalPath}={}){
  if(!source||!canonical||!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(canonicalCommit??'')){
    throw new Error('Source, canonical checkout and canonical commit SHA are required');
  }
  await Promise.all([requireRoot(source),requireRoot(canonical)]);
  sourcePath=treePath(sourcePath);
  canonicalPath=treePath(canonicalPath);
  const [sourceFormat,canonicalFormat,commit,base]=await Promise.all([
    git(source,['rev-parse','--show-object-format']),
    git(canonical,['rev-parse','--show-object-format']),
    git(source,['rev-parse','--verify','HEAD^{commit}']),
    git(canonical,['rev-parse','--verify',canonicalCommit+'^{commit}'])
  ]);
  if(sourceFormat!==canonicalFormat||base.trim()!==canonicalCommit){
    throw new Error('The repositories must share an object format and the baseline must be a commit');
  }
  const [sourceFiles,canonicalFiles]=await Promise.all([
    inventory(source,commit.trim(),sourcePath),
    inventory(canonical,canonicalCommit,canonicalPath)
  ]);
  const branch=await git(source,['rev-parse','--symbolic-full-name','HEAD']);
  const [status,current]=await Promise.all([
    requireSafeStatus(source),
    git(source,['rev-parse','--verify','HEAD^{commit}'])
  ]);
  if(current!==commit)throw new Error('Workspace HEAD changed during intake. Rerun against a stable workspace.');
  const paths=compareTrees(sourceFiles,canonicalFiles);
  let decision='REVIEW_REQUIRED';
  if([...sourceFiles.values(),...canonicalFiles.values()].some(entry=>entry.startsWith('160000 '))){
    decision='BLOCKED_SUBMODULE_REVIEW';
  }else if(status)decision='BLOCKED_DIRTY_WORKSPACE';
  else if(!sourceFiles.size)decision='BLOCKED_EMPTY_SOURCE';
  else if(!canonicalFiles.size)decision='BLOCKED_UNKNOWN_CANONICAL_PATH';
  else if(paths.unchanged===sourceFiles.size&&sourceFiles.size===canonicalFiles.size)decision='ALREADY_PRESENT';
  return {
    schema:'tgg.source.recovery-intake.v1',
    decision,
    source:{commit:commit.trim(),branch:branch.trim()==='HEAD'?null:branch.trim(),path:sourcePath},
    canonical:{commit:canonicalCommit,path:canonicalPath},
    trackedSourceFiles:sourceFiles.size,
    trackedCanonicalFiles:canonicalFiles.size,
    paths
  };
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const {values}=parseArgs({options:{
      source:{type:'string'},canonical:{type:'string'},'canonical-commit':{type:'string'},
      'source-path':{type:'string'},'canonical-path':{type:'string'}
    }});
    const report=await inspectRecovery({
      source:values.source,canonical:values.canonical,canonicalCommit:values['canonical-commit'],
      sourcePath:values['source-path'],canonicalPath:values['canonical-path']
    });
    console.log(JSON.stringify(report,null,2));
    if(report.decision.startsWith('BLOCKED_'))process.exitCode=2;
  }catch(error){
    console.error(error.code?'Unable to inspect Git metadata. Verify both workspace paths and the pinned canonical commit.':error.message);
    process.exitCode=1;
  }
}
