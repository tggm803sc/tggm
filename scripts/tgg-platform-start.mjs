#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const WORKSPACE=path.resolve(process.env.TGG_WORKSPACE_ROOT||path.dirname(ROOT));
const DATA=path.resolve(process.env.TGG_PLATFORM_DATA||path.join(os.homedir(),'.tgg','platform'));
const PIDS=path.join(DATA,'pids');
const LOGS=path.join(DATA,'logs');
const envBase={...process.env,TGG_WORKSPACE_ROOT:WORKSPACE};
const PROJECTS_TOKEN_FILE=path.join(DATA,'projects-internal-token');
const DEPLOY_TOKEN_FILE=path.join(DATA,'deploy-token');
const services=[
  {name:'projects',file:'tgg-projects/server.mjs',port:10020,health:'http://127.0.0.1:10020/health',env:{TGG_PROJECTS_HOST:'127.0.0.1',TGG_PROJECTS_PORT:'10020',TGG_PROJECTS_ROOT:path.join(DATA,'projects'),TGG_PROJECTS_INTERNAL_TOKEN:process.env.TGG_PROJECTS_INTERNAL_TOKEN||'',TGG_SOURCE_URL:'http://127.0.0.1:10030'}},
  {name:'source',file:'tgg-source/server.mjs',port:10030,health:'http://127.0.0.1:10030/health',env:{TGG_SOURCE_HOST:'127.0.0.1',TGG_SOURCE_PORT:'10030',TGG_SOURCE_ROOT:path.join(DATA,'source'),TGG_PROJECTS_URL:'http://127.0.0.1:10020'}},
  {name:'connect',file:'tgg-connect/server.mjs',port:10050,health:'http://127.0.0.1:10050/health',env:{TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:'10050',TGG_CONNECT_DATA:path.join(DATA,'connect'),TGG_SOURCE_URL:'http://127.0.0.1:10030',TGG_PROJECTS_URL:'http://127.0.0.1:10020'}},
  {name:'deploy',file:'tgg-deploy/server.mjs',port:8788,health:'http://127.0.0.1:8788/v1/health',env:{TGG_DEPLOY_BIND:'127.0.0.1',TGG_DEPLOY_PORT:'8788',TGG_DEPLOY_DATA:path.join(DATA,'deploy'),TGG_DEPLOY_ARTIFACT_ROOT:path.join(DATA,'artifacts'),TGG_DEPLOY_DEFAULT_PROJECT:'tgg-os',TGG_DEPLOY_TOKEN:process.env.TGG_DEPLOY_TOKEN||''}}
];

