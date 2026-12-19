import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

const bundle=dirname(fileURLToPath(import.meta.url));
const repo=realpathSync(process.argv[2] || join(homedir(),'tggm'));
const requested=process.argv[3] || 'c9962ef1';
if (!/^[a-f0-9]{8,40}$/i.test(requested)) throw Error('A pinned hexadecimal commit is required.');
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const root=join(dirname(repo),'tggm-worktrees','b03-b06-'+stamp);
const evidence=join(root+'-evidence');
mkdirSync(dirname(root),{recursive:true});mkdirSync(evidence);
const results=[];
const cleanEnv={...process.env};
for(const key of Object.keys(cleanEnv)) if(/^TGG_|^VITE_TGG_|^GITHUB_SHA$/.test(key)) delete cleanEnv[key];
const sha256=x=>createHash('sha256').update(x).digest('hex');
function cmd(exe,args,cwd,opts={}) {
  const r=spawnSync(exe,args,{cwd,encoding:'utf8',env:cleanEnv,maxBuffer:128*1024*1024,timeout:45*60*1000,...opts});
  return r;
}
function git(args,cwd=repo) {
  const r=cmd('git',args,cwd); if(r.status!==0) throw Error('Git failed: '+args[0]+' '+(r.stderr||r.error?.message||''));return r.stdout.trim();
}
const rootCheck=realpathSync(git(['rev-parse','--show-toplevel']));
if(rootCheck!==repo)throw Error('Pass the actual repository root.');
const before=sha256(git(['status','--porcelain=v1','-uall']));
const base=git(['rev-parse',requested+'^{commit}']);
const report={schema:'tgg.handoff.receipt.v1',baseCommit:base,identity:{name:'Jordan',nickname:'Local',stableId:'local',chronology:'unresolved; keep entry paths separate'},worktree:root,results,notes:[],startedAt:new Date().toISOString(),releaseReady:false,physicalDevicesTested:false};
function save(){writeFileSync(join(evidence,'handoff.json'),JSON.stringify(report,null,2)+'\n');}
function step(id,exe,args,cwd,env={}) {
  // npm.cmd needs the Windows command processor. All npm arguments are fixed literals.
  const winNpm=process.platform==='win32'&&exe==='npm';const actual=winNpm?'npm.cmd':exe;
  const r=cmd(actual,args,cwd,{env:{...cleanEnv,...env},shell:winNpm});
  const log=join(evidence,id+'.log');writeFileSync(log,(r.stdout||'')+'\n--- stderr ---\n'+(r.stderr||'')+'\n'+(r.error?.message||''));
  const s=(r.stdout||'')+'\n'+(r.stderr||'');const counts={};
  for(const k of ['tests','pass','fail','skipped','cancelled']) {const m=[...s.matchAll(new RegExp('(?:#|ℹ)\\s*'+k+'\\s+(\\d+)','g'))].at(-1);if(m)counts[k]=Number(m[1]);}
  const rec={id,command:[exe,...args],exitCode:r.status,signal:r.signal||null,status:r.status===0?'passed':'failed',counts,log: id+'.log',logSha256:sha256(readFileSync(log))};results.push(rec);save();console.log(id,rec.status,counts);
  return rec;
}
function blocked(id,reason){results.push({id,status:'blocked',reason});save();}
function focused(id,names,cwd=join(root,'world')){
  const present=names.filter(x=>existsSync(join(cwd,'test',x+'.test.js')));
  const missing=names.filter(x=>!present.includes(x));if(missing.length)blocked(id+'-missing','Missing exact tests: '+missing.join(', '));
  if(!present.length)return;
  return step(id,process.execPath,['--test',...present.map(n=>'test/'+n+'.test.js')],cwd);
}
async function unusedPort(){const s=createServer();await new Promise((ok,no)=>s.listen(0,'127.0.0.1',ok).on('error',no));const port=s.address().port;await new Promise(ok=>s.close(ok));return port;}
let server;
try {
  git(['worktree','add','--detach',root,base]);
  const patch=join(bundle,'TGG-B03-B06.patch');
  git(['apply','--check',patch],root);git(['apply',patch],root);git(['diff','--check'],root);
  git(['add','--','docs/TGG-WORLD-STORY-BIBLE.md','world/test/world-beta-evidence.test.js'],root);
  report.candidateTree=git(['write-tree'],root);
  report.patchSha256=sha256(readFileSync(patch));report.changedPaths=git(['diff','--cached','--name-only'],root).split('\n');
  report.notes.push('Candidate build identity is a Git tree SHA, not a committed release. No commit, push or merge performed.');
  save();
  const world=join(root,'world');
  const install=step('dependencies-world','npm',['ci','--no-audit','--no-fund'],world);
  const testNames=readdirSync(join(world,'test')).filter(n=>n.endsWith('.test.js'));
  const inventory={};for(const [group,re] of Object.entries({housing:/apartment|lease|721|furniture|build.buy/i,character:/avatar|wardrobe|character/i,phone:/phone|smartphone/i,sports:/basketball|pickup|pro.am|3v3|court/i,vehicles:/vehicle|garage|motors|dyno/i,life:/life|hunger|meal|sleep|family/i,careers:/career|studio|producer|actor|event|entrepreneur|creator|dj/i}))inventory[group]=testNames.filter(n=>re.test(n));
  writeFileSync(join(evidence,'candidate-test-inventory.json'),JSON.stringify(inventory,null,2));
  if(install.status==='passed'){
    focused('B03-evidence-privacy',['world-beta-evidence']);
    focused('B03-opening',['chester-action-opening','chester-career-route','opening-career','world-721-arrival-exterior','world-saves']);
    const lease=testNames.filter(n=>/lease|housing|2b|apartment/i.test(n)).map(n=>n.replace(/\.test\.js$/,''));
    if(lease.length)focused('B03-lease-housing',lease);else blocked('B03-lease-housing','No matching test filenames.');
    focused('B04-world-freight-maya',['world-cargo-freight','world-maya-story','world-maya-phone']);
    focused('B05-studio',['world-studio-career-flow','world-studio-release','world-music-release','world-opening-audio']);
    step('B06-full-world','npm',['test'],world);
    const build=step('world-production-build','npm',['run','build'],world);
    if(build.status==='passed'){
      const qa=step('world-isolated-QA-build','npm',['run','build'],world,{VITE_TGG_FAMILY_HOUSE_QA:'1'});
      if(qa.status==='passed'){
        const playwright=step('browser-install',process.execPath,['node_modules/playwright/cli.js','install','chromium'],world);
        if(playwright.status==='passed'){
          const port=await unusedPort(),baseUrl='http://127.0.0.1:'+port+'/world.html';
          server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:world,env:cleanEnv,stdio:'ignore'});
          let ok=false;for(let i=0;i<60;i++){if(server.exitCode!==null)break;try{if((await fetch(baseUrl,{signal:AbortSignal.timeout(1000)})).ok){ok=true;break;}}catch{}await delay(500);}
          if(ok){
            for(const [id,flags] of [['B03-browser-opening',{TGG_OPENING_CHAPTER:'1',TGG_INPUT:'touch'}],['B05-browser-silent-mission',{TGG_SEQUENCE_01_STUDIO_808:'1',TGG_SEQUENCE_01_GPS:'1',TGG_SEQUENCE_01_MINDSET:'1',TGG_INPUT:'touch'}]]){
              const out=join(evidence,id);mkdirSync(out);const result=step(id,process.execPath,['scripts/acceptance-continuous.mjs',baseUrl],world,{...flags,TGG_BUILD_REF:report.candidateTree,TGG_EVIDENCE_DIR:out});
              try{const raw=JSON.parse(readFileSync(join(out,'batch17-acceptance.json'),'utf8'));result.browserReceipt={passed:raw.passed===true,normalControlsOnly:raw.normalControlsOnly===true,debugTeleportUsed:raw.debugTeleportUsed,physicalAndroid:raw.physicalAndroid,buildRef:raw.buildRef,steps:raw.steps?.length,failures:raw.failures?.length};if(!result.browserReceipt.passed||!result.browserReceipt.normalControlsOnly||raw.debugTeleportUsed!==false||raw.buildRef!==report.candidateTree)result.status='failed';}catch{result.status='blocked';result.reason='Missing browser receipt';}save();
            }
            step('B06-emulated-device-matrix',process.execPath,['scripts/tgg-playtest-matrix.mjs','--base',baseUrl,'--out',join(evidence,'matrix'),'--all'],world);
          }else blocked('browser-routes','Private loopback preview did not start.');
        }else blocked('browser-routes','Playwright Chromium unavailable.');
      }
    }
  }else blocked('world-tests','Isolated dependency install failed.');
  const legacy=join(root,'tgg-game3d');
  if(existsSync(join(legacy,'package-lock.json'))){
    const l=step('B04-canonical-dependencies','npm',['ci','--no-audit','--no-fund'],legacy);
    if(l.status==='passed'){step('B04-canonical-tests','npm',['test'],legacy);step('B04-canonical-build','npm',['run','build'],legacy);}
  }else blocked('B04-canonical-tests','No pinned legacy package lock found; inspect actual target.');
  report.notes.push('B03 lease/cold Continue and B04 ordered cargo journal require manual review of actual receipts; browser test success alone is not full campaign proof. B06 is test inventory plus regression and matrix, not implementation of every feature. B07–B09 require approved ending details, real Unreal and physical device certification.');
} catch(err) {blocked('batch-aborted',err.message);}
finally {
  if(server&&server.exitCode===null)server.kill(); // Only the child spawned by this runner.
  report.originalStatusUnchanged=sha256(git(['status','--porcelain=v1','-uall']))===before;
  report.finishedAt=new Date().toISOString();save();console.log('Evidence saved:',evidence);
  if(results.some(r=>r.status!=='passed')||!report.originalStatusUnchanged)process.exitCode=1;
}
