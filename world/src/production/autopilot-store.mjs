import {mkdir,open,readFile,rename,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {claimJob,finishJob} from './autopilot-queue.js';
// Single-host store. Exclusive lock prevents concurrent claims; stale locks require operator recovery.
export function createQueueStore(path){
 async function transaction(fn){
 await mkdir(dirname(path),{recursive:true});
 const lock=path+'.lock',handle=await open(lock,'wx');
 let temp;
 try{
 let state;try{state=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={schema:1,jobs:[]};}
 if(state.schema!==1||!Array.isArray(state.jobs))throw Error('Invalid queue state');
 const result=await fn(state);
 temp=path+'.'+randomUUID()+'.tmp';
 const out=await open(temp,'wx');try{await out.writeFile(JSON.stringify(state,null,2));await out.sync();}finally{await out.close();}
 await rename(temp,path);temp=null;return result;
 }finally{try{if(temp)await unlink(temp);}finally{await handle.close();await unlink(lock);}}
 }
 return {
 seed(jobs){return transaction(s=>{const ids=new Set(s.jobs.map(j=>j.id));for(const j of jobs){if(!j.id||ids.has(j.id))continue;s.jobs.push({...j,status:'queued'});ids.add(j.id);}return s.jobs.length;});},
 claim(worker,now=Date.now(),ttl=900000){return transaction(s=>{const r=claimJob(s.jobs,worker,now,ttl);s.jobs=r.jobs;return r.job;});},
 finish(id,worker,attempt,evidence,now=Date.now()){return transaction(s=>{s.jobs=finishJob(s.jobs,id,worker,attempt,evidence,now);return s.jobs.find(j=>j.id===id);});},
 snapshot(){return transaction(s=>structuredClone(s));}
 };
}