function run(command,args,options={}) {
  const result=spawnSync(command,args,{cwd:options.cwd||ROOT,env:options.env||envBase,stdio:'inherit',windowsHide:true});
  if(result.error) throw result.error;
  if(result.status!==0) throw new Error(command+' '+args.join(' ')+' exited '+result.status);
}
async function waitFor(url,label) {
  let last='not ready';
  for(let i=0;i<40;i++){
    try { const r=await fetch(url,{signal:AbortSignal.timeout(1500)}); if(r.ok)return; last='HTTP '+r.status; }
    catch(e){last=String(e?.message||e);}
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  throw new Error(label+' failed health check: '+last);
}
async function startService(service) {
  try { const r=await fetch(service.health,{signal:AbortSignal.timeout(800)}); if(r.ok){console.log(service.name+': already running');return;} } catch {}
  const log=fs.open(path.join(LOGS,service.name+'.log'),'a');
  const handle=await log;
  const child=spawn(process.execPath,[service.file],{
    cwd:ROOT,env:{...envBase,...service.env},detached:process.platform!=='win32',
    stdio:['ignore',handle.fd,handle.fd],windowsHide:true
  });
  child.unref();
  await handle.close();
  await fs.writeFile(path.join(PIDS,service.name+'.pid'),String(child.pid)+'\n',{mode:0o600});
  await waitFor(service.health,service.name);
  console.log(service.name+': healthy on 127.0.0.1:'+service.port+' (pid '+child.pid+')');
}
async function stopServices() {
  for(const service of [...services].reverse()){
    const file=path.join(PIDS,service.name+'.pid');
    try{
      const pid=Number((await fs.readFile(file,'utf8')).trim());
      if(Number.isInteger(pid)&&pid>1){
        try{process.kill(pid,'SIGTERM');console.log(service.name+': stop signal sent to '+pid);}
        catch(error){if(error.code!=='ESRCH')throw error;}
      }
      await fs.rm(file,{force:true});
    }catch(error){if(error.code!=='ENOENT')console.error(service.name+': '+error.message);}
  }
}
async function main(){
  await fs.mkdir(PIDS,{recursive:true});await fs.mkdir(LOGS,{recursive:true});
  if(process.argv.includes('--stop')){await stopServices();return;}
  const git=spawnSync('git',['--version'],{encoding:'utf8',windowsHide:true});
  if(git.status!==0)throw new Error('Git is required for TGG Source.');
  const osCheckout=path.join(WORKSPACE,'tgg-os');
  if(!await fs.stat(path.join(osCheckout,'package.json')).catch(()=>null)){
    console.log('Cloning official TGG OS checkout into '+osCheckout);
    run('git',['clone','--depth','1','--branch','main','https://github.com/tggm803sc/tgg-os.git',osCheckout],{cwd:WORKSPACE});
  }
  const tokenFile=path.join(DATA,'source-git-token');
  let sourceToken=process.env.TGG_SOURCE_GIT_TOKEN;
  if(!sourceToken){
    sourceToken=(await fs.readFile(tokenFile,'utf8').catch(()=>'' )).trim();
    if(!sourceToken){sourceToken=crypto.randomBytes(32).toString('hex');await fs.writeFile(tokenFile,sourceToken,{mode:0o600});}
  }
  await fs.chmod(tokenFile,0o600).catch(()=>{});
  const connectTokenFile=path.join(DATA,'connect-token');
  let connectToken=process.env.TGG_CONNECT_TOKEN;
  if(!connectToken){
    connectToken=(await fs.readFile(connectTokenFile,'utf8').catch(()=>'' )).trim();
    if(!connectToken){connectToken=crypto.randomBytes(32).toString('hex');await fs.writeFile(connectTokenFile,connectToken,{mode:0o600});}
  }
  await fs.chmod(connectTokenFile,0o600).catch(()=>{});
  if(connectToken.length<32)throw new Error('TGG_CONNECT_TOKEN must contain at least 32 characters');
  const readSecret=async(file,provided)=>{let value=String(provided||'').trim();if(!value)value=(await fs.readFile(file,'utf8').catch(()=>'' )).trim();if(!value){value=crypto.randomBytes(32).toString('hex');await fs.writeFile(file,value+'\\n',{mode:0o600});}await fs.chmod(file,0o600).catch(()=>{});return value;};
  const projectsInternalToken=await readSecret(PROJECTS_TOKEN_FILE,process.env.TGG_PROJECTS_INTERNAL_TOKEN);
  const deployToken=await readSecret(DEPLOY_TOKEN_FILE,process.env.TGG_DEPLOY_TOKEN);
  const base={...envBase,TGG_SOURCE_GIT_TOKEN:sourceToken,TGG_CONNECT_TOKEN:connectToken,TGG_PROJECTS_INTERNAL_TOKEN:projectsInternalToken,TGG_DEPLOY_TOKEN:deployToken};
  for(const service of services){
    const serviceSecrets=service.name==='source'?{TGG_SOURCE_GIT_TOKEN:sourceToken}:service.name==='connect'?{TGG_CONNECT_TOKEN:connectToken}:service.name==='projects'?{TGG_PROJECTS_INTERNAL_TOKEN:projectsInternalToken}:service.name==='deploy'?{TGG_DEPLOY_TOKEN:deployToken}:{};
    await startService({...service,env:{...service.env,...serviceSecrets}});
  }
  const buildEnv={...base,TGG_DEPLOY_DATA:path.join(DATA,'deploy'),TGG_DEPLOY_ARTIFACT_ROOT:path.join(DATA,'artifacts'),VITE_TGG_DEPLOY_URL:'http://127.0.0.1:8788'};
  console.log('Building and publishing TGG OS / TGG Hub, browser TGG World and TGG Living City as separate releases...');
  await Promise.all([
    new Promise((resolve,reject)=>{const child=spawn(process.execPath,['tgg-deploy/cli.mjs','build','tgg-os'],{cwd:ROOT,env:buildEnv,stdio:'inherit',windowsHide:true});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error('TGG OS build failed: '+code)));}),
    new Promise((resolve,reject)=>{const child=spawn(process.execPath,['tgg-deploy/cli.mjs','build','tgg-world'],{cwd:ROOT,env:buildEnv,stdio:'inherit',windowsHide:true});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error('TGG World browser build failed: '+code)));}),
    new Promise((resolve,reject)=>{const child=spawn(process.execPath,['tgg-deploy/cli.mjs','build','tgg-living-city'],{cwd:ROOT,env:buildEnv,stdio:'inherit',windowsHide:true});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error('TGG Living City build failed: '+code)));})
  ]);
  console.log('Running TGG platform live certification...');
  run(process.execPath,['scripts/tgg-platform-doctor.mjs','--require-live'],{cwd:ROOT,env:{...buildEnv,TGG_PROJECTS_URL:'http://127.0.0.1:10020',TGG_SOURCE_URL:'http://127.0.0.1:10030',TGG_DEPLOY_URL:'http://127.0.0.1:8788',TGG_PROJECTS_INTERNAL_TOKEN:projectsInternalToken,TGG_DEPLOY_TOKEN:deployToken}});
  console.log('\nTGG local platform ready:');
  console.log('  TGG Hub / TGG OS: http://127.0.0.1:8788');
  console.log('  TGG Source:       http://127.0.0.1:10030');
  console.log('  TGG Projects:     http://127.0.0.1:10020');
  console.log('  TGG World release: registered separately as tgg-world (Host route required)');
  console.log('  TGG Living City: registered separately as tgg-living-city (project path /sites/tgg-living-city/)');
  console.log('  Source Git push token stored privately at: '+tokenFile);
  console.log('  Projects internal token stored privately at: '+PROJECTS_TOKEN_FILE);
  console.log('  Deploy service token stored privately at: '+DEPLOY_TOKEN_FILE);
  console.log('  TGG CONNECT relay: http://127.0.0.1:10050 (token stored privately at '+connectTokenFile+')');
  console.log('  Logs: '+LOGS);
  console.log('  Stop services: node scripts/tgg-platform-start.mjs --stop');
  console.log('\nLocal development host only. Do not expose Source/Projects ports publicly without an authenticated gateway.');
}
main().catch(error=>{console.error('TGG platform start failed:',error.message);process.exitCode=1;});
