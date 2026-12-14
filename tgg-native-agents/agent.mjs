// TGG Native Coding Agents — deterministic GitHub-issue patch engine.
// No model API, shell injection, network calls, or third-party dependencies.
import fs from 'node:fs/promises';
import path from 'node:path';

export const AGENTS=Object.freeze({
  scout:{name:'TGG Scout',roots:['docs/','TGGDocs/'],extensions:['.md','.txt']},
  forge:{name:'TGG Forge',roots:['tgg-agent/','tgg-intelligence/','scripts/'],extensions:['.mjs','.js','.md']},
  parallel:{name:'TGG Parallel',roots:['tgg-connect/test/','world/scripts/'],extensions:['.mjs','.js']},
  cloud:{name:'TGG Cloud',roots:['tgg-app/src/','world/src/'],extensions:['.mjs','.js','.ts','.tsx','.jsx']},
});
const FIX_KINDS=new Set(['replace-exact','ensure-final-newline','trim-trailing-whitespace']);
const MAX_BODY=16_384,MAX_FILE=512*1024;
const normalize=value=>{
  if(typeof value!=='string'||!value||value.includes('\\')||value.includes('\\0')||value.startsWith('/'))
    throw new Error('invalid_path');
  const parts=value.split('/');
  if(parts.some(x=>!x||x==='.'||x==='..'||x.startsWith('.')))throw new Error('invalid_path');
  return parts.join('/');
};
export function parseFix(body){
  if(typeof body!=='string'||body.length>MAX_BODY)throw new Error('invalid_issue_body');
  const matches=[...body.matchAll(/<!--\\s*tgg-fix:v1\\s*([\\s\\S]*?)\\s*-->/g)];
  if(matches.length!==1)throw new Error('single_tgg_fix_block_required');
  let spec;
  try{spec=JSON.parse(matches[0][1]);}catch{throw new Error('invalid_fix_json');}
  if(!spec||typeof spec!=='object'||Array.isArray(spec))throw new Error('invalid_fix_spec');
  if(Object.keys(spec).some(k=>!['kind','path','find','replace'].includes(k)))throw new Error('unsupported_fix_field');
  if(!FIX_KINDS.has(spec.kind))throw new Error('unsupported_fix_kind');
  return spec;
}
export function validateFix(spec,agent){
  const profile=AGENTS[agent];
  if(!profile)throw new Error('unknown_agent');
  const file=normalize(spec.path);
  if(!profile.roots.some(root=>file.startsWith(root)))throw new Error('path_outside_agent_lane');
  if(!profile.extensions.some(ext=>file.endsWith(ext)))throw new Error('unsupported_file_extension');
  if(spec.kind==='replace-exact'){
    if(typeof spec.find!=='string'||!spec.find||spec.find.length>4000
      ||typeof spec.replace!=='string'||spec.replace.length>4000)throw new Error('invalid_exact_replacement');
    if(/[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f]/.test(spec.find+spec.replace))throw new Error('control_characters_forbidden');
  }else if(spec.find!==undefined||spec.replace!==undefined)throw new Error('unexpected_fix_fields');
  return file;
}
export function applyFix(text,spec){
  if(typeof text!=='string'||Buffer.byteLength(text)>MAX_FILE)throw new Error('file_too_large');
  if(spec.kind==='replace-exact'){
    const count=text.split(spec.find).length-1;
    if(count!==1)throw new Error('expected_exactly_one_match');
    const revised=text.replace(spec.find,spec.replace);
    if(revised===text)throw new Error('no_change');
    return revised;
  }
  const revised=spec.kind==='ensure-final-newline'
    ?text.replace(/\\n*$/,'')+'\\n'
    :text.replace(/[ \\t]+(?=\\r?$)/gm,'');
  if(revised===text)throw new Error('no_change');
  return revised;
}
export async function preparePatch({repoRoot,agent,issueBody,write=false}){
  const spec=parseFix(issueBody),relative=validateFix(spec,agent),root=path.resolve(repoRoot),target=path.resolve(root,relative);
  if(!target.startsWith(root+path.sep))throw new Error('path_escape');
  const st=await fs.lstat(target);
  if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_FILE)throw new Error('unsafe_target');
  const real=await fs.realpath(target);
  if(real!==target)throw new Error('symlink_target');
  const original=await fs.readFile(target,'utf8'),revised=applyFix(original,spec);
  if(write)await fs.writeFile(target,revised,'utf8');
  return {agent,agentName:AGENTS[agent].name,kind:spec.kind,path:relative,bytesBefore:Buffer.byteLength(original),bytesAfter:Buffer.byteLength(revised),changed:true,applied:write};
}
async function main(){
  const args=process.argv.slice(2),command=args.shift();
  if(!['plan','apply'].includes(command))throw new Error('use_plan_or_apply');
  const options={};
  while(args.length){
    const key=args.shift();
    if(!['--agent','--issue-file','--repo-root'].includes(key)||!args.length)throw new Error('invalid_arguments');
    options[key]=args.shift();
  }
  if(!options['--agent']||!options['--issue-file'])throw new Error('agent_and_issue_required');
  const body=await fs.readFile(options['--issue-file'],'utf8');
  const result=await preparePatch({repoRoot:options['--repo-root']||process.cwd(),agent:options['--agent'],issueBody:body,write:command==='apply'});
  process.stdout.write(JSON.stringify(result)+'\\n');
}
if(process.argv[1]&&import.meta.url===new URL('file://'+path.resolve(process.argv[1])).href){
  main().catch(error=>{process.stderr.write('TGG agent blocked: '+error.message+'\\n');process.exitCode=1;});
}
