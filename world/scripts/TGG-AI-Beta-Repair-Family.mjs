#!/usr/bin/env node
/** Evidence-backed, narrowly scoped repair for the two reproduced TGG beta failures. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
const {values:a}=parseArgs({options:{
  workspace:{type:'string',default:path.join(process.env.USERPROFILE||os.homedir(),'TGG-WORLD-MASTER-2027')},
  'start-controller':{type:'boolean',default:false},
}});
const root=path.resolve(a.workspace),world=path.join(root,'world');
const proof=path.join(world,'.proof','ai-beta');
const stamp=new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid;
const out=path.join(proof,'known-family-repair-'+stamp);
const hash=b=>createHash('sha256').update(b).digest('hex');
const exists=f=>fs.existsSync(f);
const read=f=>fs.readFileSync(f,'utf8');
const node=process.execPath;
const git=(...args)=>{
 const r=spawnSync('git',['-C',root,...args],{encoding:'utf8',windowsHide:true,maxBuffer:32*1024*1024});
 if(r.error||r.status!==0)throw Error('Git failed: '+(r.error?.message||r.stderr));
 return r.stdout.trim();
};
const ledger={status:'running',started:new Date().toISOString(),changes:[],checks:[]};
function receipt(){fs.writeFileSync(path.join(out,'repair-receipt.json'),JSON.stringify(ledger,null,2)+'\n');}
function guard(){
 if(git('branch','--show-current')!=='codex/tgg-world-master-2027')throw Error('Wrong branch. Nothing switched.');
 if(!exists(path.join(world,'world.html'))||JSON.parse(read(path.join(world,'package.json'))).name!=='tgg-creative-universe')throw Error('Wrong game.');
 if(fs.realpathSync(git('rev-parse','--show-toplevel'))!==fs.realpathSync(root))throw Error('Wrong repository root.');
 if(exists(path.join(proof,'active.lock'))||exists(path.join(proof,'controller','active.lock')))throw Error('A beta job is active or has a lock. Run the startup helper; no source edits made.');
}
function safeSource(rel){
 const f=path.join(world,rel);
 // Do not edit symlinked paths or source outside the official worktree.
 const actual=fs.realpathSync(f),relative=path.relative(fs.realpathSync(world),actual);
 if(relative.startsWith('..')||path.isAbsolute(relative)||fs.lstatSync(f).isSymbolicLink())throw Error('Unsafe source path '+rel);
 return f;
}
function exactlyOnce(text,needle,replacement){
 if(text.split(needle).length!==2)throw Error('Expected one source anchor: '+needle.slice(0,110));
 return text.replace(needle,replacement);
}
function saveEdit(rel,original,next){
 if(original===next)return null;
 const file=safeSource(rel),before=Buffer.from(original,'utf8'),after=Buffer.from(next,'utf8');
 if(!fs.readFileSync(file).equals(before))throw Error('Source changed concurrently: '+rel);
 if(git('rev-parse','HEAD')!==ledger.revision)throw Error('Git revision changed.');
 const backup=path.join(out,'original',rel);fs.mkdirSync(path.dirname(backup),{recursive:true});
 fs.writeFileSync(backup,before,{flag:'wx'});fs.writeFileSync(file,after);
 const record={path:rel,before:hash(before),after:hash(after),backup,status:'applied'};
 ledger.changes.push(record);receipt();console.log('EDIT '+rel);return record;
}
function restore(record){
 if(!record)return;
 const f=safeSource(record.path);
 if(hash(fs.readFileSync(f))!==record.after)throw Error('Concurrent edit detected; leaving source and backup untouched: '+record.path);
 fs.writeFileSync(f,fs.readFileSync(record.backup));record.status='restored';receipt();
 console.log('Restored original '+record.path);
}
function check(label,args){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^TGG_/i.test(k)&&! /^(OPENAI_API_KEY|CODEX_API_KEY|ANTHROPIC_API_KEY)$/i.test(k)));
 env.TGG_COOP='0';
 const f=path.join(out,label+'.log'),fd=fs.openSync(f,'w');
 let r;try{r=spawnSync(node,args,{cwd:world,env,stdio:['ignore',fd,fd],windowsHide:true,timeout:20*60*1000});}finally{fs.closeSync(fd);}
 const ok=r.status===0&&!r.error;
 ledger.checks.push({label,exit:r.status,ok,log:f});receipt();
 console.log((ok?'PASS ':'FAIL ')+label+' | '+f);
 if(!ok)console.log(read(f).split(/\r?\n/).slice(-28).join('\n'));
 return ok;
}
function diagnoseCodex(){
 // Summarize the last failed agent attempt, without exporting complete logs.
 const runs=fs.readdirSync(proof,{withFileTypes:true}).filter(x=>x.isDirectory()&&/^\d{4}-/.test(x.name)).map(x=>x.name).sort().reverse();
 for(const r of runs){
  const f=path.join(proof,r,'status.json');let s;try{s=JSON.parse(read(f));}catch{continue;}
  if(s.status!=='no-source-change')continue;
  const attempts=s.rounds?.at(-1)?.repairAttempts||[];
  const details=[];
  for(const a of attempts){
   if(!a.logfile||!exists(a.logfile))continue;
   const lines=read(a.logfile).split(/\r?\n/);const types={};let messages=0;
   for(const line of lines){try{const o=JSON.parse(line);const t=o.item?.type||o.type||'unknown';types[t]=(types[t]||0)+1;if(t==='agent_message')messages++;}catch{}}
   details.push({log:a.logfile,events:types,agentMessages:messages});
  }
  ledger.priorAgentAttempts=details;console.log('Prior Codex event counts: '+JSON.stringify(details));receipt();break;
 }
}
let ownedLock=false,repairLock=path.join(proof,'known-family-repair.lock');
try{
 guard();fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(repairLock,JSON.stringify({pid:process.pid,started:ledger.started}),{flag:'wx'});ownedLock=true;
 // Recheck after acquiring this repair-specific lock. Do not remove runner locks.
 guard();ledger.revision=git('rev-parse','HEAD');receipt();diagnoseCodex();
 ledger.repairProblems=[];ledger.focusedPasses=[];
 try {
 const familyRel='src/world/game/family-home.js',kitRel='src/world/game/home-grounds.js';
 const original=read(safeSource(familyRel)),kit=read(safeSource(kitRel));
 if(!kit.includes("tag: 'yard-shed'")||!kit.includes("tag: 'garden-bed'")||!kit.includes('export function buildHomeGrounds('))throw Error('Local yard kit does not match the known implementation; inspect instead of guessing.');
 let family=original;
 if(!/\bbuildHomeGrounds\s*\(\s*\{/.test(family)){
  if(!family.includes('const withPracticals =')||!family.includes('  garden(root, colliders);'))throw Error('Family-home assembly differs from known source.');
  const eol=family.includes('\r\n')?'\r\n':'\n';
  if(!/import\s*\{[^}]*\bbuildHomeGrounds\b[^}]*\}\s*from\s*['"]\.\/home-grounds\.js['"]/.test(family)){
   const anchor="import { buildFamilyFrontage, buildStackhouseRoof } from './family-frontage.js';";
   family=exactlyOnce(family,anchor,anchor+eol+"import { buildHomeGrounds } from './home-grounds.js';");
  }
  family=exactlyOnce(family,'  garden(root, colliders);','  garden(root, colliders);'+eol+'  buildHomeGrounds({ root, colliders, withLight: withPracticals });');
 }
 const familyChange=saveEdit(familyRel,original,family);
 try {
  if(!check('family-grounds-unit',['--test','test/world-home-grounds.test.js'])||
     !check('walkability-unit',['--test','test/walkability.test.js'])||
     !check('walkability-gate',['scripts/gate-walkability.mjs']))throw Error('The yard change does not pass all focused geometry regressions.');
 }catch(e){restore(familyChange);throw e;}
 ledger.focusedPasses.push('yard-geometry');
 }catch(e){ledger.repairProblems.push({repair:'yard-geometry',reason:e.message});console.error('Yard repair: '+e.message);receipt();}
 try {
 const matrixRel='scripts/tgg-playtest-matrix.mjs';
 const session=read(safeSource('src/world/game/session.js')),pad=read(safeSource('src/world/game/controller.js'));
 const old=read(safeSource(matrixRel));
 let matrix=old;
 // The runtime contract explicitly makes A/D (and pad horizontal input) turn on foot.
 if(!session.includes('touchWalkVector(input.touchWalk ? input.x : 0, input.y, heading)')||!session.includes("keys.has('w')")||!session.includes("keys.has('a')")||!pad.includes('gameplayPad('))throw Error('Local walking control contract is different; inspect actual input before changing the test.');
 if(matrix.includes("const key=kind==='gas'?'KeyW':'KeyA';")){
  matrix=exactlyOnce(matrix,"const key=kind==='gas'?'KeyW':'KeyA';","// A/D turn on foot; actual forward movement uses W.\n    const key='KeyW';".replace('\n',matrix.includes('\r\n')?'\r\n':'\n'));
  matrix=exactlyOnce(matrix,'window.tggQAPad.axes[0]=-.8;','window.tggQAPad.axes[1]=-.8;');
  matrix=exactlyOnce(matrix,'window.tggQAPad.axes[0]=0;','window.tggQAPad.axes[1]=0;');
  matrix=exactlyOnce(matrix,'{...point,x:point.x-30}','{...point,y:point.y-30}');
 }else if(!matrix.includes("const key='KeyW';")||!matrix.includes('window.tggQAPad.axes[1]=-.8;')||!matrix.includes('{...point,y:point.y-30}')){
  throw Error('Matrix control code differs from the known version. No speculative edit.');
 }
 const matrixChange=saveEdit(matrixRel,old,matrix);
 if(!check('matrix-syntax',['--check',matrixRel])){restore(matrixChange);throw Error('Matrix source syntax check failed.');}
 ledger.focusedPasses.push('matrix-walk-input');
 }catch(e){ledger.repairProblems.push({repair:'matrix-walk-input',reason:e.message});console.error('Matrix repair: '+e.message);receipt();}
 ledger.status=ledger.repairProblems.length===0?'focused-repairs-passed':ledger.focusedPasses.length?'partial-repair':'blocked';ledger.finished=new Date().toISOString();receipt();
 console.log('FOCUSED REPAIR STATUS: '+ledger.status+'. Actual 172-matrix playtest still required.');
 if(ledger.status==='blocked')process.exitCode=1;
 console.log('Evidence: '+out);
}catch(e){ledger.status='blocked';ledger.note=e.message;ledger.finished=new Date().toISOString();if(exists(out))receipt();console.error('TGG REPAIR: '+e.message);process.exitCode=1;}
finally{if(ownedLock){try{fs.unlinkSync(repairLock);}catch{}}}
if(['focused-repairs-passed','partial-repair'].includes(ledger.status)&&a['start-controller']){
 const controller=path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'TGG','AI-Beta','TGG-AI-Beta-Controller.mjs');
 const expected='467f94467d16d8c2b9d3d93791cee45e3b4c704e71b2c2a78a8278628953713e';
 if(!exists(controller)||hash(fs.readFileSync(controller))!==expected){console.error('Verified installed controller not found. Start through the previously verified launcher.');process.exitCode=1;}
 else {console.log('Starting verified TGG AI Beta Controller...');const r=spawnSync(node,[controller,'--workspace',root,'--start','--max-rounds','20'],{stdio:'inherit'});process.exitCode=r.status??1;}
}
