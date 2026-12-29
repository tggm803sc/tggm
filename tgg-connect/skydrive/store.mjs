/** Private local file vault. All on-disk names are server-generated IDs. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {TextDecoder} from 'node:util';

export class DriveError extends Error {
  constructor(status,code){super(code); this.status=status; this.code=code;}
}
const fail=(status,code)=>{throw new DriveError(status,code);};
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX=/^[a-f0-9]{64}$/;
const MAX_ITEMS=10000, MAX_VERSIONS=100;
export const ROOT='root';
const clone=data=>structuredClone(data);
const key=name=>name.normalize('NFC').toLocaleLowerCase('en-US');
function nameOf(input){
  if(typeof input!=='string')fail(400,'invalid_name');
  const name=input.trim().normalize('NFC');
  if(!name||name.length>160||name==='.'||name==='..'||/[\u0000-\u001f\u007f/\\:<>"|?*]/u.test(name)||/[. ]$/u.test(name)
    ||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))fail(400,'invalid_name');
  return name;
}
const checkedId=id=>{if(!ID.test(id??''))fail(404,'not_found');return id;};
function readSize(value,max){
  if(value===undefined)return null;
  const n=Number(value);
  if(!Number.isSafeInteger(n)||n<0||n>max)fail(413,'file_too_large');
  return n;
}
function validateState(state){
  if(!state||state.schema!=='tgg.skydrive.v1'||!Array.isArray(state.folders)||!Array.isArray(state.files))throw new Error('invalid_skydrive_index');
  const ids=new Set([ROOT]);const parentMap=new Map();
  for(const row of state.folders){
    if(!ID.test(row.id)||ids.has(row.id)||nameOf(row.name)!==row.name)throw new Error('invalid_skydrive_folder');
    ids.add(row.id);parentMap.set(row.id,row.parent);
  }
  for(const row of state.folders){let p=row.id;const seen=new Set();while(p!==ROOT){if(seen.has(p)||!parentMap.has(p))throw new Error('invalid_skydrive_folder_tree');seen.add(p);p=parentMap.get(p);}}
  const versions=new Set(),names=new Set();
  for(const row of [...state.folders,...state.files]){
    const k=row.parent+'|'+key(row.name);
    if(names.has(k)||row.parent!==ROOT&&!parentMap.has(row.parent))throw new Error('invalid_skydrive_namespace');names.add(k);
  }
  for(const row of state.files){
    if(!ID.test(row.id)||ids.has(row.id)||nameOf(row.name)!==row.name||!Array.isArray(row.versions)||row.versions.length<1)throw new Error('invalid_skydrive_file');
    ids.add(row.id);
    for(const v of row.versions){
      if(!ID.test(v.id)||versions.has(v.id)||!HEX.test(v.sha256)||!Number.isSafeInteger(v.size)||v.size<0||
         !['none','text','image/png','image/jpeg','image/gif','image/webp','audio/mpeg','audio/wav','audio/ogg'].includes(v.preview))throw new Error('invalid_skydrive_version');
      versions.add(v.id);
    }
  }
}
function previewKind(name,first){
  const ext=path.extname(name).toLowerCase();
  if(ext==='.png'&&first.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(/\.jpe?g$/.test(ext)&&first[0]===0xff&&first[1]===0xd8&&first[2]===0xff)return 'image/jpeg';
  if(ext==='.gif'&&/^GIF8[79]a$/.test(first.subarray(0,6).toString('ascii')))return 'image/gif';
  if(ext==='.webp'&&first.toString('ascii',0,4)==='RIFF'&&first.toString('ascii',8,12)==='WEBP')return 'image/webp';
  if(ext==='.wav'&&first.toString('ascii',0,4)==='RIFF'&&first.toString('ascii',8,12)==='WAVE')return 'audio/wav';
  if(ext==='.ogg'&&first.toString('ascii',0,4)==='OggS')return 'audio/ogg';
  if(ext==='.mp3'&&(first.toString('ascii',0,3)==='ID3'||(first[0]===255&&(first[1]&0xe0)===0xe0)))return 'audio/mpeg';
  if(['.txt','.md','.csv','.json','.log'].includes(ext)&&!first.includes(0)){
    try{new TextDecoder('utf-8',{fatal:true}).decode(first,{stream:true});return 'text';}catch{}
  }
  return 'none';
}
const summary=file=>({id:file.id,name:file.name,parent:file.parent,createdAt:file.createdAt,updatedAt:file.updatedAt,
  versionCount:file.versions.length,current:{...file.versions.at(-1)}});

export async function openSkyDrive({directory,maxFileBytes=128*1024*1024,quotaBytes=2*1024*1024*1024}){
  if(!Number.isSafeInteger(maxFileBytes)||maxFileBytes<1||maxFileBytes>512*1024*1024||
     !Number.isSafeInteger(quotaBytes)||quotaBytes<maxFileBytes||quotaBytes>10*1024**4)throw new Error('invalid_skydrive_limits');
  const dir=path.resolve(directory), objects=path.join(dir,'objects'),index=path.join(dir,'index.json');
  await fs.mkdir(dir,{recursive:true,mode:0o700});await fs.mkdir(objects,{recursive:true,mode:0o700});
  for(const folder of [dir,objects])if(!(await fs.lstat(folder)).isDirectory())throw new Error('invalid_skydrive_directory');
  let state;
  try{
    if(!(await fs.lstat(index)).isFile())throw new Error('invalid_skydrive_index_file');
    state=JSON.parse(await fs.readFile(index,'utf8'));
  }catch(e){if(e.code!=='ENOENT')throw e;state={schema:'tgg.skydrive.v1',folders:[],files:[]};}
  validateState(state);
  let queue=Promise.resolve();
  function mutate(fn){const result=queue.then(fn);queue=result.catch(()=>{});return result;}
  async function save(next){
    validateState(next);
    const tmp=path.join(dir,'index-'+crypto.randomUUID()+'.tmp');
    let file;
    try{
      file=await fs.open(tmp,'wx',0o600);
      await file.writeFile(JSON.stringify(next,null,2));await file.sync();await file.close();file=null;
      await fs.rename(tmp,index);
      state=next;
    }finally{if(file)await file.close().catch(()=>{});await fs.unlink(tmp).catch(()=>{});}
  }
  const getFolder=(id,s=state)=>id===ROOT?{id:ROOT,name:'My drive',parent:null}:s.folders.find(f=>f.id===id)||fail(404,'folder_not_found');
  const getFile=(id,s=state)=>s.files.find(f=>f.id===id)||fail(404,'file_not_found');
  function breadcrumbs(id,s=state){
    const out=[];let f=getFolder(id,s);
    while(f){out.unshift({id:f.id,name:f.name});f=f.parent?getFolder(f.parent,s):null;}
    return out;
  }
  function unique(parent,name,s,except){
    if([...s.folders,...s.files].some(f=>f.id!==except&&f.parent===parent&&key(f.name)===key(name)))fail(409,'name_conflict');
  }
  const used=()=>state.files.reduce((n,f)=>n+f.versions.reduce((m,v)=>m+v.size,0),0);
  async function occupied(){
    // Count orphaned objects/staging bytes too after a crash, to fail closed.
    let bytes=0;
    for(const entry of await fs.readdir(objects,{withFileTypes:true})){
      if(entry.isFile())bytes+=(await fs.stat(path.join(objects,entry.name))).size;
    }
    return bytes;
  }
  function list(parent=ROOT){
    const folder=getFolder(parent);
    return clone({folder,breadcrumbs:breadcrumbs(parent),folders:state.folders.filter(f=>f.parent===parent).sort((a,b)=>a.name.localeCompare(b.name)),
      files:state.files.filter(f=>f.parent===parent).map(summary).sort((a,b)=>a.name.localeCompare(b.name)),
      usage:{usedBytes:used(),quotaBytes,maxFileBytes}});
  }
  function search(query,parent=ROOT){
    const q=String(query??'').trim().normalize('NFC');
    if(q.length>160)fail(400,'invalid_search');
    getFolder(parent);let folders=new Set([parent]),changed=true;
    while(changed){changed=false;for(const f of state.folders)if(folders.has(f.parent)&&!folders.has(f.id)){folders.add(f.id);changed=true;}}
    const match=row=>folders.has(row.parent)&&q&&key(row.name).includes(key(q));
    return clone({query:q,folders:state.folders.filter(match).slice(0,250).map(f=>({...f,path:breadcrumbs(f.parent)})),
      files:state.files.filter(match).slice(0,250).map(f=>({...summary(f),path:breadcrumbs(f.parent)}))});
  }
  async function newFolder(parent,input){
    return mutate(async()=>{
      const name=nameOf(input);getFolder(parent);unique(parent,name,state);
      if(state.files.length+state.folders.length>=MAX_ITEMS)fail(409,'item_limit_reached');
      const folder={id:crypto.randomUUID(),parent,name,createdAt:new Date().toISOString()};
      const next=clone(state);next.folders.push(folder);await save(next);return clone(folder);
    });
  }
  async function upload({parent=ROOT,name,request,fileId=null,base=null}){
    return mutate(async()=>{
      let file=null;
      if(fileId){file=getFile(checkedId(fileId));if(file.versions.at(-1).id!==base)fail(409,'version_conflict');if(file.versions.length>=MAX_VERSIONS)fail(409,'version_limit_reached');name=file.name;parent=file.parent;}
      else{name=nameOf(name);getFolder(parent);unique(parent,name,state);if(state.files.length+state.folders.length>=MAX_ITEMS)fail(409,'item_limit_reached');}
      const declared=readSize(request.headers?.['content-length'],maxFileBytes);
      const remaining=quotaBytes-await occupied();if(remaining<0||(declared!==null&&declared>remaining))fail(413,'storage_quota_exceeded');
      const versionId=crypto.randomUUID(),tmp=path.join(objects,versionId+'.part'),dest=path.join(objects,versionId+'.blob');
      const hash=crypto.createHash('sha256');let bytes=0,first=Buffer.alloc(0),handle,published=false;
      try{
        handle=await fs.open(tmp,'wx',0o600);
        for await(const raw of request){
          const chunk=Buffer.from(raw);bytes+=chunk.length;
          if(bytes>maxFileBytes)fail(413,'file_too_large');
          if(bytes>remaining)fail(413,'storage_quota_exceeded');
          if(first.length<8192)first=Buffer.concat([first,chunk.subarray(0,8192-first.length)]);
          hash.update(chunk);
          let offset=0;while(offset<chunk.length){const r=await handle.write(chunk,offset,chunk.length-offset,null);if(r.bytesWritten===0)throw new Error('storage_write_failed');offset+=r.bytesWritten;}
        }
        if(declared!==null&&declared!==bytes)fail(400,'upload_size_mismatch');
        await handle.sync();await handle.close();handle=null;
        await fs.rename(tmp,dest);published=true;
        const now=new Date().toISOString(),version={id:versionId,size:bytes,sha256:hash.digest('hex'),preview:previewKind(name,first),createdAt:now};
        const next=clone(state);
        const output=file?getFile(file.id,next):{id:crypto.randomUUID(),name,parent,createdAt:now,versions:[]};
        if(!file)next.files.push(output);
        output.updatedAt=now;output.versions.push(version);await save(next);
        published=false;return clone(summary(output));
      }finally{
        if(handle)await handle.close().catch(()=>{});await fs.unlink(tmp).catch(()=>{});
        if(published)await fs.unlink(dest).catch(()=>{});
      }
    });
  }
  async function rename(id,newName,base){
    return mutate(async()=>{
      const file=getFile(checkedId(id)),name=nameOf(newName);
      if(file.versions.at(-1).id!==base)fail(409,'version_conflict');
      unique(file.parent,name,state,id);
      const next=clone(state),row=getFile(id,next);row.name=name;row.updatedAt=new Date().toISOString();
      await save(next);return clone(summary(row));
    });
  }
  function history(id){const file=getFile(checkedId(id));return clone({file:summary(file),versions:[...file.versions].reverse()});}
  async function content(id,versionId,preview=false){
    const file=getFile(checkedId(id));checkedId(versionId);
    const version=file.versions.find(v=>v.id===versionId)||fail(404,'version_not_found');
    const p=path.join(objects,version.id+'.blob');
    const stat=await fs.lstat(p).catch(e=>{if(e.code==='ENOENT')fail(404,'object_not_found');throw e;});
    if(!stat.isFile()||stat.size!==version.size)fail(409,'object_integrity_mismatch');
    if(preview){
      if(version.preview==='none')fail(415,'preview_not_supported');
      if(version.size>(version.preview==='text'?1024*1024:32*1024*1024))fail(413,'preview_too_large');
    }
    return {path:p,name:file.name,version:clone(version)};
  }
  const folderWithin=(folder,scope)=>{try{return breadcrumbs(folder).some(f=>f.id===scope);}catch{return false;}};
  return {list,search,newFolder,upload,rename,history,content,folderWithin};
}
