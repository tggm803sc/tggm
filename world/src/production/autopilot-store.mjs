import {mkdir,open,readFile,rename,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {claimJob,finishJob} from './autopilot-queue.js';
import {nextAssignment} from './assignment-manifest.mjs';

function assertLease(job,worker,attempt,now){
  if(!job||job.status!=='leased'||job.worker!==worker||job.attempt!==attempt||job.leaseUntil<=now){
    throw Error('Invalid or expired lease');
  }
}

// Single-host store. Exclusive lock prevents concurrent claims; stale locks require operator recovery.
export function createQueueStore(path){
  let tail=Promise.resolve();
  function transaction(fn, shouldWrite=()=>true){
    const next=tail.then(()=>lockedTransaction(fn,shouldWrite));
    tail=next.catch(()=>{});
    return next;
  }
  async function lockedTransaction(fn,shouldWrite){
    await mkdir(dirname(path),{recursive:true});
    const lock=path+'.lock',handle=await open(lock,'wx');
    let temp;
    try{
      let state;try{state=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={schema:1,jobs:[]};}
      if(state.schema!==1||!Array.isArray(state.jobs))throw Error('Invalid queue state');
      const result=await fn(state);
      if(!shouldWrite(result))return result;
      temp=path+'.'+randomUUID()+'.tmp';
      const out=await open(temp,'wx');try{await out.writeFile(JSON.stringify(state,null,2));await out.sync();}finally{await out.close();}
      await rename(temp,path);temp=null;return result;
    }finally{try{if(temp)await unlink(temp);}finally{await handle.close();await unlink(lock);}}
  }
  return {
    seed(jobs,maxPending=Infinity){
      return transaction(s=>{
        const ids=new Set(s.jobs.map(j=>j.id));
        const added=[];
        for(const job of jobs){
          if(!job.id||ids.has(job.id))continue;
          ids.add(job.id);
          added.push({...job,status:'queued',attempt:0,logs:[]});
        }
        if(added.length&&s.jobs.filter(job=>job.status==='queued'||job.status==='leased').length+added.length>maxPending){
          throw Object.assign(Error('Pending job limit reached'),{status:429});
        }
        s.jobs.push(...added);
        return {total:s.jobs.length,added:added.length};
      },result=>result.added>0).then(result=>result.total);
    },
    claim(worker,now=Date.now(),ttl=900000,eligible){return transaction(s=>{const r=claimJob(s.jobs,worker,now,ttl,eligible);s.jobs=r.jobs;return r.job;});},
    claimProbe(worker,now,ttl,startsPerMinute){
      return transaction(s=>{
        // This Studio host serves one local Ollama scope. All worker IDs share its
        // lease ceiling and rolling budget, including failed/reclaimed attempts.
        const starts=(s.probeStarts||[]).filter(at=>Number.isFinite(at)&&at>now-60000);
        const active=s.jobs.find(j=>j.type==='model-probe'&&j.status==='leased'&&j.leaseUntil>now);
        const budgetWait=starts.length>=startsPerMinute?Math.max(100,starts[0]+60000-now):0;
        if(active||budgetWait)return {job:null,retryAfterMs:active?active.leaseUntil-now:budgetWait};
        const r=claimJob(s.jobs,worker,now,ttl,job=>job.type==='model-probe');
        s.jobs=r.jobs;
        if(r.job)starts.push(now);
        s.probeStarts=starts;
        return {job:r.job,retryAfterMs:0};
      },r=>r.job!==null);
    },
    lease(id,worker,attempt,ttl=900000,now=Date.now()){return transaction(s=>{const job=s.jobs.find(j=>j.id===id);assertLease(job,worker,attempt,now);job.leaseUntil=now+ttl;return job;});},
    log(id,worker,attempt,line,now=Date.now()){return transaction(s=>{const job=s.jobs.find(j=>j.id===id);assertLease(job,worker,attempt,now);job.logs=Array.isArray(job.logs)?job.logs:[];job.logs.push({at:now,line:String(line).slice(0,2000)});job.logs=job.logs.slice(-200);return job.logs.length;});},
    requeue(id,worker,attempt,error,now=Date.now()){return transaction(s=>{const job=s.jobs.find(j=>j.id===id);assertLease(job,worker,attempt,now);job.status='queued';job.worker=null;job.leaseUntil=null;job.lastError=String(error||'Worker did not finish').slice(0,500);return job;});},
    finish(id,worker,attempt,evidence,now=Date.now()){return transaction(s=>{s.jobs=finishJob(s.jobs,id,worker,attempt,evidence,now);return s.jobs.find(j=>j.id===id);});},
    takeAssignmentForReview(id,operator,now=Date.now()){
      return transaction(s=>{
        const manifest=nextAssignment(s.jobs,now);
        if(!manifest||manifest.id!==id)return null;
        const job=s.jobs.find(j=>j.id===id);
        job.status='review';
        job.reviewedBy=operator;
        job.reviewStartedAt=now;
        return {...manifest,status:'operator-review-started'};
      });
    },
    snapshot(){return transaction(s=>structuredClone(s));}
  };
}
