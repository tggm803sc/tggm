import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';\nimport {createReadStream,createWriteStream} from 'node:fs';\nimport {Readable,Transform} from 'node:stream';\nimport {pipeline} from 'node:stream/promises';

async function hashFile(filePath){\n  const hash=crypto.createHash('sha256');\n  for await(const chunk of createReadStream(filePath))hash.update(chunk);\n  return hash.digest('hex');\n}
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
export async function uploadFile({baseUrl,token,filePath,source,destination,transferId=null,onProgress=()=>{}}){
  if(!baseUrl||!token||!filePath)throw new Error('baseUrl_token_and_filePath_required');
  const stat=await fs.stat(filePath);
  if(!stat.isFile()||stat.size<1)throw new Error('artifact_must_be_a_nonempty_file');
  const sha256=await hashFile(filePath);
  const init=await request(baseUrl,token,'/v1/transfers',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({filename:path.basename(filePath),size:stat.size,sha256,source,destination})
  });
  const {transfer}=await init.json();
  const handle=await fs.open(filePath,'r');
  try{
    for(let index=0;index<transfer.chunks;index++){
      if(transfer.received.includes(index))continue;
      const length=Math.min(transfer.chunk_size,stat.size-index*transfer.chunk_size);
      const buffer=Buffer.alloc(length);
      await handle.read(buffer,0,length,index*transfer.chunk_size);
      await request(baseUrl,token,'/v1/transfers/'+transfer.id+'/chunks/'+index,{
        method:'PUT',headers:{'content-type':'application/octet-stream','content-length':String(length)},body:buffer
      });
      uploaded++;\n      onProgress({id:transfer.id,uploaded,total:transfer.chunks});
    }
  }finally{await handle.close();}
  const completed=await request(baseUrl,token,'/v1/transfers/'+transfer.id+'/finalize',{method:'POST'});
  return (await completed.json()).transfer;
}
export async function getTransfer({baseUrl,token,id}){
  const response=await request(baseUrl,token,'/v1/transfers/'+encodeURIComponent(id));
  return (await response.json()).transfer;
}
export async function downloadTransfer({baseUrl,token,id,destinationPath,expectedSha256}){
  const response=await request(baseUrl,token,'/v1/transfers/'+encodeURIComponent(id)+'/download');
  const bytes=Buffer.from(await response.arrayBuffer());
  const actual=crypto.createHash('sha256').update(bytes).digest('hex');
  const expected=String(expectedSha256||response.headers.get('x-tgg-sha256')||'').toLowerCase();
  if(!/^[a-f0-9]{64}$/.test(expected)||actual!==expected)throw new Error('download_sha256_mismatch');
  const temp=destinationPath+'.tmp';
  await fs.writeFile(temp,bytes,{mode:0o600});
  await fs.rename(temp,destinationPath);
  return {path:destinationPath,bytes:bytes.length,sha256:actual};
}
