#!/usr/bin/env node
/** One-time startup/lock review for the installed TGG Beta controller. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';

const {values:a}=parseArgs({options:{workspace:{type:'string',default:path.join(process.env.USERPROFILE||os.homedir(),'TGG-WORLD-MASTER-2027')}}});
const root=path.resolve(a.workspace);
const proof=path.join(root,'world','.proof','ai-beta');
const controllerLock=path.join(proof,'controller','active.lock');
const workerLock=path.join(proof,'active.lock');
const exists=f=>fs.existsSync(f);
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
function git(...args) {
 const r=spawnSync('git',['-C',root,...args],{windowsHide:true,maxBuffer:16*1024*1024});
 if(r.error||r.status!==0)throw Error('Git failed: '+(r.error?.message||r.stderr?.toString()));
 return r.stdout;
}
function checkRepo() {
 if(process.platform!=='win32')throw Error('This startup helper is for The-Studio Windows host.');
 if(!exists(path.join(root,'world','world.html'))||read(path.join(root,'world','package.json')).name!=='tgg-creative-universe')throw Error('Official browser game missing.');
 if(fs.realpathSync(git('rev-parse','--show-toplevel').toString().trim()).toLowerCase()!==fs.realpathSync(root).toLowerCase())throw Error('Wrong repository root.');
 if(git('branch','--show-current').toString().trim()!=='codex/tgg-world-master-2027')throw Error('Wrong branch; refusing to switch.');
}
function listProcesses() {
 const ps=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance Win32_Process -ErrorAction Stop | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress"],{encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024,timeout:30000});
 if(ps.error||ps.status!==0)throw Error('Windows process inventory failed; no lock changed.');
 const p=JSON.parse(ps.stdout.replace(/^\uFEFF/,''));
 return Array.isArray(p)?p:[p];
}
function lockInfo(file) {
 if(!exists(file))return null;
 if(fs.lstatSync(file).isSymbolicLink()||!fs.lstatSync(file).isFile())throw Error('Unexpected lock type: '+file);
 const bytes=fs.readFileSync(file),data=JSON.parse(bytes.toString('utf8'));
 if(!Number.isInteger(data.pid)||data.pid<=0||!Number.isFinite(Date.parse(data.started)))throw Error('Invalid lock, inspect manually: '+file);
 if(file===workerLock) {
  const rd=path.resolve(data.runDir||'');
  if(path.dirname(rd).toLowerCase()!==proof.toLowerCase()||!path.basename(rd).endsWith('-'+data.pid))throw Error('Invalid worker evidence directory.');
 }
 return {file,data,fingerprint:hash(bytes)};
}
function belongsToBeta(p, info) {
 const name=String(p.Name||'').toLowerCase(), cmd=String(p.CommandLine||'').toLowerCase();
 if(!/^(node|codex|cmd|powershell|pwsh|chrome|chromium|msedge)(\.exe)?$/.test(name))return false;
 if(Number(p.ProcessId)===process.pid)return false;
 if(!cmd && /^(node|codex)(\.exe)?$/.test(name))return true; // unverifiable potentially relevant worker
 // The startup helper itself and its process-inventory subprocess are not workers.
 if(cmd.includes('tgg-ai-beta-start.mjs')||cmd.includes('get-ciminstance win32_process'))return false;
 return cmd.includes('tgg-ai-beta-autopilot.mjs')||cmd.includes('tgg-ai-beta-controller.mjs')||
  (info.data.runDir&&cmd.includes(info.data.runDir.toLowerCase()))||
  (/node|codex/.test(name)&&/tgg-playtest-matrix\.mjs|capture-horizon-cabin\.mjs|acceptance-continuous\.mjs|gate-walkability\.mjs|build-game-runtime\.mjs|codex(?:\.exe)?[" ]+exec\b|\/codex[" ]+exec\b/.test(cmd));
}
function descendants(processes,pid) {
 const family=new Set([pid]);
 let changed=true;
 while(changed){changed=false;for(const p of processes){const id=Number(p.ProcessId);if(family.has(Number(p.ParentProcessId))&&!family.has(id)){family.add(id);changed=true;}}}
 return processes.filter(p=>Number(p.ProcessId)!==pid&&family.has(Number(p.ProcessId)));
}
function receiptFor(info) {
 const f=info.file===workerLock?path.join(info.data.runDir,'status.json'):path.join(proof,'controller','status.json');
 try{return read(f);}catch{return null;}
}
function terminal(r){return !!r?.finished&&r.status!=='running';}
function report(info,prefix) {
 const r=receiptFor(info),last=r?.rounds?.at(-1)||r?.lastReceipt?.rounds?.at(-1),m=last?.matrix||last?.smoke;
 console.log(prefix+' | PID '+info.data.pid+' | '+(r?.status||'no receipt yet'));
 if(m?.valid)console.log('Matrix: '+m.passed+' passed, '+m.failed+' failed, '+m.untested+' untested');
 console.log('Evidence: '+(info.data.runDir||path.dirname(info.file)));
}
function archive(info) {
 // Recheck both owner and associated processes just before a non-destructive rename.
 const latest=lockInfo(info.file);
 if(!latest||latest.fingerprint!==info.fingerprint)throw Error('Lock changed during review. Nothing archived.');
 const ps=listProcesses();
 if(ps.some(p=>Number(p.ProcessId)===info.data.pid)||descendants(ps,info.data.pid).length||ps.some(p=>belongsToBeta(p,info)))throw Error('A matching process or descendant is still present. Nothing archived.');
 const current=lockInfo(info.file);
 if(!current||current.fingerprint!==info.fingerprint)throw Error('Lock changed during final review.');
 const dest=info.file+'.reviewed-stale-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid;
 fs.renameSync(info.file,dest);
 console.log('Archived inactive lock (not deleted): '+dest);
}
function sameOwner(p,info) {
 const cmd=String(p?.CommandLine||'').toLowerCase();
 return info.file===workerLock?cmd.includes('tgg-ai-beta-autopilot.mjs'):cmd.includes('tgg-ai-beta-controller.mjs');
}
async function checkLocks() {
 // Check controller first; it owns any active V3 worker underneath it.
 for(const file of [controllerLock,workerLock]){
  const info=lockInfo(file);if(!info)continue;
  const ps=listProcesses(),owner=ps.find(p=>Number(p.ProcessId)===info.data.pid);
  if(owner){
   if(!sameOwner(owner,info)){report(info,'Lock PID is occupied by an unrecognized process');throw Error('Cannot verify lock ownership. No process stopped or lock changed.');}
   report(info,'Existing verified beta process is already running');
   // Never run a second controller while a controller exists.
   if(file===controllerLock){console.log('The current controller already owns the campaign; leaving it running.');return false;}
   console.log('Waiting for the current V3 worker to finish, rather than starting a duplicate...');
   // Limited monitor: 24 hours, no process termination and no automatic restart for genuine blockers.
   const deadline=Date.now()+24*60*60*1000;
   while(Date.now()<deadline){
    await wait(30000);
    const current=lockInfo(file);
    if(!current)break;
    if(current.fingerprint!==info.fingerprint)throw Error('Lock ownership changed. Recheck before continuing.');
    const all=listProcesses(), live=all.find(p=>Number(p.ProcessId)===info.data.pid);
    if(!live){
     if(descendants(all,info.data.pid).length||all.some(p=>belongsToBeta(p,info)))throw Error('Worker exited but a possible child remains. Lock preserved.');
     archive(info);break;
    }
    if(!sameOwner(live,info))throw Error('Worker PID now belongs to an unrecognized process.');
    report(info,'Existing V3 active');
   }
   if(exists(file))throw Error('Monitoring period ended; lock preserved.');
   // A terminal receipt can precede OS process exit by a short interval.
   for(let i=0;i<10;i++){const ps=listProcesses();if(!ps.some(p=>Number(p.ProcessId)===info.data.pid)&&!descendants(ps,info.data.pid).length&&!ps.some(p=>belongsToBeta(p,info)))break; if(i===9)throw Error('Possible beta processes remain after lock release. No duplicate started.');await wait(3000);}
   const receipt=receiptFor(info);
   if(receipt?.status==='registered-checks-passed'&&receipt.allRegisteredMatrixPassed===true){console.log('Existing V3 already finished its registered checks. No duplicate campaign started.');return false;}
   if(terminal(receipt)&&receipt.status==='round-limit'){console.log('Prior worker reached its round limit. Starting the authorized controller campaign.');}
   else if(!terminal(receipt)){throw Error('Existing worker ended without a terminal receipt. Archived only if inactive; inspect evidence before continuing.');}
   else {throw Error('Existing worker ended with '+receipt.status+': '+(receipt.note||'Review evidence.'));}
  }else{
   report(info,'Recorded lock owner is no longer running');
   if(descendants(ps,info.data.pid).length||ps.some(p=>belongsToBeta(p,info)))throw Error('Possible surviving beta process; no lock changed.');
   archive(info);
   // This explicit owner-authorized fresh launch recovers a crashed/stale lock.
   // It does not change any game files or delete old receipts.
  }
 }
 return true;
}
try{
 checkRepo();
 if(await checkLocks()){
  const bytes=git('cat-file','blob','d3ab3685047149b8a1b4e6de20b644a8ebfc597a');
  if(hash(bytes)!=='467f94467d16d8c2b9d3d93791cee45e3b4c704e71b2c2a78a8278628953713e')throw Error('Controller verification failed.');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'TGG-Controller-'));
  const script=path.join(tmp,'TGG-AI-Beta-Controller.mjs');fs.writeFileSync(script,bytes);
  const r=spawnSync(process.execPath,[script,'--workspace',root,'--install','--start','--max-rounds','20'],{stdio:'inherit'});
  if(r.error)throw r.error;
  process.exitCode=r.status??1;
 }
}catch(e){console.error('TGG STARTUP: '+e.message);process.exitCode=1;}
