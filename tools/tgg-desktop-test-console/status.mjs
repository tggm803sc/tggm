import {randomUUID} from 'node:crypto';
import {mkdir,readdir,open,lstat,unlink,rmdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const laneOwners=new Set(['chester-route','superstar','gate-9-audio','graphics','device-matrix','second-spin','annex','motors','court','walnut','console-viewer','console-qa','console-autonomous']);
const stages=new Set(['pending','running','passed','failed','blocked']);
const superheroStages=new Set(['ready','walking-out','approaching-car','seated','manual','blocked']);
const sha=/^[a-f0-9]{40}$/;
const token=/^[a-f0-9-]{36}$/;
const timeout=30_000;
export const pipeline=Object.freeze([
  {id:'pr-1133',title:'PR #1133 · Couch Crew',description:'Release priority 1 · exact tested commit only'},
  {id:'pr-1150',title:'PR #1150 · Express coach',description:'Release priority 2 · exact tested commit only'},
  {id:'second-spin',title:'Second Spin Records',description:'Chester landmark'},
  {id:'annex',title:'Studio 808 Annex',description:'Chester landmark'},
  {id:'motors',title:'TGG Motors Yard',description:'Chester landmark'},
  {id:'court',title:'3v3 Basketball Court',description:'Chester landmark'},
  {id:'walnut',title:'Walnut Crossing',description:'Chester landmark'},
  {id:'chester-route',title:'Chester → Charlotte',description:'Garage through Exit 65 and I-77 North'},
  {id:'gate-9-audio',title:'Gate 9 audio',description:'Ten authored cues and arrival framing'},
  {id:'superstar',title:'TGG Superstar',description:'Native F8 path and manual takeover'},
  {id:'graphics',title:'Graphics & performance',description:'RTX frame timing on exact build'},
  {id:'device-matrix',title:'Device matrix',description:'Browser cases, not physical certification'},
]);
const acceptableTime=(ms,now)=>Number.isSafeInteger(ms)&&ms>0&&ms<=now;

async function readSafe(file,max=16_384){
  try{
    const st=await lstat(file);
    if(!st.isFile()||st.size>max)return {kind:'invalid'};
    const handle=await open(file,'r');
    try{
      const opened=await handle.stat();
      if(!opened.isFile()||opened.size>max||opened.ino!==st.ino||opened.dev!==st.dev)return {kind:'invalid'};
      const raw=Buffer.alloc(max+1);
      const {bytesRead}=await handle.read(raw,0,raw.length,0);
      if(bytesRead>max)return {kind:'invalid'};
      return {kind:'data',value:JSON.parse(raw.toString('utf8',0,bytesRead))};
    }finally{await handle.close();}
  }catch(error){return {kind:error.code==='ENOENT'?'missing':'invalid'};}
}

export function createGpuLane({stateDir,now=Date.now}){
  const lock=join(stateDir,'gpu-lane.lock');
  const metadata=key=>join(lock,key+'.json');
  const metadataValid=(m,key)=>Boolean(m&&m.lease===key&&laneOwners.has(m.owner)&&sha.test(m.build)&&acceptableTime(m.startedAt,now()));
  async function inspect(){
    let files;
    try{if(!(await lstat(lock)).isDirectory())return {state:'unknown',reason:'invalid-lock'};
      files=await readdir(lock);}
    catch(error){return error.code==='ENOENT'?{state:'unclaimed',coverage:'cooperating-runners-only'}:{state:'unknown',reason:'lock-unreadable'};}
    if(files.length!==1||!files[0].endsWith('.json'))return {state:'unknown',reason:'lock-incomplete'};
    const key=files[0].slice(0,-5);
    if(!token.test(key))return {state:'unknown',reason:'invalid-lock'};
    const m=(await readSafe(metadata(key),1024)).value;
    // The separately installed, verified direct Ollama runner deliberately has
    // no World commit SHA. Observe its own lease schema without granting the
    // console authority to release it or treating it as a gameplay receipt.
    if(m?.owner==='tgg-coder-local'&&m.lease===key&&Number.isSafeInteger(m.pid)&&m.pid>0&&
       ['qwen2.5-coder:7b','qwen3.5:4b'].includes(m.model)&&m.version==='1.0.0'&&
       typeof m.startedAt==='string'&&acceptableTime(Date.parse(m.startedAt),now()))
      return {state:'held',owner:m.owner,build:null,startedAt:Date.parse(m.startedAt),coverage:'cooperating-runners-only'};
    if(!metadataValid(m,key))return {state:'unknown',reason:'invalid-lock'};
    return {state:'held',owner:m.owner,build:m.build,startedAt:m.startedAt,coverage:'cooperating-runners-only'};
  }
  return {
    inspect,
    async owns({owner,build,lease}={}){
      if(!laneOwners.has(owner)||!sha.test(build)||!token.test(lease))return false;
      const m=(await readSafe(metadata(lease),1024)).value;
      return metadataValid(m,lease)&&m.owner===owner&&m.build===build;
    },
    async acquire({owner,build}={}){
      if(!laneOwners.has(owner)||!sha.test(build))return {ok:false,reason:'invalid-request'};
      try{await mkdir(lock);}catch(error){return {ok:false,reason:error.code==='EEXIST'?'already-held-or-unverified':'lock-unavailable'};}
      const lease=randomUUID(),startedAt=now();
      try{await writeFile(metadata(lease),JSON.stringify({lease,owner,build,startedAt}),{flag:'wx',mode:0o600});}
      catch{return {ok:false,reason:'lock-incomplete'};} // Fail closed; no guessing on recovery.
      return {ok:true,lease};
    },
    async release({owner,lease}={}){
      if(!laneOwners.has(owner)||!token.test(lease))return false;
      const m=(await readSafe(metadata(lease),1024)).value;
      if(!metadataValid(m,lease)||m.owner!==owner)return false;
      try{
        // Only one caller can unlink the lease-generation file. The holding
        // directory exists until that same caller finishes the release.
        await unlink(metadata(lease));
        await rmdir(lock);
        return true;
      }catch{return false;}
    }
  };
}

function publicTask(data,now){
  if(!data||!stages.has(data.state)||!sha.test(data.build)||!acceptableTime(data.at,now))return {state:'unknown'};
  if(data.state==='running'&&now-data.at>timeout)return {state:'stale',build:data.build,at:data.at};
  return {state:data.state,build:data.build,at:data.at};
}

export async function createBoardSnapshot({stateDir,now=Date.now,gpu=createGpuLane({stateDir,now})}){
  const time=now();
  const tasks=await Promise.all(pipeline.map(async item=>{
    const receipt=await readSafe(join(stateDir,item.id+'.json'));
    return {...item,...(receipt.kind==='missing'?{state:'unreported'}:publicTask(receipt.value,time))};
  }));
  const raw=(await readSafe(join(stateDir,'superstar-status.json'),4096)).value;
  const lease=await gpu.inspect();
  const superstar=raw&&raw.source==='disposable-native-f8'&&sha.test(raw.build)&&
    acceptableTime(raw.at,time)&&superheroStages.has(raw.stage)&&typeof raw.active==='boolean'&&
    ((raw.stage==='walking-out'||raw.stage==='approaching-car')===raw.active)
    ?time-raw.at<=timeout&&lease.state==='held'&&lease.owner==='superstar'&&
      lease.build===raw.build&&raw.at>=lease.startedAt&&
      await gpu.owns({owner:'superstar',build:raw.build,lease:raw.generation})
      ?{state:'observed',build:raw.build,at:raw.at,stage:raw.stage,active:raw.active}
      :{state:time-raw.at>timeout?'stale':'unavailable'}
    :{state:'unavailable'};
  return {now:time,tasks,gpu:lease,superstar,visibility:'local-only',unmanagedGpuActivity:'unverified'};
}
