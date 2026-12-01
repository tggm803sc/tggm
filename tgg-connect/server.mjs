import http from 'node:http';
import fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {initCoreStore,listAdapters,registerAdapter,createTask,getTask,listTasks,approveTask,transitionTask} from './core-store.mjs';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const HOST=String(process.env.TGG_CONNECT_HOST||'127.0.0.1');
const PORT=Number(process.env.TGG_CONNECT_PORT||10050);
const TOKEN=String(process.env.TGG_CONNECT_TOKEN||'');
const DATA=path.resolve(process.env.TGG_CONNECT_DATA||path.join(process.env.HOME||process.cwd(),'.tgg','connect'));
const CHUNK_SIZE=4*1024*1024;
const MAX_CHUNK=8*1024*1024;
const MAX_FILE=4*1024*1024*1024;
const ID=/^[0-9a-f-]{36}$/i;
const transferLocks=new Map();

if(!TOKEN||TOKEN.length<32)throw new Error('TGG_CONNECT_TOKEN_required_minimum_32_characters');
if(!Number.isInteger(PORT)||PORT<1||PORT>65535)throw new Error('invalid_TGG_CONNECT_PORT');

const TRANSFERS=path.join(DATA,'transfers');
const OBJECTS=path.join(DATA,'objects');
await fs.mkdir(TRANSFERS,{recursive:true,mode:0o700});
await fs.mkdir(OBJECTS,{recursive:true,mode:0o700});
await initCoreStore(DATA);

const json=(res,status,data,headers={})=>{
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers});
  res.end(JSON.stringify(data));
};
const safeLabel=value=>String(value||'').trim().replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,80);
const safeFilename=value=>{
  const base=path.basename(String(value||'artifact.bin')).replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,160);
  return base||'artifact.bin';
};
const transferDir=id=>path.join(TRANSFERS,id);
const metadataPath=id=>path.join(transferDir(id),'metadata.json');
const objectPath=id=>path.join(OBJECTS,id+'.blob');

