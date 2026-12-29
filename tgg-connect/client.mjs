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
async function request(baseUrl,token,pathname,options={}){
  const response=await fetch(new URL(pathname,baseUrl),{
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
  const handle=await fs.open(filePath,'r');
  let uploaded=transfer.received.length;
  try{
    for(let index=0;index<transfer.chunks;index++){
      if(transfer.received.includes(index))continue;
      const length=Math.min(transfer.chunk_size,stat.size-index*transfer.chunk_size);
      const buffer=Buffer.alloc(length);
      await handle.read(buffer,0,length,index*transfer.chunk_size);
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


// Local service adapter only: existing dedicated Connect requester credential
// comes from protected server configuration, never a renderer or assistant prompt.
export async function requestInputLabVirtualPad({baseUrl,token,session,signal}){
 const u=new URL(baseUrl);
 if(u.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.username||u.password||u.pathname!=='/'||u.search||u.hash||
  typeof token!=='string'||!token||typeof session!=='string'||!/^[a-f0-9]{32}$/.test(session))throw Error('local_fixed_lab_request_required');
 const r=await fetch(new URL('/v1/input-lab-ipc/request',u),{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal,
  headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({session,action:'own-window-virtual-pad-sample'})});
 if(!r.ok)throw Error('local_input_lab_request_held');
 const value=await r.json();
 if(value?.receipt?.session!==session||value.receipt.action!=='own-window-virtual-pad-sample'||value.receipt.state!=='passed')throw Error('local_input_lab_receipt_unavailable');
 return value.receipt;
}
