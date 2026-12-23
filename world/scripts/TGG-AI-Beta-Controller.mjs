#!/usr/bin/env node
/**
 * TGG AI Beta Controller v1.0 — persistent local supervisor for verified V3.
 * No network server, OS-wide input, deployment, credential setup or new game.
 * Install once; run Start-TGG-AI-Beta.cmd from the installation folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';

const WORKER_BLOB = '576d086685e56dde50b0a3c5d5af72e95223bae8';
const WORKER_SHA = '8e12181dcfeacd8dd2c47ed6a7b3ff7193500b4aed74eb4d254271ecff381124';
const BRANCH = 'codex/tgg-world-master-2027';
const {values:a} = parseArgs({options:{
  workspace:{type:'string',default:path.join(process.env.USERPROFILE||os.homedir(),'TGG-WORLD-MASTER-2027')},
  'install':{type:'boolean',default:false},
  'start':{type:'boolean',default:false},
  'status':{type:'boolean',default:false},
  'stop':{type:'boolean',default:false},
  'max-rounds':{type:'string',default:'20'},
}});
const root=path.resolve(a.workspace);
const world=path.join(root,'world');
const proof=path.join(world,'.proof','ai-beta');
const home=path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'TGG','AI-Beta');
const worker=path.join(home,'TGG-AI-Beta-Autopilot.mjs');
const controller=path.join(home,'TGG-AI-Beta-Controller.mjs');
const stateDir=path.join(proof,'controller');
const stateFile=path.join(stateDir,'status.json');
const lock=path.join(stateDir,'active.lock');
const stopFile=path.join(stateDir,'stop-after-batch');
const hash=b=>createHash('sha256').update(b).digest('hex');
const mkdir=d=>fs.mkdirSync(d,{recursive:true});
const now=()=>new Date().toISOString();
const exists=f=>fs.existsSync(f);
const read=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch{return null;}};
function writeState(st) {
  st.updated=now(); const temp=stateFile+'.'+process.pid+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(st,null,2)+'\n');fs.renameSync(temp,stateFile);
}
function git(...args) {
  const r=spawnSync('git',['-C',root,...args],{windowsHide:true,maxBuffer:16*1024*1024});
  if(r.error||r.status!==0)throw Error('Git failed: '+(r.error?.message||r.stderr?.toString('utf8')));
  return r.stdout;
}
function checkRepo() {
  if(Number(process.versions.node.split('.')[0])<22)throw Error('Node.js 22+ required.');
  if(!exists(path.join(world,'world.html'))||read(path.join(world,'package.json'))?.name!=='tgg-creative-universe')throw Error('Official TGG browser game not found.');
  if(fs.realpathSync(git('rev-parse','--show-toplevel').toString('utf8').trim())!==fs.realpathSync(root))throw Error('Select the exact game repository root.');
  if(git('branch','--show-current').toString('utf8').trim()!==BRANCH)throw Error('Wrong checkout; no branch will be changed.');
}
function writeVerified(file, bytes) {
  if(exists(file)) {
    if(fs.lstatSync(file).isSymbolicLink())throw Error('Refusing symlink: '+file);
    if(!fs.readFileSync(file).equals(bytes))throw Error('Existing local controller file differs; preserve and review it before replacing: '+file);
    return;
  }
  fs.writeFileSync(file,bytes,{flag:'wx'});
}
function cmdArg(s) {
  if(/["%\r\n]/.test(s))throw Error('Unsupported launcher path: '+s);
  return '"'+s+'"';
}
function install() {
  checkRepo();
  if(exists(lock)||exists(path.join(proof,'active.lock')))throw Error('A previous beta run is active or needs lock review.');
  const bytes=git('cat-file','blob',WORKER_BLOB);
  if(hash(bytes)!==WORKER_SHA)throw Error('V3 worker verification failed.');
  const self=fs.readFileSync(fileURLToPath(import.meta.url));
  mkdir(home);
  writeVerified(worker,bytes);
  writeVerified(controller,self);
  const command=cmdArg(process.execPath)+' '+cmdArg(controller)+' --workspace '+cmdArg(root);
  // Keep launchers scoped to the installed controller; no startup task or admin access.
  const start='@echo off\r\n'+command+' --start --max-rounds 20\r\necho.\r\npause\r\n';
  const status='@echo off\r\n'+command+' --status\r\necho.\r\npause\r\n';
  const stop='@echo off\r\n'+command+' --stop\r\necho.\r\npause\r\n';
  for(const [name,body] of Object.entries({'Start-TGG-AI-Beta.cmd':start,'Status-TGG-AI-Beta.cmd':status,'Stop-TGG-AI-Beta.cmd':stop}))writeVerified(path.join(home,name),Buffer.from(body));
  console.log('Installed and verified TGG AI Beta Controller: '+home);
}
function childReceipt(pid,started=null) {
  if(!pid||!exists(proof))return null;
  const names=fs.readdirSync(proof,{withFileTypes:true}).filter(x=>x.isDirectory()&&x.name.endsWith('-'+pid));
  return names.map(n=>read(path.join(proof,n.name,'status.json'))).filter(r=>r&&(!started||String(r.started)>=started)).sort((a,b)=>String(b.started).localeCompare(String(a.started)))[0]||null;
}
function show() {
  const s=read(stateFile);
  if(!s){console.log('No controller campaign has run yet.');return;}
  const receipt=childReceipt(s.childPid,s.batches?.at(-1)?.started)||s.lastReceipt;
  const r=receipt?.rounds?.at(-1);
  const m=r?.matrix||r?.smoke;
  console.log('TGG WORLD 2027 AI BETA CONTROLLER');
  console.log('State: '+s.status+' | '+(s.note||''));
  console.log('Updated: '+s.updated);
  console.log('Round budget consumed: '+s.roundsUsed+'/'+s.maxRounds);
  if(receipt) {
    console.log('Worker: '+receipt.status+' | round '+(r?.number||0));
    console.log('Matrix: '+(m?.valid?(m.passed+' passed / '+m.failed+' failed / '+m.untested+' untested ('+m.total+' total)'):'No valid scorecard yet'));
    console.log('Evidence: '+receipt.runDir);
  }
  console.log('State file: '+stateFile);
}
function metric(round) {
  if(!round)return null;
  const m=round.matrix||round.smoke;
  const stages=round.stages||[];
  // Never interpret absent/invalid matrix or incomplete stage records as passing.
  const passed=m?.valid?m.passed:0;
  const failed=m?.valid?m.failed:172;
  const failedStages=stages.filter(s=>!s.ok).map(s=>s.label);
  const successfulStages=stages.filter(s=>s.ok).map(s=>s.label);
  return {passed,failed,failedStages,successfulStages};
}
function improves(before,after) {
  if(!before||!after)return false;
  // A lower count of failures is not progress if it comes from lost coverage.
  if(after.passed<before.passed)return false;
  // New failures from newly reached stages are allowed: a successful house
  // repair opens the full matrix, which may expose previously untested bugs.
  // But do not continue if a previously green stage has become red.
  if(after.failedStages.some(x=>before.successfulStages.includes(x)))return false;
  const recovered=before.failedStages.some(x=>after.successfulStages.includes(x)&&!after.failedStages.includes(x));
  return after.passed>before.passed || (recovered && after.failed<=before.failed);
}
function verifyWorker() {
  if(!exists(worker)||fs.lstatSync(worker).isSymbolicLink()||hash(fs.readFileSync(worker))!==WORKER_SHA)throw Error('Pinned local V3 worker missing or modified.');
}
async function supervise() {
  checkRepo();verifyWorker();
  const budget=Number(a['max-rounds']);
  if(!Number.isInteger(budget)||budget<2||budget>60)throw Error('Campaign budget must be 2–60 test rounds.');
  mkdir(stateDir);
  if(exists(path.join(proof,'active.lock')))throw Error('V3 runner already active or has an unresolved lock. Review, do not delete automatically.');
  let fd;
  try{fd=fs.openSync(lock,'wx');}catch{throw Error('Controller lock already exists. Review existing process; no second instance started.');}
  fs.writeFileSync(fd,JSON.stringify({pid:process.pid,started:now()}));fs.closeSync(fd);
  const st={schema:'tgg.beta-controller.v1',workspace:root,branch:BRANCH,revision:git('rev-parse','HEAD').toString('utf8').trim(),started:now(),status:'running',maxRounds:budget,roundsUsed:0,batches:[],childPid:null};
  let child=null, signalStop=false, timer=null;
  const interrupt=()=>{signalStop=true;st.note='Stop requested; current worker may finish or stop through its own signal handler.';writeState(st);};
  process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);
  try {
    if(exists(stopFile))fs.unlinkSync(stopFile); // explicit new start clears previous stop request
    writeState(st);
    let previousEnd=null;
    while(st.roundsUsed<budget) {
      if(signalStop||exists(stopFile)){st.status='stopped';st.note='Stop requested; no further batch started.';break;}
      checkRepo();verifyWorker();
      if(git('rev-parse','HEAD').toString('utf8').trim()!==st.revision)throw Error('Git HEAD changed between batches; reconcile before restarting.');
      if(exists(path.join(proof,'active.lock')))throw Error('Unresolved worker lock.');
      const count=Math.min(6,budget-st.roundsUsed);
      if(count<2){st.status='budget-exhausted';st.note='Remaining budget insufficient for a repair and independent retest.';break;}
      const batch={number:st.batches.length+1,started:now(),roundsAllocated:count};
      st.batches.push(batch);st.childPid=null;writeState(st);
      console.log('\n=== TGG autonomous beta batch '+batch.number+' | '+count+' rounds ===');
      child=spawn(process.execPath,[worker,'--workspace',root,'--auto-fix','--max-rounds',String(count)],{cwd:world,stdio:'inherit',windowsHide:true});
      st.childPid=child.pid||null;batch.pid=st.childPid;writeState(st);
      const outcome=await new Promise(resolve=>{
        child.once('error',e=>resolve({code:null,error:e.message}));
        child.once('close',(code,signal)=>resolve({code,signal}));
        timer=setInterval(()=>{try{const live=childReceipt(st.childPid,batch.started);if(live){st.lastReceipt=live;writeState(st);}}catch{}},15000);
      });
      clearInterval(timer);timer=null;child=null;
      const receipt=childReceipt(batch.pid,batch.started);
      batch.exitCode=outcome.code;batch.signal=outcome.signal;batch.finished=now();
      batch.evidence=receipt?.runDir||null;batch.workerStatus=receipt?.status||null;
      st.childPid=null;st.lastReceipt=receipt||st.lastReceipt;
      if(!receipt||!Array.isArray(receipt.rounds)||receipt.revision!==st.revision||receipt.branch!==BRANCH||receipt.autoFix!==true){st.status='blocked';st.note='Worker ended without a valid matching receipt. '+(outcome.error||'Inspect terminal output.');break;}
      if(receipt.rounds.length>count){st.status='blocked';st.note='Worker exceeded its allocated round budget.';break;}
      st.roundsUsed+=receipt.rounds.length;
      const first=metric(receipt.rounds[0]),end=metric(receipt.rounds.at(-1));
      batch.firstMetric=first;batch.finalMetric=end;writeState(st);
      if(signalStop||exists(stopFile)){st.status='stopped';st.note='Stop requested; no further batch started.';break;}
      const last=receipt.rounds.at(-1);
      const finalMatrix=last?.matrix;
      const allPassed=outcome.code===0&&receipt.status==='registered-checks-passed'&&receipt.allRegisteredMatrixPassed===true&&finalMatrix?.valid&&finalMatrix.total>=172&&finalMatrix.passed===finalMatrix.total&&finalMatrix.failed===0&&finalMatrix.untested===0&&['desktop-720p','tv-1080p','mobile','xbox'].every(p=>finalMatrix.passedSmoke?.includes(p))&&last.stages?.every(x=>x.ok)&&['fresh-career-keyboard','fresh-career-touch'].every(label=>last.stages?.some(x=>x.label===label&&x.ok));
      if(allPassed){st.status='registered-checks-passed';st.note='All registered gameplay checks and opening acceptance passed. Physical device and optional content remain separate.';break;}
      if(receipt.status!=='round-limit'||outcome.code!==1){st.status='blocked';st.note='Worker stopped: '+receipt.status+'. '+(receipt.note||'Review the evidence.');break;}
      if(!improves(first,end)||(previousEnd&&!improves(previousEnd,end))){st.status='no-measurable-progress';st.note='No verified improvement across the batch; preventing repeated repair loops.';break;}
      previousEnd=end;
      if(st.roundsUsed>=budget){st.status='budget-exhausted';st.note='Campaign reached its bounded test/repair budget.';break;}
      st.note='Verified improvement; automatically beginning the next repair batch.';writeState(st);
      console.log(st.note);
    }
    if(st.status==='running'){st.status='budget-exhausted';st.note='Campaign budget reached.';}
  }catch(e){st.status='blocked';st.note=e.message;}
  finally {
    if(timer)clearInterval(timer);
    // Do not kill arbitrary processes, delete the worker lock, or reset game files.
    st.finished=now();
    try {
      writeState(st);
      const history=path.join(stateDir,'history');mkdir(history);
      fs.writeFileSync(path.join(history,st.started.replace(/[:.]/g,'-')+'-'+process.pid+'.json'),JSON.stringify(st,null,2)+'\n',{flag:'wx'});
    } finally {try{fs.unlinkSync(lock);}catch{}}

    process.removeListener('SIGINT',interrupt);process.removeListener('SIGTERM',interrupt);
    show();process.exitCode=st.status==='registered-checks-passed'?0:1;
  }
}
try {
  if(a.install)install();
  if(a.stop){if(!exists(lock))console.log('No active controller.');else {fs.writeFileSync(stopFile,'stop requested '+now()+'\n');console.log('Stop requested. Controller will not begin another batch; Ctrl+C in its terminal stops the active worker.');}}
  else if(a.status)show();
  else if(a.start)await supervise();
  else if(!a.install)console.log('Use --install --start once, or --start / --status / --stop.');
}catch(e){console.error('TGG controller: '+e.message);process.exitCode=1;}
