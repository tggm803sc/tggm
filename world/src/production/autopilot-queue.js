// Pure queue coordinator. Workers and persistent storage are separate adapters.
export function readyJobs(jobs,now=Date.now()){
 const done=new Set(jobs.filter(j=>j.status==='accepted').map(j=>j.id));
 return jobs.filter(j=>(j.status==='queued'||(j.status==='leased'&&j.leaseUntil<=now))&&(j.requires||[]).every(id=>done.has(id))).sort((a,b)=>(b.priority||0)-(a.priority||0)||a.id.localeCompare(b.id));
}
export function claimJob(jobs,worker,now=Date.now(),ttl=900000,eligible=()=>true){
 if(!worker||!Number.isFinite(ttl)||ttl<=0)throw Error('Invalid worker lease');
 const next=readyJobs(jobs,now).find(eligible);if(!next)return {jobs,job:null};
 const job={...next,status:'leased',worker,leaseUntil:now+ttl,attempt:(next.attempt||0)+1};
 return {jobs:jobs.map(j=>j.id===job.id?job:j),job};
}
export function finishJob(jobs,id,worker,attempt,evidence,now=Date.now()){
 const j=jobs.find(x=>x.id===id);
 if(!j||j.status!=='leased'||j.worker!==worker||j.attempt!==attempt||j.leaseUntil<=now)throw Error('Invalid or expired lease');
 const accepted=Boolean(/^[a-f0-9]{40}$/i.test(evidence?.commit||'')&&evidence?.tests==='passed'&&evidence?.build==='passed'&&evidence?.review==='passed'&&evidence?.acceptance==='passed');
   return jobs.map(x=>x.id===id?{...x,status:accepted?'accepted':'review',evidence,worker:null,leaseUntil:null,lastError:null}:x);
}
