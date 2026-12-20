// Explicit local operator launcher. Isolated relay by default; --existing attaches without changing its network routes.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { client, runOne, ADAPTER, PROJECT, OP } from './worker.mjs';
import { autoDrafts } from './auto-drafts.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const existing=process.argv.includes('--existing');
const autoMode=process.argv.includes('--auto-mode'), autoNext=process.argv.includes('--auto-next');
if(autoNext&&!autoMode)throw new Error('--auto-next requires --auto-mode');
const port=existing?10050:10051,base='http://127.0.0.1:'+port;
const master=existing?(process.env.TGG_CONNECT_TOKEN || await readFile(join(process.env.TGG_PLATFORM_DATA||join(homedir(),'.tgg','platform'),'connect-token'),'utf8').then(s=>s.trim()).catch(()=>'')):randomBytes(32).toString('hex');
if(!master||master.length<32)throw new Error('Existing CONNECT master credential required locally');
let data=null,relay=null,died=false;
if(!existing){
 const dir=join(process.env.LOCALAPPDATA||homedir(),'TGG','StarMobile');await mkdir(dir,{recursive:true});
 data=await mkdtemp(join(dir,'session-'));
 relay=spawn(process.execPath,[join(root,'tgg-connect','server.mjs')],{cwd:root,env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:master,TGG_CONNECT_DATA:data},stdio:['ignore','inherit','inherit']});
 relay.on('exit',()=>{died=true;});relay.on('error',()=>{died=true;});
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));const admin=client(base,master);
let shutdown=false;let active=null;let rl;const issued=[];
async function stop(){if(shutdown)return;shutdown=true;rl?.close();if(active)await active.catch(()=>{});if(existing){for(const id of issued)await admin('/v1/credentials/'+id,'DELETE').catch(()=>console.log('Credential revocation unavailable; expires within 24 hours.'));}else if(relay&&!died)relay.kill();console.log('Star Mobile stopped; no live game changes.');}
process.on('SIGINT',()=>{void stop();});process.on('SIGTERM',()=>{void stop();});
try{
 let registry;
 for(let i=0;i<(existing?1:30)&&!died;i++){try{await admin('/v1/credentials');registry=await admin('/v1/adapters');break;}catch{await delay(300);}}
 if(!registry||died)throw new Error(existing?'Existing CONNECT not reachable or credential rejected; no route or registry changes made.':'Dedicated relay failed to start; check port 10051. Existing CONNECT was not changed.');
 const manifest={schema:'tgg.connect.adapter.v1',adapter_id:ADAPTER,display_name:'Star Mobile House Builder',version:'1.0.0',runtime:'node',capabilities:[OP],auth_modes:['scoped-adapter-token'],scopes:['tasks:read','tasks:write'],limits:{max_items:8}};
 const prior=registry.adapters?.find(a=>a.adapter_id===ADAPTER);
 if(prior){if(prior.display_name!==manifest.display_name||prior.version!==manifest.version||prior.runtime!==manifest.runtime||JSON.stringify(prior.capabilities)!==JSON.stringify(manifest.capabilities)||JSON.stringify(prior.scopes)!==JSON.stringify(manifest.scopes)||prior.built_in)throw new Error('Adapter ID already belongs to a different contract; no overwrite.');}
 else await admin('/v1/adapters','POST',manifest);
 const credential={adapter_id:ADAPTER,scopes:['tasks:read','tasks:write'],projects:[PROJECT],expires_at:new Date(Date.now()+86400000).toISOString()};
 const mint=async()=>{const r=await admin('/v1/credentials','POST',credential);if(r.credential?.id)issued.push(r.credential.id);return r.token;};
 const phone=await mint(),worker=await mint();
 const workapi=client(base,worker);
 const model=process.env.TGG_STAR_OLLAMA_MODEL||'';
 console.log('\nSTAR MOBILE ONLINE — local relay '+base);
 console.log('Private phone token (enter ONLY on your own phone):\n'+phone);
 console.log('Project: tggm | Adapter: star-mobile');
 console.log(existing?'Use the EXISTING private HTTPS CONNECT hostname. No Tailscale routes changed.':'Configure a PRIVATE Tailscale Serve route to '+base+' only after checking existing routes. Never use Funnel.');
 console.log('Commands: list, approve <task UUID>, blueprint <task UUID>, quit');
 console.log('AUTO MODE '+(autoMode?'ON':'OFF')+' | AUTO NEXT '+(autoNext?'ON':'OFF')+' | AUTO TEST: World blueprint validation only');
 console.log(existing?'Game draft output: existing CONNECT ledger (scoped tasks only).':'Game draft output: '+data);
 // Fixed worker loop; no arbitrary model-generated code or shell commands.
 const poll=async()=>{
  if(autoMode){
   active=autoDrafts(admin,workapi,{next:autoNext,stopped:()=>shutdown||died,model,log:console.log}).then(ids=>console.log('AUTO PLAN finished: '+ids.length+' verified drafts; waiting for owner-reviewed tasks.')).catch(e=>console.log('AUTO PLAN stopped: '+String(e.message).slice(0,150)));
   await active;active=null;
  }
  while(!shutdown&&!died){active=runOne(workapi,{model,log:console.log}).catch(()=>console.log('Worker poll unavailable'));await active;active=null;await delay(1200);}};
 void poll();rl=createInterface({input:process.stdin,output:process.stdout});
 const clean=s=>String(s??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,240);
 for await(const line of rl){
  if(shutdown||died)break;
  const [cmd,id]=line.trim().split(/\s+/);
  try{
   if(cmd==='quit'){break;}
   if(cmd==='list'){const {tasks}=await admin('/v1/tasks?limit=100');for(const t of tasks.filter(t=>t.project_id===PROJECT&&t.target_adapter===ADAPTER))console.log(t.task_id,t.status,clean(t.inputs?.prompt));}
   else if(['approve','blueprint'].includes(cmd)&&/^[0-9a-f-]{36}$/i.test(id||'')){
    const {task:t}=await admin('/v1/tasks/'+id);
    if(t.project_id!==PROJECT||t.target_adapter!==ADAPTER||t.operation!==OP)throw new Error('Wrong task');
    if(cmd==='approve'){
     if(t.status!=='blocked'||!t.approval?.required||t.inputs?.branch_policy!=='isolated-draft-only')throw new Error('Task is not a valid blocked draft');
     console.log('Approved draft: '+clean(t.inputs.prompt));await admin('/v1/tasks/'+id+'/approve','POST',{actor:'local-studio-owner'});
    }else{
     if(t.status!=='succeeded'||!t.outputs?.blueprint)throw new Error('No completed blueprint');
     console.log(JSON.stringify(t.outputs.blueprint,null,2));
    }
   } else if(cmd)console.log('Use list, approve <task UUID>, blueprint <task UUID>, or quit');
  }catch(e){console.log('Request rejected: '+clean(e.message));}
 }
}finally{await stop();}
