import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

async function hashFile(filePath){
  const hash=crypto.createHash('sha256');
  for await(const chunk of createReadStream(filePath))hash.update(chunk);
  return hash.digest('hex');
}
// Only already-declared transfer status and exact chunk PUT requests may be retried.
// New transfers, finalization, task writes and streamed downloads are never replayed.
export function retryEligible(method,pathname){
  const id='[0-9a-f-]{36}';
  return (method==='GET'&&new RegExp('^/v1/transfers/'+id+'$','i').test(pathname))||
    (method==='PUT'&&new RegExp('^/v1/transfers/'+id+'/chunks/[0-9]+$','i').test(pathname));
}
const transientStatus=new Set([408,429,502,503,504]);
const waitDefault=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function fetchTransferWithRetry(url,options,{fetchImpl=fetch,wait=waitDefault}={}){
  const target=new URL(url);
  const method=String(options.method||'GET').toUpperCase();
  // Restrict retries to byte buffers or body-free GET; a consumed stream cannot be replayed.
  const eligible=retryEligible(method,target.pathname)&&!target.search&&
    (method==='GET'?!options.body:Buffer.isBuffer(options.body))&&!options.signal;
  const body=eligible&&method==='PUT'?Buffer.from(options.body):options.body;
  const delays=[500,1500];
  for(let attempt=0;;attempt++){
    let response;
    try{
      response=await fetchImpl(target,{...options,body,redirect:'error',
        ...(eligible?{signal:AbortSignal.timeout(20000)}:{})});
    }catch(error){
      if(!eligible||attempt>=delays.length||!(error instanceof TypeError||error?.name==='TimeoutError'))throw error;
      await wait(delays[attempt]);
      continue;
    }
    if(!eligible||attempt>=delays.length||!transientStatus.has(response.status))return response;
    // Never retry earlier than a server's explicit large Retry-After window.
    const raw=response.headers.get('retry-after');
    let retryAfter=0;
    if(raw!==null){
      const seconds=/^\d+$/.test(raw)?Number(raw)*1000:Date.parse(raw)-Date.now();
      if(!Number.isFinite(seconds)||seconds>5000)return response;
      retryAfter=Math.max(0,seconds);
    }
    try{await response.body?.cancel();}catch{}
    await wait(Math.max(delays[attempt],retryAfter));
  }
}
// Read-only probe of the configured CONNECT relay, not ChatGPT or desktop authorization.
export async function waitForRelay({baseUrl,attempts=6},{fetchImpl=fetch,wait=waitDefault}={}){
  if(!Number.isInteger(attempts)||attempts<1||attempts>6)throw new Error('invalid_reconnect_attempts');
  const url=new URL('/health',baseUrl);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('invalid_relay_url');
  for(let n=1;n<=attempts;n++){
    try{
      const response=await fetchImpl(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3500)});
      if([401,403].includes(response.status))return {ok:false,status:'ACCESS_DENIED',attempts:n,dotAccess:'NOT_VERIFIED'};
      if(response.ok){
        const health=await response.json();
        if(health.ok!==true||health.service!=='tgg-connect'||health.auth_required!==true)
          return {ok:false,status:'UNEXPECTED_RELAY',attempts:n,dotAccess:'NOT_VERIFIED'};
        return {ok:true,status:'CONNECT_TRANSPORT_REACHABLE',attempts:n,dotAccess:'NOT_VERIFIED'};
      }
      if(!transientStatus.has(response.status))return {ok:false,status:'RELAY_HTTP_ERROR',attempts:n,dotAccess:'NOT_VERIFIED'};
    }catch{}
    if(n<attempts)await wait(2000);
  }
  return {ok:false,status:'RELAY_OFFLINE',attempts,dotAccess:'NOT_VERIFIED'};
}

async function request(baseUrl,token,pathname,options={}){
  const response=await fetchTransferWithRetry(new URL(pathname,baseUrl),{
    ...options,
    headers:{authorization:'Bearer '+token,...(options.headers||{})}
  });
  if(!response.ok){
    const data=await response.json().catch(()=>({}));
    throw new Error(data.error||'tgg_connect_http_'+response.status);
  }
  return response;
}
export async function getTransfer({baseUrl,token,id}){
  const response=await request(baseUrl,token,'/v1/transfers/'+encodeURIComponent(id));
  return (await response.json()).transfer;
}
export async function uploadFile({baseUrl,token,filePath,source,destination,projectId=null,transferId=null,onProgress=()=>{}}){
  if(!baseUrl||!token||!filePath)throw new Error('baseUrl_token_and_filePath_required');
  const stat=await fs.stat(filePath);
  if(!stat.isFile()||stat.size<1)throw new Error('artifact_must_be_a_nonempty_file');
  const sha256=await hashFile(filePath);
  let transfer;
  if(transferId){
    transfer=await getTransfer({baseUrl,token,id:transferId});
    if(transfer.size!==stat.size||transfer.sha256!==sha256)throw new Error('resume_artifact_identity_mismatch');
    if(transfer.status==='complete')return transfer;
  }else{
    const init=await request(baseUrl,token,'/v1/transfers',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({filename:path.basename(filePath),size:stat.size,sha256,source,destination,project_id:projectId||undefined})
    });
    ({transfer}=await init.json());
  }
  // Emit the authenticated transfer identity before any data is sent, for safe resume.
  if(!/^[0-9a-f-]{36}$/i.test(transfer.id||''))throw new Error('invalid_transfer_id');
  onProgress({id:transfer.id,uploaded:transfer.received.length,total:transfer.chunks,phase:'ready'});
  const handle=await fs.open(filePath,'r');
  let uploaded=transfer.received.length;
  try{
    for(let index=0;index<transfer.chunks;index++){
      if(transfer.received.includes(index))continue;
      const length=Math.min(transfer.chunk_size,stat.size-index*transfer.chunk_size);
      const buffer=Buffer.alloc(length);
      const {bytesRead}=await handle.read(buffer,0,length,index*transfer.chunk_size);
      if(bytesRead!==length)throw new Error('source_file_changed_during_transfer');
      await request(baseUrl,token,'/v1/transfers/'+transfer.id+'/chunks/'+index,{
        method:'PUT',headers:{'content-type':'application/octet-stream','content-length':String(length)},body:buffer
      });
      uploaded++;
      onProgress({id:transfer.id,uploaded,total:transfer.chunks});
    }
  }finally{await handle.close();}
  const completed=await request(baseUrl,token,'/v1/transfers/'+transfer.id+'/finalize',{method:'POST'});
  return (await completed.json()).transfer;
}
export async function downloadTransfer({baseUrl,token,id,destinationPath,expectedSha256}){
  const response=await request(baseUrl,token,'/v1/transfers/'+encodeURIComponent(id)+'/download');
  const expected=String(expectedSha256||response.headers.get('x-tgg-sha256')||'').toLowerCase();
  if(!/^[a-f0-9]{64}$/.test(expected))throw new Error('download_sha256_required');
  const temp=destinationPath+'.tmp';
  const hash=crypto.createHash('sha256');let bytes=0;
  const meter=new Transform({transform(chunk,encoding,callback){hash.update(chunk);bytes+=chunk.length;callback(null,chunk);}});
  try{
    await pipeline(Readable.fromWeb(response.body),meter,createWriteStream(temp,{mode:0o600}));
    const actual=hash.digest('hex');
    if(actual!==expected)throw new Error('download_sha256_mismatch');
    await fs.rename(temp,destinationPath);
    return {path:destinationPath,bytes,sha256:actual};
  }catch(error){
    await fs.rm(temp,{force:true});
    throw error;
  }
}
