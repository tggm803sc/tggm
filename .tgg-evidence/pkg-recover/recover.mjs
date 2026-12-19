import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync,lstatSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const bundle=dirname(fileURLToPath(import.meta.url));
const contract=JSON.parse(readFileSync(join(bundle,'source-contract.json'),'utf8'));
const norm=s=>s.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const digest=s=>createHash('sha256').update(s).digest('hex');
const plan=(current,item)=>{
  const n=norm(current),before=norm(item.before),after=norm(item.after);
  if(n===after)return {state:'already-applied'};
  if(n!==before && (!item.intermediate||n!==norm(item.intermediate)))return {state:'divergent',normalizedSha256:digest(n)};
  // Preserve existing BOM and CRLF, never normalize unrelated files.
  const eol=current.includes('\r\n')?'\r\n':'\n';
  const result=(current.startsWith('\uFEFF')?'\uFEFF':'')+after.replace(/\n/g,eol);
  return {state:'ready',result};
};
if(process.argv.includes('--self-test')){
 for(const item of contract){
  for(const crlf of [false,true]){
    const orig=crlf?item.before.replace(/\n/g,'\r\n'):item.before;
    const r=plan(orig,item);assert.equal(r.state,'ready');assert.equal(norm(r.result),norm(item.after));assert.equal(plan(r.result,item).state,'already-applied');
    assert.equal(plan(orig+'\n// unrelated edit\n',item).state,'divergent');
    assert.equal(plan('\uFEFF'+orig,item).state,'ready');
  }
 }
 for(const item of contract.filter(x=>x.intermediate))assert.equal(norm(plan(item.intermediate,item).result),norm(item.after));
 console.log('PASS: 25 normalization/idempotence/divergence/known-intermediate checks across 3 exact source files');process.exit(0);
}
const source=realpathSync(process.argv[2]||join(homedir(),'tggm-worktrees','b03-b06-2026-12-19T08-21-00-359Z'));
const base='c9962ef1d58e59d27024908f8f7d26d2cee76cee';
const tree=process.argv[3]||'3fb73720d4601101a11a500f1a6dbe6b723f94e0';
if(!/^[a-f0-9]{40}$/i.test(tree))throw Error('Exact candidate tree SHA required.');
const cleanEnv={...process.env};
for(const k of Object.keys(cleanEnv))if(/^TGG_|^VITE_TGG_|^GITHUB_SHA$/.test(k))delete cleanEnv[k];
const run=(exe,args,cwd,env={})=>spawnSync(process.platform==='win32'&&exe==='npm'?'npm.cmd':exe,args,{cwd,env:{...cleanEnv,...env},shell:process.platform==='win32'&&exe==='npm',encoding:'utf8',maxBuffer:128*1024*1024,timeout:45*60*1000});
const git=(args,cwd=source)=>{const r=run('git',args,cwd);if(r.status!==0)throw Error('git '+args[0]+': '+(r.stderr||r.error?.message||'failed'));return r.stdout.trim();};
if(realpathSync(git(['rev-parse','--show-toplevel']))!==source)throw Error('Expected exact candidate worktree root.');
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const dest=join(dirname(source),'b03-b09-recovery-'+stamp);
const evidence=dest+'-evidence';
mkdirSync(evidence);
const receipt={base,candidateTree:tree,source,dest,results:[],files:[],releaseReady:false,physicalDevicesTested:false};
const save=()=>writeFileSync(join(evidence,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
const statusBefore=digest(git(['status','--porcelain=v1','-uall']));
const block=(id,reason)=>{receipt.results.push({id,status:'blocked',reason});save();};
function step(id,exe,args,cwd,env={}){
 const r=run(exe,args,cwd,env);const log=(r.stdout||'')+'\n--- stderr ---\n'+(r.stderr||'')+'\n'+(r.error?.message||'');
 writeFileSync(join(evidence,id+'.log'),log);
 const counts={};for(const key of ['tests','pass','fail','skipped','cancelled']){const m=[...log.matchAll(new RegExp('(?:#|ℹ)\\s*'+key+'\\s+(\\d+)','g'))].at(-1);if(m)counts[key]=Number(m[1]);}
 const result={id,status:r.status===0?'passed':'failed',exitCode:r.status,counts,logSha256:digest(log)};
 receipt.results.push(result);save();console.log(id,result.status,counts);return result;
}
async function health(url){
 try{const r=await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'error'});let j={};try{j=await r.json();}catch{}return {http:r.status,service:typeof j.service==='string'?j.service.slice(0,100):null,workerConnected:typeof j.workerConnected==='boolean'?j.workerConnected:null,auth:typeof j.auth==='string'?j.auth.slice(0,60):null};}
 catch(e){return {error:e.cause?.code||e.name};}
}
let preview;
async function freePort(){const server=createServer();await new Promise((ok,no)=>server.listen(0,'127.0.0.1',ok).on('error',no));const port=server.address().port;await new Promise(ok=>server.close(ok));return port;}
try{
 // Read only; never spoof identity, mutate queue, restart services or expose ports.
 receipt.connection={localStudio:await health('http://127.0.0.1:8789/health'),localConnect:await health('http://127.0.0.1:10050/health'),privateStudio:await health('https://the-studio.tail5d0d84.ts.net/studio-cloud/health'),privateOperator:await health('https://the-studio.tail5d0d84.ts.net/studio-cloud/status')};
 const ts=run('tailscale',['status','--json'],source);
 if(ts.status===0){try{const j=JSON.parse(ts.stdout);receipt.connection.tailscale={backendState:j.BackendState,selfOnline:j.Self?.Online===true};}catch{receipt.connection.tailscale={status:'unreadable'};}}
 else receipt.connection.tailscale={status:'cli unavailable or failed'};
 save();
 if(git(['rev-parse',base+'^{commit}'])!==base)throw Error('Base commit unavailable.');
 if(git(['cat-file','-t',tree])!=='tree')throw Error('Candidate tree missing.');
 // Preserve the exact staged candidate, not arbitrary unstaged edits.
 git(['worktree','add','--detach',dest,base]);
 git(['read-tree','--reset','-u',tree],dest);
 if(git(['write-tree'],dest)!==tree)throw Error('Candidate tree restoration mismatch.');
 const changes=[];
 for(const item of contract){
  const path=join(dest,item.path), info=lstatSync(path);
  if(!info.isFile()||info.isSymbolicLink()||!realpathSync(path).startsWith(realpathSync(dest)+(process.platform==='win32'?'\\':'/')))throw Error('Unsafe target '+item.path);
  const current=readFileSync(path,'utf8'),p=plan(current,item);
  receipt.files.push({path:item.path,state:p.state,normalizedSha256:digest(norm(current))});
  if(p.state==='ready')changes.push({path,result:p.result});
 }
 save();
 if(receipt.files.some(f=>f.state==='divergent'))throw Error('Divergent source detected; no repair files written. Reconcile exact current text; never force.');
 for(const change of changes)writeFileSync(change.path,change.result);
 git(['add','--',...contract.map(x=>x.path)],dest);
 git(['diff','--cached','--check'],dest);
 receipt.repairedTree=git(['write-tree'],dest);
 receipt.notes=['Tree hashes are staged source identities, not release commits. No push, merge, deployment, startup or runtime save change.'];
 save();
 const world=join(dest,'world');
 const install=step('world-dependencies','npm',['ci','--no-audit','--no-fund'],world);
 if(install.status==='passed'){
  step('B06-studio-cloud',process.execPath,['--test','test/studio-cloud-server.test.js','test/autopilot-store.test.js','test/autopilot-queue.test.js','test/model-router.test.js'],world);
  step('B03-B06-full-world','npm',['test'],world);
  const build=step('world-build','npm',['run','build'],world);
  if(build.status==='passed'){
   const qa=step('world-isolated-QA-build','npm',['run','build'],world,{VITE_TGG_FAMILY_HOUSE_QA:'1'});
   if(qa.status==='passed'){
    const pw=step('chromium-install',process.execPath,['node_modules/playwright/cli.js','install','chromium'],world);
    if(pw.status==='passed'){
     const port=await freePort(),url='http://127.0.0.1:'+port+'/world.html';
     preview=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:world,env:cleanEnv,stdio:'ignore'});
     let healthy=false;for(let i=0;i<60;i++){if(preview.exitCode!==null)break;try{if((await fetch(url,{signal:AbortSignal.timeout(1000)})).ok){healthy=true;break;}}catch{}await delay(500);}
     if(healthy){
      for(const [id,flags] of [['B03-opening-browser',{TGG_OPENING_CHAPTER:'1',TGG_INPUT:'touch'}],['B05-silent-studio-browser',{TGG_SEQUENCE_01_STUDIO_808:'1',TGG_SEQUENCE_01_GPS:'1',TGG_SEQUENCE_01_MINDSET:'1',TGG_INPUT:'touch'}]]){
       const out=join(evidence,id);mkdirSync(out);
       const r=step(id,process.execPath,['scripts/acceptance-continuous.mjs',url],world,{...flags,TGG_BUILD_REF:receipt.repairedTree,TGG_EVIDENCE_DIR:out});
       try{const proof=JSON.parse(readFileSync(join(out,'batch17-acceptance.json'),'utf8'));r.browserReceipt={passed:proof.passed,normalControlsOnly:proof.normalControlsOnly,debugTeleportUsed:proof.debugTeleportUsed,buildRef:proof.buildRef,steps:proof.steps?.length,failures:proof.failures?.length};if(proof.passed!==true||proof.normalControlsOnly!==true||proof.debugTeleportUsed!==false||proof.buildRef!==receipt.repairedTree)r.status='failed';}catch{r.status='blocked';r.reason='Missing browser receipt';}save();
      }
      step('B06-emulated-device-matrix',process.execPath,['scripts/tgg-playtest-matrix.mjs','--base',url,'--out',join(evidence,'matrix'),'--all'],world);
     }else block('browser-routes','Isolated loopback preview did not start.');
    }else block('browser-routes','Chromium unavailable.');
   }else block('browser-routes','QA build failed.');
  }else block('browser-routes','Production build failed.');
  const legacy=join(dest,'tgg-game3d');
  if(existsSync(join(legacy,'package-lock.json'))){
   const dep=step('B04-canonical-dependencies','npm',['ci','--no-audit','--no-fund'],legacy);
   if(dep.status==='passed'){step('B04-canonical-tests','npm',['test'],legacy);step('B04-canonical-build','npm',['run','build'],legacy);}
  }else block('B04-canonical-tests','No pinned package lock for separate canonical target.');
 }else block('world-tests','Dependency installation did not pass.');
 block('B07-campaign','Full ordinary-control campaign and owner-approved endings require exact runtime evidence.');
 block('B08-Unreal','Physical The-Studio Unreal identity/build/play/save proof required.');
 block('B09-retail','Physical target matrix, clean installation, licensing and release authorization required.');
}catch(e){block('recovery',e.message);}
finally{if(preview&&preview.exitCode===null)preview.kill();receipt.originalStatusUnchanged=digest(git(['status','--porcelain=v1','-uall']))===statusBefore;save();console.log('Receipt:',join(evidence,'receipt.json'));if(receipt.results.some(r=>r.status!=='passed')||!receipt.originalStatusUnchanged)process.exitCode=1;}
