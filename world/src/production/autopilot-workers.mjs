import {mkdir,open,readFile,rename,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';

const ID=/^[a-z0-9][a-z0-9._-]{2,63}$/i;
const ONLINE_MS=90000;

function cleanCapabilities(value){
  if(!Array.isArray(value))return [];
  return [...new Set(value.filter(v=>typeof v==='string').map(v=>v.trim()).filter(Boolean))].slice(0,16).map(v=>v.slice(0,40));
}

// Worker presence is durable, but online/offline is derived from the last heartbeat.
export function createWorkerStore(path,{onlineMs=ONLINE_MS}={}){
  // Writers atomically rename complete files. Readers may see the previous or
  // next committed state, but never need the writer lock or a disk rewrite.
  async function readState(){
    let state;
    try{state=JSON.parse(await readFile(path,'utf8'));}
    catch(error){if(error.code!=='ENOENT')throw error;state={schema:1,workers:[]};}
    if(state.schema!==1||!Array.isArray(state.workers))throw Error('Invalid worker state');
    return state;
  }
  let tail=Promise.resolve();
  function transaction(fn){
    const next=tail.then(()=>lockedTransaction(fn));
    tail=next.catch(()=>{});
    return next;
  }
  async function lockedTransaction(fn){
    await mkdir(dirname(path),{recursive:true});
    const lock=path+'.lock',handle=await open(lock,'wx');
    let temp;
    try{
      const state=await readState();
      const result=await fn(state);
      temp=path+'.'+randomUUID()+'.tmp';
      const out=await open(temp,'wx');try{await out.writeFile(JSON.stringify(state,null,2));await out.sync();}finally{await out.close();}
      await rename(temp,path);temp=null;return result;
    }finally{try{if(temp)await unlink(temp);}finally{await handle.close();await unlink(lock);}}
  }
  function view(worker,now){
    return {...worker,online:now-(worker.lastSeen||0)<=onlineMs};
  }
  return {
    register(id,capabilities,now=Date.now()){
      if(!ID.test(String(id||'')))throw Error('Invalid worker id');
      return transaction(s=>{
        const existing=s.workers.find(w=>w.id===id);
        const capabilitiesNext=cleanCapabilities(capabilities);
        if(existing){existing.lastSeen=now;existing.capabilities=capabilitiesNext;return view(existing,now);}
        const worker={id,capabilities:capabilitiesNext,registeredAt:now,lastSeen:now};
        s.workers.push(worker);return view(worker,now);
      });
    },
    heartbeat(id,now=Date.now()){
      return transaction(s=>{const worker=s.workers.find(w=>w.id===id);if(!worker)return null;worker.lastSeen=now;return view(worker,now);});
    },
    async snapshot(now=Date.now()){
      const state=await readState();
      return state.workers.map(w=>view(w,now)).sort((a,b)=>a.id.localeCompare(b.id));
    }
  };
}
