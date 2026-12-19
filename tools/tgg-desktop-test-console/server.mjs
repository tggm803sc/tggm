import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { readFile, mkdir, mkdtemp, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';

const here=dirname(fileURLToPath(import.meta.url));
export const landmarks=[
 {id:'second-spin',name:'Second Spin Records',files:['test/chester-architecture-walk-in.test.js']},
 {id:'annex',name:'Studio 808 Annex',files:['test/chester-architecture-downtown.test.js','test/chester-architecture-walk-in.test.js']},
 {id:'motors',name:'TGG Motors Yard',files:['test/chester-motors-yard.test.js','test/motors-yard.test.js']},
 {id:'court',name:'3v3 Basketball Court',files:['test/streetball-court-life.test.js','test/streetball-venues.test.js']},
 {id:'walnut',name:'Walnut Crossing',files:['test/chester-walnut-railroad.test.js']}
];
export const profiles=['desktop-720p','mobile','tv-1080p','xbox'];
export function validatePreview(input){
 const url=new URL(input);
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||Number(url.port)<1024||
 ['3000','4173','4174','8088'].includes(url.port)||url.pathname!=='/world.html'||url.search||url.hash||url.username||url.password)
  throw Error('Specify a dedicated disposable 127.0.0.1 preview port, not 3000, 4173, 4174 or 8088.');
 return url.href;
}
export function plan(kind,profile,base,out){
 if(kind==='chester')return landmarks.map(x=>({...x,type:'unit',args:['--test',...x.files]}));
 if(kind==='matrix'&&profiles.includes(profile))return [{id:'matrix',name:'Device playtest matrix',type:'browser',
 args:['scripts/tgg-playtest-matrix.mjs','--base',validatePreview(base),'--out',out,'--profile',profile]}];
 throw Error('Unknown test suite or device profile.');
}
function checkout(world){
 try{return execFileSync('git',['rev-parse','HEAD'],{cwd:world,encoding:'utf8',timeout:3000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}
 catch{return null;}
}
const limit=100000;
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>2048){reject(Error('Request too large'));req.destroy();}});req.on('end',()=>{try{resolve(JSON.parse(data));}catch{reject(Error('Invalid JSON'));}});req.on('error',reject);});}
export async function createConsole({world,preview,port=0,runner=spawn,root,timeoutMs=12*60*1000}){
 world=resolve(world); preview=validatePreview(preview);
 if(!existsSync(join(world,'package.json'))) throw Error('World checkout not found.');
 root=root||await mkdtemp(join(tmpdir(),'tgg-test-console-'));await mkdir(root,{recursive:true});
 const token=randomBytes(24).toString('hex'),runs=[];let active=null,child=null,stopping=false,timedOut=false;
 const publicRun=r=>({id:r.id,kind:r.kind,profile:r.profile,createdAt:r.createdAt,commit:r.commit,phase:r.phase,
  steps:r.steps.map(({id,name,type,status,exitCode})=>({id,name,type,status,exitCode})),log:r.log,scorecard:r.scorecard||null});
 async function updateScore(r){
  const path=join(root,r.id,'scorecard.json');
  try{if((await stat(path)).size>2e6)return; const s=JSON.parse(await readFile(path,'utf8'));
   if(Array.isArray(s.rows)&&s.version===1)r.scorecard={...s,rows:s.rows.filter(x=>x.profile===r.profile&&x.tier==='smoke')};
  }catch{} 
 }
 function append(r,line){r.log=(r.log+String(line)).slice(-limit);}
 function kill(){
  if(!child)return;
  if(process.platform==='win32'){try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000,stdio:'ignore'});}catch{child.kill();}}
  else {try{process.kill(-child.pid,'SIGKILL');}catch{child.kill();}}
 }
 async function execute(r){
  for(const s of r.steps){
   if(stopping)break;
   s.status='running';append(r,'\n> '+s.name+'\n');
   const code=await new Promise(done=>{
    try{
     const env={...process.env};delete env.NODE_TEST_CONTEXT;delete env.NODE_TEST_WORKER_ID;
     child=runner(process.execPath,s.args,{cwd:world,env,shell:false,windowsHide:true,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});
     child.stdout?.on('data',c=>append(r,c));child.stderr?.on('data',c=>append(r,c));
     const timer=setTimeout(()=>{timedOut=true;stopping=true;append(r,'\nTime limit reached.\n');kill();},timeoutMs);
     child.once('error',e=>{clearTimeout(timer);append(r,e.message);done(null);});
     child.once('close',c=>{clearTimeout(timer);done(c);});
    }catch(e){append(r,e.message);done(null);}
   });
   child=null;s.exitCode=code;await updateScore(r);
   s.status=timedOut?'timeout':stopping?'cancelled':code===0?'passed':'failed';
   if(r.kind==='matrix'&&s.status==='passed'&&(!r.scorecard||r.scorecard.inProgress||r.scorecard.setupError||r.scorecard.rows.length!==3||r.scorecard.rows.some(x=>x.status!=='passed')))s.status='failed';
  }
  r.phase=timedOut?'timeout':stopping?'cancelled':r.steps.every(s=>s.status==='passed')?'passed':'failed';
  active=null;stopping=false;timedOut=false;
 }
 const server=http.createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  const send=(status,body,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});res.end(type==='application/json'?JSON.stringify(body):body);};
  if(req.headers.host!==new URL(origin).host)return send(403,{error:'Loopback only'});
  const path=new URL(req.url,origin).pathname;
  try{
   if(req.method==='GET'&&path==='/')return send(200,(await readFile(join(here,'index.html'),'utf8')).replace('__TOKEN__',token),'text/html; charset=utf-8');
   if(req.method==='GET'&&['/app.js','/style.css'].includes(path))return send(200,await readFile(join(here,path.slice(1))),path.endsWith('.css')?'text/css':'text/javascript');
   if(req.method==='GET'&&path==='/api/state'){
    if(active)await updateScore(active);
    return send(200,{preview,commit:checkout(world),active:active?.id||null,runs:runs.map(publicRun),landmarks,profiles});
   }
   if(req.method==='POST'){
    if(req.headers.origin!==origin||req.headers['x-tgg-token']!==token||!req.headers['content-type']?.startsWith('application/json'))return send(403,{error:'Unauthorized local action'});
    if(path==='/api/run'){
     if(active)return send(409,{error:'One testing lane is already occupied.'});
     const {kind,profile}=await readBody(req);
     const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex'),out=join(root,id);
     const steps=plan(kind,profile,preview,out).map(s=>({...s,status:'queued',exitCode:null}));
     if(active)return send(409,{error:'One testing lane is already occupied.'});
     const missing=steps.flatMap(s=>s.type==='unit'?s.files:[s.args[0]]).filter(f=>!existsSync(join(world,f)));
     if(missing.length)return send(409,{error:'Required test files are missing: '+missing.join(', ')});
     const r={id,kind,profile,createdAt:new Date().toISOString(),commit:checkout(world),phase:'running',steps,log:''};
     active=r;runs.unshift(r);try{await mkdir(out,{recursive:true});}catch(e){active=null;runs.shift();throw e;}
     void execute(r);return send(202,publicRun(r));
    }
    if(path==='/api/stop'){
     if(!active)return send(409,{error:'No test running'});
     stopping=true;kill();return send(202,{stopping:true});
    }
   }
   const match=path.match(/^\/evidence\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/);
   if(req.method==='GET'&&match&&runs.some(r=>r.id===match[1])&&/^(scorecard\.(json|md)|[a-z0-9-]+\.png)$/i.test(match[2])){
    const f=join(root,match[1],basename(match[2]));if(!existsSync(f))return send(404,{error:'No evidence'});
    const type=f.endsWith('.png')?'image/png':f.endsWith('.json')?'application/json; charset=utf-8':'text/plain; charset=utf-8';
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(await readFile(f));
   }
   return send(404,{error:'Not found'});
  }catch(e){return send(400,{error:String(e.message).slice(0,350)});}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
 return {server,url:'http://127.0.0.1:'+server.address().port,root,close:async()=>{stopping=true;kill();await new Promise(r=>server.close(r));}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {values}=parseArgs({options:{world:{type:'string',default:resolve(here,'../../world')},preview:{type:'string'},port:{type:'string',default:'41990'}}});
 if(!values.preview)throw Error('Use --preview http://127.0.0.1:41880/world.html (disposable preview only).');
 const app=await createConsole({world:values.world,preview:values.preview,port:Number(values.port)});
 console.log('TGG Studio Testing Console: '+app.url+'\nEvidence folder (temporary): '+app.root);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await app.close();process.exit(0);});
}
