import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {uploadFile,downloadTransfer,getTransfer} from '../client.mjs';

import {initCoreStore,createTask} from '../core-store.mjs';

test('CONNECT retry receipts preserve the original project and adapter',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-receipt-owner-test-'));
  try{
    await initCoreStore(temp);
    const task={
      schema:'tgg.connect.task.v1',task_id:crypto.randomUUID(),created_at:new Date().toISOString(),
      requested_by:'test-request',project_id:'tgg-receipt-test',operation:'artifact.upload',
      target_adapter:'tgg-relay',inputs:{description:'disposable fixture'},
      approval:{required:false,policy:'test'},idempotency_key:'test-receipt-owner'
    };
    const receipt=await createTask(task);
    const retry=await createTask({...task,task_id:crypto.randomUUID()});
    assert.equal(retry.task_id,receipt.task_id);
    await assert.rejects(createTask({...task,task_id:crypto.randomUUID(),target_adapter:'freebuff'}),
      {message:'task_idempotency_conflict'});
    const otherProject=await createTask({...task,task_id:crypto.randomUUID(),project_id:'other-project'});
    assert.notEqual(otherProject.task_id,receipt.task_id);
    assert.equal((await createTask({...task,task_id:crypto.randomUUID()})).task_id,receipt.task_id);
  }finally{
    await fs.rm(temp,{recursive:true,force:true});
  }
});

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function waitFor(url,child){
  for(let attempt=0;attempt<80;attempt++){
    if(child.exitCode!==null)throw new Error('relay_exited_before_ready');
    try{const response=await fetch(url+'/health');if(response.ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('relay_start_timeout');
}

test('TGG CONNECT relay resumes, verifies and downloads a multi-chunk artifact and gates tasks',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-test-'));
  const port=await freePort();
  const token='tgg-connect-test-token-'.padEnd(48,'x');
  const baseUrl='http://127.0.0.1:'+port;
  const child=spawn(process.execPath,[path.join(ROOT,'server.mjs')],{
    env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),TGG_CONNECT_TOKEN:token,TGG_CONNECT_DATA:path.join(temp,'relay-data')},
    stdio:['ignore','pipe','pipe']
  });
  let stderr='';child.stderr.on('data',chunk=>stderr+=chunk);
  try{
    await waitFor(baseUrl,child).catch(error=>{throw new Error(error.message+' '+stderr);});
    const consolePage=await fetch(baseUrl+'/console');
    assert.equal(consolePage.status,200);
    assert.match(consolePage.headers.get('content-type'),/text\/html/);
    assert.match(consolePage.headers.get('content-security-policy'),/connect-src 'self'/);
    const consoleHtml=await consolePage.text();
    assert.match(consoleHtml,/TGG CONNECT Console/);
    assert.match(consoleHtml,/TGG CONNECT operator token/);
    assert.doesNotMatch(consoleHtml,/localStorage|sessionStorage/);
    const manifest=await fetch(baseUrl+'/.well-known/tgg-connect.json');
    assert.equal(manifest.status,200);
    assert.equal((await manifest.json()).service,'tgg-connect');
    const openapi=await fetch(baseUrl+'/openapi.json');
    assert.equal(openapi.status,200);
    assert.ok((await openapi.json()).paths['/v1/transfers']);
    const source=path.join(temp,'source.bundle');
    const destination=path.join(temp,'received.bundle');
    const bytes=Buffer.alloc(4*1024*1024+333,0x5a);
    await fs.writeFile(source,bytes);
    const sha256=crypto.createHash('sha256').update(bytes).digest('hex');
    const init=await fetch(baseUrl+'/v1/transfers',{
      method:'POST',
      headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({filename:'source.bundle',size:bytes.length,sha256,source:'test-sender',destination:'test-receiver'})
    });
    assert.equal(init.status,201);
    const partial=(await init.json()).transfer;
    const firstChunk=bytes.subarray(0,partial.chunk_size);
    const first=await fetch(baseUrl+'/v1/transfers/'+partial.id+'/chunks/0',{
      method:'PUT',headers:{authorization:'Bearer '+token,'content-type':'application/octet-stream'},body:firstChunk
    });
    assert.equal(first.status,200);
    const transfer=await uploadFile({baseUrl,token,filePath:source,transferId:partial.id,source:'test-sender',destination:'test-receiver'});
    assert.equal(transfer.status,'complete');
    assert.equal(transfer.size,bytes.length);
    const status=await getTransfer({baseUrl,token,id:transfer.id});
    assert.equal(status.status,'complete');
    const downloaded=await downloadTransfer({baseUrl,token,id:transfer.id,destinationPath:destination,expectedSha256:transfer.sha256});
    assert.equal(downloaded.bytes,bytes.length);
    assert.deepEqual(await fs.readFile(destination),bytes);

    const adapterResponse=await fetch(baseUrl+'/v1/adapters',{headers:{authorization:'Bearer '+token}});
    assert.equal(adapterResponse.status,200);
    const adapterList=(await adapterResponse.json()).adapters;
    assert.ok(adapterList.some(item=>item.adapter_id==='tgg-relay'&&item.status==='active'));
    assert.ok(adapterList.some(item=>item.adapter_id==='freebuff'&&item.status==='external'));
    assert.ok(adapterList.some(item=>item.adapter_id==='kilo'&&item.status==='external'));
    assert.ok(adapterList.some(item=>item.adapter_id==='tgg-source'&&item.status==='offline'));
    assert.ok(adapterList.some(item=>item.adapter_id==='tgg-projects'&&item.status==='offline'));
    const issued=await fetch(baseUrl+'/v1/credentials',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({adapter_id:'freebuff',scopes:['artifacts:read','artifacts:write'],projects:['tgg-connect-test']})
    });
    assert.equal(issued.status,201);
    const credential=(await issued.json());
    const adapterToken=credential.token;
    assert.ok(adapterToken.startsWith('tgc_'));
    assert.equal(credential.credential.adapter_id,'freebuff');
    assert.equal('token_hash' in credential.credential,false);
    const scopedRegistry=await fetch(baseUrl+'/v1/adapters',{headers:{authorization:'Bearer '+adapterToken}});
    assert.equal(scopedRegistry.status,403);
    const scopedSource=path.join(temp,'scoped-artifact.bin');
    await fs.writeFile(scopedSource,Buffer.from('scoped FreeBuff transfer'));
    const scopedTransfer=await uploadFile({baseUrl,token:adapterToken,filePath:scopedSource,projectId:'tgg-connect-test',source:'freebuff',destination:'kilo'});
    assert.equal(scopedTransfer.status,'complete');
    const outOfScope=await fetch(baseUrl+'/v1/transfers',{
      method:'POST',headers:{authorization:'Bearer '+adapterToken,'content-type':'application/json'},
      body:JSON.stringify({filename:'blocked.bin',size:1,sha256:crypto.createHash('sha256').update('x').digest('hex'),project_id:'other-project'})
    });
    assert.equal(outOfScope.status,403);
    const scopedStatus=await getTransfer({baseUrl,token:adapterToken,id:scopedTransfer.id});
    assert.equal(scopedStatus.project_id,'tgg-connect-test');
    const revoked=await fetch(baseUrl+'/v1/credentials/'+credential.credential.id,{method:'DELETE',headers:{authorization:'Bearer '+token}});
    assert.equal(revoked.status,200);
    const revokedAccess=await fetch(baseUrl+'/v1/transfers/'+scopedTransfer.id,{headers:{authorization:'Bearer '+adapterToken}});
    assert.equal(revokedAccess.status,401);
    const taskId=crypto.randomUUID();
    const taskInput={
      schema:'tgg.connect.task.v1',task_id:taskId,created_at:new Date().toISOString(),
      requested_by:'integration-test',project_id:'tgg-connect-test',operation:'artifact.verify',
      target_adapter:'tgg-relay',inputs:{transfer_id:transfer.id},
      approval:{required:true,policy:'test-approval'},idempotency_key:'relay-verify-'+transfer.id
    };
    const created=await fetch(baseUrl+'/v1/tasks',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(taskInput)
    });
    assert.equal(created.status,201);
    assert.equal((await created.json()).task.status,'blocked');
    const approved=await fetch(baseUrl+'/v1/tasks/'+taskId+'/approve',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({actor:'test-operator'})
    });
    assert.equal(approved.status,200);
    const approvedTask=(await approved.json()).task;
    assert.equal(approvedTask.status,'queued');
    assert.equal(approvedTask.approval.approved_by,'tgg-connect','approval provenance is the authenticated master adapter');
    const verifier=await fetch(baseUrl+'/v1/adapters',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({schema:'tgg.connect.adapter.v1',adapter_id:'fixture-verifier',display_name:'Fixture Verifier',
        version:'1.0.0',runtime:'node',capabilities:['artifact.verify'],auth_modes:['tgg-connect-token'],
        scopes:['artifact:*'],limits:{}}),
    });
    assert.equal(verifier.status,201);
    const routeConflict=await fetch(baseUrl+'/v1/tasks',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({...taskInput,task_id:crypto.randomUUID(),target_adapter:'fixture-verifier'}),
    });
    assert.equal(routeConflict.status,409,'same key cannot silently switch target adapter');
    assert.equal((await routeConflict.json()).error,'task_idempotency_conflict');
    const unsafeTask={...taskInput,task_id:crypto.randomUUID(),operation:'git.push',approval:{required:false,policy:'unsafe-test'},idempotency_key:'unsafe-push-'+transfer.id};
    const unsafe=await fetch(baseUrl+'/v1/tasks',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(unsafeTask)});
    assert.equal(unsafe.status,403);
    const secretTask={...taskInput,task_id:crypto.randomUUID(),inputs:{api_key:'must-not-be-stored'},idempotency_key:'secret-input-'+transfer.id};
    const secret=await fetch(baseUrl+'/v1/tasks',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(secretTask)});
    assert.equal(secret.status,400);
    const claimed=await fetch(baseUrl+'/v1/tasks/'+taskId+'/claim',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({adapter_id:'tgg-relay'})
    });
    assert.equal(claimed.status,200);
    const claimedTask=(await claimed.json()).task;
    assert.equal(claimedTask.claimed_by,'tgg-relay');
    assert.match(claimedTask.claim_id,/^[a-f0-9-]{36}$/);
    const ledger=await fetch(baseUrl+'/v1/tasks',{headers:{authorization:'Bearer '+token}});
    assert.equal(ledger.status,200);
    const running=(await ledger.json()).tasks.find(item=>item.task_id===taskId);
    assert.equal(running.status,'running');
    assert.equal(running.claim_id,null,'ledger hides the live claim ticket');
    const viewerIssue=await fetch(baseUrl+'/v1/credentials',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({adapter_id:'tgg-relay',scopes:['tasks:read'],projects:['tgg-connect-test']}),
    });
    assert.equal(viewerIssue.status,201);
    const viewerToken=(await viewerIssue.json()).token;
    const detail=await fetch(baseUrl+'/v1/tasks/'+taskId,{headers:{authorization:'Bearer '+viewerToken}});
    assert.equal(detail.status,200);
    assert.equal((await detail.json()).task.claim_id,null,'task detail hides the live claim ticket');
    const acceptedRetry=await fetch(baseUrl+'/v1/tasks',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(taskInput),
    });
    assert.equal(acceptedRetry.status,201);
    const retryTask=(await acceptedRetry.json()).task;
    assert.equal(retryTask.task_id,taskId);
    assert.equal(retryTask.claim_id,null,'an idempotent retry does not issue a ticket');
    const missingCanonical=await fetch(baseUrl+'/v1/tasks/'+taskId+'/claim/extra',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{}',
    });
    assert.equal(missingCanonical.status,404);
    const heartbeat=await fetch(baseUrl+'/v1/tasks/'+taskId+'/heartbeat',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({claim_id:claimedTask.claim_id})
    });
    assert.equal(heartbeat.status,200);
    assert.equal((await heartbeat.json()).task.claim_id,null,'only successful claim returns the lease');
    const duplicateClaim=await fetch(baseUrl+'/v1/tasks/'+taskId+'/claim',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({adapter_id:'tgg-relay'})
    });
    assert.equal(duplicateClaim.status,409);
    const staleClaim=await fetch(baseUrl+'/v1/tasks/'+taskId+'/status',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({status:'succeeded',claim_id:'00000000-0000-4000-8000-000000000000',evidence:[{sha256:transfer.sha256}]})
    });
    assert.equal(staleClaim.status,409);
    const noEvidence=await fetch(baseUrl+'/v1/tasks/'+taskId+'/status',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({status:'succeeded',claim_id:claimedTask.claim_id})
    });
    assert.equal(noEvidence.status,409);
    const succeeded=await fetch(baseUrl+'/v1/tasks/'+taskId+'/status',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({status:'succeeded',claim_id:claimedTask.claim_id,outputs:{verified:true},evidence:[{sha256:transfer.sha256}]})
    });
    assert.equal(succeeded.status,200);
    const releaseReceipt=(await succeeded.json()).task;
    assert.equal(releaseReceipt.status,'succeeded');
    assert.equal(releaseReceipt.task_id,taskId);
    assert.equal(releaseReceipt.claim_id,null,'completed task does not disclose the claim ticket');
    const unrelatedIssue=await fetch(baseUrl+'/v1/credentials',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({adapter_id:'tgg-relay',scopes:['tasks:read'],projects:['other-project']}),
    });
    assert.equal(unrelatedIssue.status,201);
    const unrelatedToken=(await unrelatedIssue.json()).token;
    const unrelatedDetail=await fetch(baseUrl+'/v1/tasks/'+taskId,{headers:{authorization:'Bearer '+unrelatedToken}});
    assert.equal(unrelatedDetail.status,403);
    assert.equal((await unrelatedDetail.json()).task,undefined,'other project cannot read the completed receipt');
    const allowedDetail=await fetch(baseUrl+'/v1/tasks/'+taskId,{headers:{authorization:'Bearer '+viewerToken}});
    assert.equal(allowedDetail.status,200);
    const allowedReceipt=(await allowedDetail.json()).task;
    assert.equal(allowedReceipt.task_id,taskId);
    assert.equal(allowedReceipt.claim_id,null);
    const denied=await fetch(baseUrl+'/v1/adapters');
    assert.equal(denied.status,401);
  }finally{
    child.kill('SIGTERM');
    await new Promise(resolve=>{
      if(child.exitCode!==null)return resolve();
      const timer=setTimeout(resolve,1500);timer.unref();
      child.once('exit',()=>{clearTimeout(timer);resolve();});
    });
    await fs.rm(temp,{recursive:true,force:true});
  }
});
