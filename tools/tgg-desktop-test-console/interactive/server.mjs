import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { spawn, execFileSync, execFile } from 'node:child_process';
import { readFile, writeFile, copyFile, mkdir, mkdtemp, stat, rm, realpath } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname, join, basename, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { parseArgs } from 'node:util';
import {createGpuLane,createBoardSnapshot} from '../status.mjs';
import {createLocalCoder} from './local-coder.mjs';

const here=dirname(fileURLToPath(import.meta.url));
export const landmarks=[
 {id:'second-spin',name:'Second Spin Records',files:['test/chester-architecture-walk-in.test.js']},
 {id:'annex',name:'Studio 808 Annex',files:['test/chester-architecture-downtown.test.js','test/chester-architecture-walk-in.test.js']},
 {id:'motors',name:'TGG Motors Yard',files:['test/chester-motors-yard.test.js','test/motors-yard.test.js']},
 {id:'court',name:'3v3 Basketball Court',files:['test/streetball-court-life.test.js','test/streetball-venues.test.js']},
 {id:'walnut',name:'Walnut Crossing',files:['test/chester-walnut-railroad.test.js']}
];
export const profiles=['desktop-720p','mobile','tv-1080p','xbox'];
export const queueStages=['Boot & Load','Free Roam','Town Navigation','Interaction Sweep','Event Triggers','Wrap & Report'];
export function validatePreview(input){
 const url=new URL(input);
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||Number(url.port)<1024||
 ['3000','4173','4174','8088'].includes(url.port)||url.pathname!=='/world.html'||url.search||url.hash||url.username||url.password)
  throw Error('Specify a dedicated disposable 127.0.0.1 preview port, not 3000, 4173, 4174 or 8088.');
 return url.href;
}
export function plan(kind,profile,base,out,world){
 const units=()=>landmarks.map(x=>({...x,type:'unit',args:['--test',...x.files]}));
 const matrix=()=>({id:'matrix',name:'Device playtest matrix',type:'browser',
 args:['scripts/tgg-playtest-matrix.mjs','--base',validatePreview(base),'--out',out,'--profile',profile]});
 if(kind==='chester')return units();
 if(kind==='landmark-browser'){
  const qa=new URL(validatePreview(base));qa.searchParams.set('qa','family-house');
  return [{id:'annex-browser',name:'Studio 808 Annex · staged entry & console',type:'browser',args:['scripts/accept-chester-annex.mjs',qa.href,out]},
   {id:'walnut-browser',name:'Walnut Crossing · natural timed phases',type:'browser',args:[join(here,'walnut-browser.mjs'),world,validatePreview(base),out]}];
 }
 if(kind==='matrix'&&profiles.includes(profile))return [matrix()];
 if(kind==='autonomous'&&profiles.includes(profile))return [matrix(),...units()];
 if(kind==='viewer')return [{id:'viewer',name:'Disposable live viewer',type:'viewer',args:[join(here,'preview-worker.mjs'),world,validatePreview(base),out]}];
 throw Error('Unknown test suite or device profile.');
}
const gitEnv=()=>Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.toUpperCase().startsWith('GIT_')));
function checkout(world){
 try{return execFileSync('git',['rev-parse','HEAD'],{cwd:world,env:gitEnv(),encoding:'utf8',timeout:3000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}
 catch{return null;}
}
export async function acquireLane(stateDir,{owner,build}){
 const gpu=createGpuLane({stateDir}),claim=await gpu.acquire({owner,build});
 if(!claim.ok)throw Error(claim.reason);
 return ()=>gpu.release({owner,lease:claim.lease});
}
const cpuTicks=()=>os.cpus().reduce((v,c)=>({idle:v.idle+c.times.idle,total:v.total+Object.values(c.times).reduce((a,b)=>a+b,0)}),{idle:0,total:0});
function gpuSample(){
 return new Promise(ok=>execFile('nvidia-smi',['--query-gpu=utilization.gpu','--format=csv,noheader,nounits'],{timeout:1300,windowsHide:true},(e,out)=>{
  const v=Number(out?.trim().split(/\r?\n/)[0]);ok(!e&&out?.trim()&&Number.isFinite(v)&&v>=0&&v<=100?v:null);
 }));
}
const limit=100000;
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>4096){reject(Error('Request too large'));req.destroy();}});req.on('end',()=>{try{resolve(JSON.parse(data));}catch{reject(Error('Invalid JSON'));}});req.on('error',reject);});}
const validImage=name=>typeof name==='string'&&/^[a-z0-9-]+\.png$/i.test(name);
const safeStatus=s=>['queued','running','passed','failed','untested','cancelled','timeout'].includes(s)?s:'untested';
function stageStatus(rows){
 if(!rows.length)return 'untested';
 if(rows.some(r=>r.status==='failed'||r.status==='timeout'))return 'failed';
 if(rows.some(r=>r.status==='cancelled'))return 'cancelled';
 if(rows.every(r=>r.status==='passed'))return 'passed';
 return rows.some(r=>r.status==='running')?'running':'queued';
}
export function timeline(r){
 if(!r||r.kind!=='autonomous')return queueStages.map(name=>({name,status:'untested'}));
 const matrix=r.steps.find(s=>s.id==='matrix'),rows=r.scorecard?.rows||[];
 const stage=(id)=>rows.find(o=>o.id===id)?.status || (matrix.status==='failed'?'untested':matrix.status);
 return [
  {name:queueStages[0],status:stage('title')},
  {name:queueStages[1],status:stage('house')},
  {name:queueStages[2],status:stage('driving')},
  {name:queueStages[3],status:stageStatus(r.steps.filter(s=>landmarks.slice(0,4).some(l=>l.id===s.id)))},
  {name:queueStages[4],status:stageStatus(r.steps.filter(s=>s.id==='walnut'))},
  {name:queueStages[5],status:r.reportWritten?'passed':r.phase==='running'?'queued':'untested'}
 ];
}
export async function createConsole({world,preview,port=0,runner=spawn,root,stateDir,revision=checkout,timeoutMs=12*60*1000,enableLocalCoder=false,coderDependencies={}}){
 world=resolve(world);preview=validatePreview(preview);
 if(!existsSync(join(world,'package.json')))throw Error('World checkout not found.');
 root=root||await mkdtemp(join(os.tmpdir(),'tgg-test-console-'));await mkdir(root,{recursive:true});
 if(!stateDir)throw Error('A participating Studio QA state directory is required.');
 stateDir=await realpath(stateDir);const actualWorld=await realpath(world);
 const within=(parent,child)=>{const r=relative(parent,child);return r===''||(r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r));};
 let repository=null;try{repository=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:actualWorld,env:gitEnv(),encoding:'utf8',timeout:3000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();if(repository)repository=await realpath(repository);}catch{}
 if(within(actualWorld,stateDir)||within(stateDir,actualWorld)||(repository&&(within(repository,stateDir)||within(stateDir,repository))))throw Error('Use a dedicated private receipt directory outside the World checkout.');
 const gpu=createGpuLane({stateDir});
 const coder=createLocalCoder({enabled:enableLocalCoder,stateDir,legacyDir:process.platform==='win32'?join(os.homedir(),'.tgg','platform','connect'):undefined,root,...coderDependencies});
 const token=randomBytes(24).toString('hex'),runs=[],bugs=[];let active=null,child=null,stopping=false,timedOut=false,release=null,task=null;
 const publicRun=r=>({id:r.id,kind:r.kind,profile:r.profile,createdAt:r.createdAt,finishedAt:r.finishedAt,commit:r.commit,phase:r.phase,
  steps:r.steps.map(({id,name,type,status,exitCode,startedAt,endedAt})=>({id,name,type,status,exitCode,startedAt,endedAt})),log:r.log,
  scorecard:r.scorecard||null,viewer:r.viewer||null,timeline:timeline(r),captures:r.captures,receipts:r.receipts,reportWritten:!!r.reportWritten});
 async function updateScore(r){
  if(!['matrix','autonomous'].includes(r.kind))return;
  try{const path=join(root,r.id,'scorecard.json');if((await stat(path)).size>2e6)return;
   const s=JSON.parse(await readFile(path,'utf8'));
   if(Array.isArray(s.rows)&&s.version===1)r.scorecard={version:1,inProgress:!!s.inProgress,setupError:s.setupError||null,
    rows:s.rows.filter(x=>x.profile===r.profile&&x.tier==='smoke').map(x=>({id:String(x.id),status:safeStatus(x.status),reason:String(x.reason||''),actions:String(x.actions||''),screenshot:validImage(x.screenshot)?x.screenshot:null,frames:x.frames||null}))};
  }catch{}
 }
 function append(r,line){r.log=(r.log+String(line)).slice(-limit);}
 function kill(){
  if(!child)return;
  if(child.connected){child.send({type:'stop'},()=>{});const target=child;setTimeout(()=>{if(child===target)forceKill(target);},3500).unref();}
  else forceKill(child);
 }
 function forceKill(target){
  if(process.platform==='win32'){try{execFileSync('taskkill',['/PID',String(target.pid),'/T','/F'],{windowsHide:true,timeout:5000,stdio:'ignore'});}catch{target.kill();}}
  else {try{process.kill(-target.pid,'SIGKILL');}catch{target.kill();}}
 }
 async function autoBug(r,s){
  const bug={id:randomBytes(6).toString('hex'),runId:r.id,at:new Date().toISOString(),title:s.name+' — '+s.status,
   details:'Observed subprocess outcome: '+s.status+'; exit '+(s.exitCode??'not available'),repro:'Select '+r.kind+' / '+r.profile+', run the same check in the isolated checkout '+(r.commit||'(unknown SHA)')+'.',
   evidence:r.scorecard?.rows.find(row=>row.status==='failed'&&row.screenshot)?.screenshot||null,source:'test receipt'};
  try{await writeFile(join(root,r.id,'bug-'+bug.id+'.json'),JSON.stringify(bug,null,2));}catch(e){append(r,'\nBug receipt write failed: '+e.message);}
  bugs.unshift(bug);
 }
 async function execute(r){
  let prev=cpuTicks(), gpuBusy=false;
  const onSample=async()=>{
   if(active!==r||!r.viewer?.ready||r.viewer.paused||gpuBusy)return;
   gpuBusy=true;const n=cpuTicks(),delta=n.total-prev.total, cpu=delta>0?Math.round((1-(n.idle-prev.idle)/delta)*100):null;prev=n;
   const gpu=await gpuSample();
   if(active===r&&!r.viewer.paused){
    r.viewer.metrics.push({at:new Date().toISOString(),cpu,gpu,ram:Math.round((1-os.freemem()/os.totalmem())*100),fps:r.viewer.frame?.cadence??null});
    r.viewer.metrics=r.viewer.metrics.slice(-60);
   }
   gpuBusy=false;
  };
  const sampleTimer=setInterval(()=>void onSample(),2000);sampleTimer.unref();
  try{
   for(const s of r.steps){
    if(stopping)break;
    s.status='running';s.startedAt=new Date().toISOString();append(r,'\n> '+s.name+'\n');
    const code=await new Promise(done=>{
     try{
      const env={...process.env};delete env.NODE_TEST_CONTEXT;delete env.NODE_TEST_WORKER_ID;
      child=runner(process.execPath,s.args,{cwd:world,env,shell:false,windowsHide:true,detached:process.platform!=='win32',stdio:s.type==='viewer'?['ignore','pipe','pipe','ipc']:['ignore','pipe','pipe']});
      child.stdout?.on('data',c=>append(r,c));child.stderr?.on('data',c=>append(r,c));
      child.on('message',m=>{
       if(s.type!=='viewer'||!r.viewer||active!==r)return;
       if(m?.type==='viewer-ready')r.viewer.ready=true;
       if(m?.type==='viewer-state')r.viewer.paused=m.paused===true;
       if(m?.type==='viewer-error'){r.viewer.error=String(m.message||'Viewer error').slice(0,300);append(r,'\n'+r.viewer.error);}
       if(m?.type==='viewer-frame'&&Number.isSafeInteger(m.frame)&&m.frame>0&&m.filename==='live-'+m.frame+'.png'&&validImage(m.filename)){
        const previous=r.viewer.frame;
        r.viewer.frame={filename:m.filename,number:m.frame,at:m.at,cadence:Number.isFinite(m.cadence)&&m.cadence>=0?m.cadence:null};
        // Keep only the current + previous frame; explicit captures are separate.
        if(previous&&previous.number<m.frame-1)void rm(join(root,r.id,previous.filename),{force:true}).catch(()=>{});
        if(m.frame>2)void rm(join(root,r.id,'live-'+(m.frame-2)+'.png'),{force:true}).catch(()=>{});
       }
      });
      const timer=setTimeout(()=>{timedOut=true;stopping=true;append(r,'\nTime limit reached.\n');kill();},timeoutMs);
      child.once('error',e=>{clearTimeout(timer);append(r,e.message);done(null);});
      child.once('close',c=>{clearTimeout(timer);done(c);});
     }catch(e){append(r,e.message);done(null);}
    });
    child=null;s.exitCode=code;s.endedAt=new Date().toISOString();await updateScore(r);
    s.status=timedOut?'timeout':stopping?'cancelled':code===0?'passed':'failed';
    if(s.id==='matrix'&&s.status==='passed'&&(!r.scorecard||r.scorecard.inProgress||r.scorecard.setupError||r.scorecard.rows.length!==3||new Set(r.scorecard.rows.map(x=>x.id)).size!==3||!['title','house','driving'].every(id=>r.scorecard.rows.some(x=>x.id===id&&x.status==='passed'))))s.status='failed';
    // Viewer is observation only, never a passed game test.
    if(['annex-browser','walnut-browser'].includes(s.id)&&s.status==='passed'){
     try{
      const filename=s.id==='annex-browser'?'annex-receipt.json':'walnut-receipt.json';
      const evidence=JSON.parse(await readFile(join(root,r.id,filename),'utf8'));
      if(s.id==='annex-browser') {if(!evidence.xboxEntrance||!evidence.careerAndRegularSlotUntouched||!evidence.micReleased)throw Error('Incomplete Annex receipt');}
      else {if(!evidence.passed||!evidence.regularSlotUntouched||!['warning','closed','freight','open'].every(label=>evidence.observations?.some(x=>x.label===label&&validImage(x.filename)&&existsSync(join(root,r.id,x.filename)))))throw Error('Incomplete Walnut timing receipt');}
      r.receipts.push({filename,images:s.id==='walnut-browser'?evidence.observations.map(x=>({filename:x.filename,label:x.label})):[]});
     }catch(e){s.status='failed';append(r,'\n'+e.message);}
    }
    if(s.id==='viewer'&&s.status==='passed')s.status=r.viewer.ready?'cancelled':'failed';
    if(s.status==='failed'||s.status==='timeout')await autoBug(r,s);
   }
   r.phase=timedOut?'timeout':stopping||r.kind==='viewer'?'cancelled':r.steps.every(s=>s.status==='passed')?'passed':'failed';
   if(r.kind==='viewer'&&r.steps.some(s=>s.status==='failed'))r.phase='failed';
   r.finishedAt=new Date().toISOString();
   if(r.viewer)r.viewer.ready=false;
   try{r.reportWritten=true;await writeFile(join(root,r.id,'run-report.json'),JSON.stringify(publicRun(r),null,2));}catch(e){r.reportWritten=false;append(r,'\nReport write failed: '+e.message);if(r.phase==='passed')r.phase='failed';}
  }catch(e){r.phase='failed';r.finishedAt=new Date().toISOString();append(r,'\nConsole execution failed: '+String(e.message));}
  finally{
   clearInterval(sampleTimer);if(release)await release();release=null;active=null;stopping=false;timedOut=false;
  }
 }
 const server=http.createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  const send=(status,body,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});res.end(type==='application/json'?JSON.stringify(body):body);};
  if(req.headers.host!==new URL(origin).host||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==origin))return send(403,{error:'Loopback only'});
  const path=new URL(req.url,origin).pathname;
  try{
   if(req.method==='GET'&&path==='/')return send(200,(await readFile(join(here,'index.html'),'utf8')).replace('__TOKEN__',token),'text/html; charset=utf-8');
   if(req.method==='GET'&&['/app.js','/style.css'].includes(path))return send(200,await readFile(join(here,path.slice(1))),path.endsWith('.css')?'text/css':'text/javascript');
   if(req.method==='GET'&&path==='/api/state'){
    if(active)await updateScore(active);
    const board=await createBoardSnapshot({stateDir,gpu});
    return send(200,{preview,commit:revision(world),active:active?.id||null,laneLocked:board.gpu.state!=='unclaimed'||coder.running,coder:coder.snapshot(),runs:runs.map(publicRun),bugs,landmarks,profiles,board,nativeF8:board.superstar.state});
   }
   if(req.method==='POST'){
    if(req.headers.origin!==origin||req.headers['x-tgg-token']!==token||!req.headers['content-type']?.startsWith('application/json'))return send(403,{error:'Unauthorized local action'});
    const body=await readBody(req);
    if(path==='/api/coder-status'){
     if(!enableLocalCoder)return send(403,{error:'Local Coder is disabled.'});
     try{return send(200,await coder.inspect(body.model));}catch{return send(409,{error:'Local Ollama status unavailable or unsupported model.'});}
    }
    if(path==='/api/coder-verify'){
     if(!enableLocalCoder)return send(403,{error:'Local Coder is disabled.'});
     if(active||coder.running)return send(409,{error:'One testing lane is already occupied.'});
     const lane=await gpu.inspect();
     if(active||coder.running||lane.state!=='unclaimed')return send(409,{error:'Shared GPU lane is held or unverified.'});
     if(Object.keys(body).length!==2||!coder.start({model:body.model,confirmIdle:body.confirmIdle}))return send(400,{error:'Select an installed local model and confirm all other GPU jobs are idle.'});
     return send(202,{phase:'running'});
    }
    if(path==='/api/run'){
     if(active||coder.running)return send(409,{error:'One testing lane is already occupied.'});
     const {kind,profile}=body,id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex'),out=join(root,id);
     const steps=plan(kind,profile,preview,out,world).map(s=>({...s,status:'queued',exitCode:null}));
     const missing=steps.flatMap(s=>s.type==='unit'?s.files:s.type==='browser'?[s.args[0]]:[]).filter(f=>!existsSync(resolve(world,f)));
     if(missing.length)return send(409,{error:'Required test files are missing: '+missing.join(', ')});
     if(active||coder.running)return send(409,{error:'One testing lane is already occupied.'});
     const r={id,kind,profile:profiles.includes(profile)?profile:null,createdAt:new Date().toISOString(),commit:revision(world),phase:'running',steps,log:'',captures:[],receipts:[]};
     if(!/^[a-f0-9]{40}$/.test(r.commit||''))return send(409,{error:'A verified Git checkout SHA is required for the shared GPU reservation.'});
     if(kind==='viewer')r.viewer={ready:false,paused:false,frame:null,metrics:[],error:null};
     active=r;
     try{release=await acquireLane(stateDir,{owner:kind==='viewer'?'console-viewer':kind==='autonomous'?'console-autonomous':'console-qa',build:r.commit});await mkdir(out,{recursive:true});}
     catch(e){if(release)await release();release=null;active=null;return send(409,{error:'GPU lane unavailable. Confirm other Studio jobs have released the shared lock; do not remove an active lock.'});}
     runs.unshift(r);task=execute(r);return send(202,publicRun(r));
    }
    if(path==='/api/stop'||path==='/api/take-back'){
     if(!active||body.runId!==active.id)return send(409,{error:'The selected active run has changed.'});
     stopping=true;append(active,path.endsWith('take-back')?'\nOwner revoked console automation.':'\nOwner stopped test.');kill();return send(202,{stopping:true});
    }
    if(path==='/api/viewer-pause'||path==='/api/viewer-resume'){
     if(!active?.viewer?.ready||body.runId!==active.id||!child?.connected)return send(409,{error:'No connected disposable viewer.'});
     child.send({type:path.slice('/api/'.length)},()=>{});return send(202,{requested:true});
    }
    if(path==='/api/capture'){
     const r=active,frame=r?.viewer?.frame;
     if(!r||r.id!==body.runId||!frame||!r.viewer.ready)return send(409,{error:'No captured disposable frame is available.'});
     const filename='capture-'+randomBytes(6).toString('hex')+'.png';
     await copyFile(join(root,r.id,frame.filename),join(root,r.id,filename));
     r.captures.push({filename,source:frame.filename,at:frame.at});return send(201,{filename,at:frame.at});
    }
    if(path==='/api/bug'){
     const r=runs.find(x=>x.id===body.runId),title=String(body.title||'').trim().slice(0,120);
     if(!r||!title)return send(400,{error:'A real run and bug title are required.'});
     const evidence=r.captures.some(c=>c.filename===body.evidence)?body.evidence:r.scorecard?.rows.some(c=>c.screenshot===body.evidence)?body.evidence:null;
     const bug={id:randomBytes(6).toString('hex'),runId:r.id,at:new Date().toISOString(),title,details:String(body.details||'').slice(0,1000),repro:String(body.repro||'').slice(0,1000),evidence,source:'owner report'};
     await writeFile(join(root,r.id,'bug-'+bug.id+'.json'),JSON.stringify(bug,null,2));bugs.unshift(bug);return send(201,bug);
    }
   }
   const match=path.match(/^\/evidence\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/);
   if(req.method==='GET'&&match&&runs.some(r=>r.id===match[1])&&/^(scorecard\.(json|md)|run-report\.json|annex-receipt\.json|walnut-receipt\.json|bug-[a-f0-9]+\.json|[a-z0-9-]+\.png)$/i.test(match[2])){
    const f=join(root,match[1],basename(match[2]));if(!existsSync(f))return send(404,{error:'No evidence'});
    const type=f.endsWith('.png')?'image/png':f.endsWith('.json')?'application/json; charset=utf-8':'text/plain; charset=utf-8';
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});return res.end(await readFile(f));
   }
   return send(404,{error:'Not found'});
  }catch(e){if(!res.headersSent)return send(400,{error:String(e.message).slice(0,350)});res.end();}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
 return {server,url:'http://127.0.0.1:'+server.address().port,root,close:async()=>{stopping=true;kill();await task;await coder.wait();await new Promise(r=>server.close(r));}};
}
export async function runInteractiveCli(args){
 const {values}=parseArgs({args,options:{world:{type:'string',default:resolve(here,'../../../world')},preview:{type:'string'},'state-dir':{type:'string',default:process.env.TGG_CONSOLE_STATE_DIR},port:{type:'string',default:'41990'},'enable-local-coder':{type:'boolean',default:false}}});
 if(!values.preview||!values['state-dir'])throw Error('Use --preview http://127.0.0.1:41880/world.html --state-dir <participating private Studio QA receipt directory>.');
 const app=await createConsole({world:values.world,preview:values.preview,stateDir:values['state-dir'],port:Number(values.port),enableLocalCoder:values['enable-local-coder']});
 console.log('TGG Studio Testing Console: '+app.url+'\nEvidence folder (temporary): '+app.root+'\nShared QA reservation directory: '+values['state-dir']);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await app.close();process.exit(0);});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await runInteractiveCli(process.argv.slice(2));