async function withTransferLock(id,fn){
  const previous=transferLocks.get(id)||Promise.resolve();
  let release;const current=new Promise(resolve=>{release=resolve;});
  transferLocks.set(id,current);
  await previous;
  try{return await fn();}
  finally{release();if(transferLocks.get(id)===current)transferLocks.delete(id);}
}\nasync function readJson(req,max=64*1024){
  const parts=[];let size=0;
  for await(const part of req){size+=part.length;if(size>max)throw new Error('request_body_too_large');parts.push(part);}
  if(!size)return {};
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
async function loadTransfer(id){
  if(!ID.test(id))throw new Error('invalid_transfer_id');
  try{return JSON.parse(await fs.readFile(metadataPath(id),'utf8'));}
  catch(error){if(error.code==='ENOENT')throw new Error('transfer_not_found');throw error;}
}
async function saveTransfer(meta){
  const file=metadataPath(meta.id);
  const tmp=file+'.tmp';
  await fs.writeFile(tmp,JSON.stringify(meta,null,2),{mode:0o600});
  await fs.rename(tmp,file);
}
function authorized(req){
  const header=String(req.headers.authorization||'');
  const token=header.startsWith('Bearer ')?header.slice(7):'';
  return token.length===TOKEN.length&&crypto.timingSafeEqual(Buffer.from(token),Buffer.from(TOKEN));
}
function expectedChunkBytes(meta,index){
  const offset=index*meta.chunk_size;
  return Math.max(0,Math.min(meta.chunk_size,meta.size-offset));
}
async function readChunk(req,expected){
  const parts=[];let size=0;
  for await(const part of req){
    size+=part.length;
    if(size>MAX_CHUNK||size>expected)throw new Error('chunk_too_large');
    parts.push(part);
  }
  if(size!==expected)throw new Error('chunk_size_mismatch');
  return Buffer.concat(parts);
}
async function route(req,res){
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET'&&url.pathname==='/health')return json(res,200,{ok:true,service:'tgg-connect-relay',owner:'TGG',auth_required:true,host:HOST,port:PORT});
  if(!authorized(req))return json(res,401,{ok:false,error:'connect_auth_required'},{'www-authenticate':'Bearer realm="TGG CONNECT"'});

  if(req.method==='GET'&&url.pathname==='/v1/adapters')return json(res,200,{ok:true,adapters:await listAdapters()});
  if(req.method==='POST'&&url.pathname==='/v1/adapters')return json(res,201,{ok:true,adapter:await registerAdapter(await readJson(req))});
  if(req.method==='GET'&&url.pathname==='/v1/tasks')return json(res,200,{ok:true,tasks:await listTasks(url.searchParams.get('limit'))});
  if(req.method==='POST'&&url.pathname==='/v1/tasks')return json(res,201,{ok:true,task:await createTask(await readJson(req))});
  const taskParts=url.pathname.split('/').filter(Boolean);
  if(taskParts[0]==='v1'&&taskParts[1]==='tasks'&&ID.test(taskParts[2]||'')){
    const taskId=taskParts[2],action=taskParts[3]||'';
    if(req.method==='GET'&&!action)return json(res,200,{ok:true,task:await getTask(taskId)});
    if(req.method==='POST'&&action==='approve'){
      const input=await readJson(req);
      return json(res,200,{ok:true,task:await approveTask(taskId,input.actor)});
    }
    if(req.method==='POST'&&action==='status')return json(res,200,{ok:true,task:await transitionTask(taskId,await readJson(req))});
  }

  if(req.method==='POST'&&url.pathname==='/v1/transfers'){
    const input=await readJson(req);
    const size=Number(input.size);
    const sha256=String(input.sha256||'').toLowerCase();
    if(!Number.isSafeInteger(size)||size<1||size>MAX_FILE)throw new Error('invalid_artifact_size');
    if(!/^[a-f0-9]{64}$/.test(sha256))throw new Error('invalid_sha256');
    const id=crypto.randomUUID();
    const dir=transferDir(id);
    await fs.mkdir(path.join(dir,'chunks'),{recursive:true,mode:0o700});
    const meta={
      schema:'tgg.connect.transfer.v1',id,filename:safeFilename(input.filename),size,sha256,
      chunk_size:CHUNK_SIZE,chunks:Math.ceil(size/CHUNK_SIZE),received:[],
      source:safeLabel(input.source),destination:safeLabel(input.destination),
      status:'uploading',created_at:new Date().toISOString(),completed_at:null
    };
    await saveTransfer(meta);
    return json(res,201,{ok:true,transfer:meta});
  }

  const match=url.pathname.match(/^\/v1\/transfers\/([0-9a-f-]{36})(?:\/chunks\/(\d+)|\/(finalize|download))?$/i);
  if(!match)return json(res,404,{ok:false,error:'route_not_found'});
  const [,id,indexText,action]=match;
  const meta=await loadTransfer(id);

  if(req.method==='GET'&&!indexText&&!action)return json(res,200,{ok:true,transfer:meta});

  if(req.method==='PUT'&&indexText!==undefined){
    if(meta.status!=='uploading')throw new Error('transfer_not_uploading');
    const index=Number(indexText);
    if(!Number.isSafeInteger(index)||index<0||index>=meta.chunks)throw new Error('invalid_chunk_index');
    const expected=expectedChunkBytes(meta,index);
    const chunk=await readChunk(req,expected);
    const target=path.join(transferDir(id),'chunks',String(index).padStart(8,'0')+'.part');
    try{await fs.writeFile(target,chunk,{flag:'wx',mode:0o600});}
    catch(error){
      if(error.code!=='EEXIST')throw error;
      const existing=await fs.readFile(target);
      if(!crypto.timingSafeEqual(crypto.createHash('sha256').update(existing).digest(),crypto.createHash('sha256').update(chunk).digest()))throw new Error('chunk_conflict');
    }
    if(!meta.received.includes(index)){meta.received.push(index);meta.received.sort((a,b)=>a-b);await saveTransfer(meta);}
    return json(res,200,{ok:true,id,index,received:meta.received.length,total:meta.chunks});
  }

  if(req.method==='POST'&&action==='finalize'){
    if(meta.status==='complete')return json(res,200,{ok:true,transfer:meta});
    if(meta.received.length!==meta.chunks)throw new Error('transfer_incomplete');
    const tmp=objectPath(id)+'.tmp';
    const handle=await fs.open(tmp,'w',0o600);
    const hash=crypto.createHash('sha256');let total=0;
    try{
      for(let index=0;index<meta.chunks;index++){
        const chunkPath=path.join(transferDir(id),'chunks',String(index).padStart(8,'0')+'.part');
        const chunk=await fs.readFile(chunkPath);
        const expected=expectedChunkBytes(meta,index);
        if(chunk.length!==expected)throw new Error('stored_chunk_size_mismatch');
        hash.update(chunk);total+=chunk.length;await handle.write(chunk);
      }
      await handle.sync();
    }finally{await handle.close();}
    const actual=hash.digest('hex');
    if(total!==meta.size||actual!==meta.sha256){await fs.rm(tmp,{force:true});throw new Error('artifact_integrity_check_failed');}
    await fs.rename(tmp,objectPath(id));
    meta.status='complete';meta.completed_at=new Date().toISOString();meta.received_bytes=total;
    await saveTransfer(meta);
    return json(res,200,{ok:true,transfer:meta});
  }

  if(req.method==='GET'&&action==='download'){
    if(meta.status!=='complete')throw new Error('transfer_not_complete');
    res.writeHead(200,{'content-type':'application/octet-stream','content-length':String(meta.size),'content-disposition':'attachment; filename="'+meta.filename+'"','cache-control':'no-store','x-tgg-sha256':meta.sha256,'x-content-type-options':'nosniff'});
    await pipeline(createReadStream(objectPath(id)),res);
    return;
  }
  return json(res,405,{ok:false,error:'method_not_allowed'});
}

const server=http.createServer((req,res)=>{
  route(req,res).catch(error=>{
    if(!res.headersSent)json(res,/not_found/.test(error.message)?404:/auth/.test(error.message)?401:/incomplete|conflict|not_uploading|not_complete|integrity|not_registered|awaiting_approval|state_transition/.test(error.message)?409:/approval_required/.test(error.message)?403:/invalid|mismatch|too_large|must_not_contain|request_body/.test(error.message)?400:500,{ok:false,error:String(error.message||error)});
    else res.destroy(error);
  });
});
server.listen(PORT,HOST,()=>process.stdout.write('TGG CONNECT relay listening on http://'+HOST+':'+PORT+'\n'));
