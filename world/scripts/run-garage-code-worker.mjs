import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { GARAGE_FINISH_PATH, GARAGE_TESTS, proposeSourceChange, requestGarageVisualProposal } from '../src/production/garage-code-worker.mjs';

const exec=promisify(execFile);
const [approval,base,briefFile,outArg,unexpected]=process.argv.slice(2);
if(approval!=='--approve-visual-only'||!/^[a-f0-9]{40}$/.test(base??'')||!briefFile||!outArg||unexpected)
  throw Error('Usage: node world/scripts/run-garage-code-worker.mjs --approve-visual-only <exact-head> <private-brief-file> <new-review-folder>');
const procEnv={...process.env, GIT_TERMINAL_PROMPT:'0'};
for(const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_CONFIG_COUNT','GIT_CONFIG_PARAMETERS']) delete procEnv[k];
const git=async(cwd,...args)=>(await exec('git',['-c','core.hooksPath='+ (process.platform==='win32'?'NUL':'/dev/null'),...args],
  {cwd,env:procEnv,timeout:30_000,maxBuffer:1024*1024,windowsHide:true})).stdout;
const repo=(await git(process.cwd(),'rev-parse','--show-toplevel')).trim();
if ((await git(repo,'rev-parse','HEAD')).trim()!==base) throw Error('The reviewed checkout moved. No worker started.');
const out=resolve(outArg);
const scratch=await mkdtemp(join(tmpdir(),'tgg-code-worker-'));
const tree=join(scratch,'review');
try {
  const brief=await readFile(briefFile,'utf8');
  const {model,values}=await requestGarageVisualProposal(brief);
  await git(repo,'worktree','add','--detach',tree,base);
  const canonicalTree=await realpath(tree);
  const source=await realpath(join(canonicalTree,GARAGE_FINISH_PATH));
  if(source!==join(canonicalTree,GARAGE_FINISH_PATH)) throw Error('Unexpected source path.');
  const edit=proposeSourceChange(await readFile(source,'utf8'),JSON.stringify(values));
  await writeFile(source,edit.content);
  const packages=await realpath(join(repo,'world','node_modules'));
  await symlink(packages,join(canonicalTree,'world','node_modules'),process.platform==='win32'?'junction':'dir');
  await exec(process.execPath,['--test',...GARAGE_TESTS],{cwd:join(canonicalTree,'world'),timeout:90_000,maxBuffer:1024*1024,windowsHide:true});
  const changed=(await git(canonicalTree,'diff','--name-only')).trim();
  if(changed!==GARAGE_FINISH_PATH) throw Error('Worker touched an unexpected path.');
  const patch=await git(canonicalTree,'diff','--no-ext-diff','--no-textconv','--',GARAGE_FINISH_PATH);
  if(!patch || patch.length>8192) throw Error('Draft patch missing or oversized.');
  await mkdir(out);
  await writeFile(join(out,'garage.patch'),patch,{flag:'wx'});
  await writeFile(join(out,'receipt.json'),JSON.stringify({base, model, values, changed:[changed],
    checks:GARAGE_TESTS, status:'tested-review-only', pushed:false, published:false},null,2)+'\n',{flag:'wx'});
  console.log('Fixed Garage tests passed. Review patch and exact-base receipt written.');
} finally {
  try { await git(repo,'worktree','remove','--force',tree); }
  catch (e) { if (e.code!==128) console.error('Could not unregister the disposable draft tree.'); }
  await rm(scratch,{recursive:true,force:true});
}
