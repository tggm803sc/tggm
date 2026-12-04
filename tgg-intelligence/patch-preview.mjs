import crypto from 'node:crypto';

const MAX_FILES=20;
const MAX_FILE_CHARS=100000;
const MAX_TOTAL_CHARS=1000000;
const MAX_DIFF_CELLS=40000;

function hash(value){
  return crypto.createHash('sha256').update(value,'utf8').digest('hex');
}

export function validatePatchPath(input){
  const raw=String(input??'');
  if(!raw||raw.length>240||raw.includes('\0'))throw new Error('invalid_patch_path');
  const value=raw.replaceAll('\\','/');
  if(value.startsWith('/')||/^[A-Za-z]:/.test(value))throw new Error('absolute_patch_path');
  const parts=value.split('/');
  if(parts.some(part=>!part||part==='.'||part==='..'))throw new Error('path_traversal');
  if(parts[0]==='.git'||parts.includes('.git')||parts.includes('node_modules'))throw new Error('protected_patch_path');
  if(/(^|\/)(\.env(?:\..*)?|.*\.(?:pem|key|p12|pfx)|credentials?(?:\..*)?|secrets?(?:\..*)?)$/i.test(value))
    throw new Error('sensitive_patch_path');
  return parts.join('/');
}

function lineDiff(before,after){
  const a=before===''?[]:before.split('\n');
  const b=after===''?[]:after.split('\n');
  if(a.length*b.length>MAX_DIFF_CELLS){
    return {text:'[diff omitted: file exceeds bounded line-diff budget]',additions:0,deletions:0,truncated:true};
  }
  const dp=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=a.length-1;i>=0;i--){
    for(let j=b.length-1;j>=0;j--){
      dp[i][j]=a[i]===b[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
    }
  }
  const ops=[];
  let i=0,j=0,additions=0,deletions=0;
  while(i<a.length||j<b.length){
    if(i<a.length&&j<b.length&&a[i]===b[j]){ops.push(' '+a[i]);i++;j++;}
    else if(j<b.length&&(i===a.length||dp[i][j+1]>=dp[i+1][j])){ops.push('+'+b[j]);additions++;j++;}
    else{ops.push('-'+a[i]);deletions++;i++;}
  }
  return {text:ops.join('\n'),additions,deletions,truncated:false};
}

/* Pure preview builder. It never writes to disk or calls a source provider. */
export function buildPatchPreview({repo,baseSha,files=[],baseFiles={}}={}){
  const repository=String(repo??'').trim();
  if(!/^[A-Za-z0-9._-]{1,100}$/.test(repository))throw new Error('invalid_repo');
  if(!/^[a-f0-9]{40}$/i.test(String(baseSha??'')))throw new Error('invalid_base_sha');
  if(!Array.isArray(files)||files.length===0)throw new Error('files_required');
  if(files.length>MAX_FILES)throw new Error('too_many_patch_files');
  const seen=new Set();
  let total=0;
  const planned=[];
  for(const item of files){
    if(!item||typeof item!=='object')throw new Error('invalid_patch_file');
    const path=validatePatchPath(item.path);
    if(seen.has(path))throw new Error('duplicate_patch_path');
    seen.add(path);
    const exists=Object.prototype.hasOwnProperty.call(baseFiles,path);
    const before=exists?baseFiles[path]:null;
    const deleting=item.delete===true;
    if(!exists&&!deleting&&item.create!==true)throw new Error('new_file_requires_create_flag');
    if(exists&&item.create===true)throw new Error('create_flag_on_existing_file');
    if(deleting&&!exists)throw new Error('delete_missing_file');
    if(!deleting&&typeof item.content!=='string')throw new Error('patch_content_must_be_text');
    if(!deleting&&item.content.includes('\0'))throw new Error('binary_patch_not_supported');
    const after=deleting?null:item.content;
    const beforeSize=before===null?0:before.length;
    const afterSize=after===null?0:after.length;
    if(beforeSize>MAX_FILE_CHARS||afterSize>MAX_FILE_CHARS)throw new Error('patch_file_too_large');
    total+=beforeSize+afterSize;
    if(total>MAX_TOTAL_CHARS)throw new Error('patch_too_large');
    const status=deleting?'deleted':!exists?'added':before===after?'unchanged':'modified';
    const diff=status==='unchanged'
      ? {text:'[no changes]',additions:0,deletions:0,truncated:false}
      : before===null
        ? {text:(after??'').split('\n').filter((line,index,array)=>line!==''||array.length>1).map(line=>'+'+line).join('\n'),additions:(after??'').split('\n').filter((line,index,array)=>line!==''||array.length>1).length,deletions:0,truncated:false}
        : after===null
          ? {text:before.split('\n').filter((line,index,array)=>line!==''||array.length>1).map(line=>'-'+line).join('\n'),additions:0,deletions:before.split('\n').filter((line,index,array)=>line!==''||array.length>1).length,truncated:false}
          : lineDiff(before,after);
    planned.push({
      path,status,
      base_hash:before===null?null:hash(before),
      proposed_hash:after===null?null:hash(after),
      additions:diff.additions,
      deletions:diff.deletions,
      diff:diff.text,
      diff_truncated:diff.truncated
    });
  }
  return {
    ok:true,
    mode:'read-only-patch-preview',
    repo:repository,
    base_sha:String(baseSha).toLowerCase(),
    file_count:planned.length,
    changed_files:planned.filter(file=>file.status!=='unchanged').length,
    additions:planned.reduce((sum,file)=>sum+file.additions,0),
    deletions:planned.reduce((sum,file)=>sum+file.deletions,0),
    files:planned,
    apply_state:'not_applied'
  };
}
