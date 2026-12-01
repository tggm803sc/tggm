import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {createReadStream} from 'node:fs';

async function hashFile(file){
  const hash=crypto.createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(file)){hash.update(chunk);bytes+=chunk.length;}
  return {sha256:hash.digest('hex'),bytes};
}
async function walk(root,relative=''){
  const items=[];
  for(const entry of await fs.readdir(path.join(root,relative),{withFileTypes:true})){
    const next=path.join(relative,entry.name);
    if(entry.isSymbolicLink())throw new Error('backup_refuses_symbolic_links: '+next);
    if(entry.isDirectory())items.push(...await walk(root,next));
    else if(entry.isFile())items.push(next);
  }
  return items;
}
async function manifest(source,output){
  const root=path.resolve(source);
  const stat=await fs.stat(root);
  if(!stat.isDirectory())throw new Error('backup_source_must_be_directory');
  const files=[];
  for(const relative of (await walk(root)).sort()){
    const full=path.join(root,relative);
    const result=await hashFile(full);
    files.push({path:relative.split(path.sep).join('/'),...result});
  }
  const data={schema:'tgg.connect.backup.v1',created_at:new Date().toISOString(),files};
  await fs.writeFile(output,JSON.stringify(data,null,2)+'\n',{mode:0o600});
  return data;
}
async function verify(backupRoot,folder='tgg-connect',manifestFile='TGG_CONNECT_BACKUP.json'){
  if(!['tgg-connect','tgg-source','tgg-projects'].includes(folder))throw new Error('invalid_backup_service_folder');
  const root=path.resolve(backupRoot);
  const data=JSON.parse(await fs.readFile(path.join(root,manifestFile),'utf8'));
  if(data.schema!=='tgg.connect.backup.v1'||!Array.isArray(data.files))throw new Error('invalid_connect_backup_manifest');
  const listed=data.files.map(entry=>entry.path);
  if(new Set(listed).size!==listed.length)throw new Error('duplicate_backup_manifest_path');
  for(const entry of data.files){
    if(typeof entry.path!=='string'||path.isAbsolute(entry.path)||entry.path.split(/[\\/]/).includes('..'))throw new Error('unsafe_backup_manifest_path');
    const full=path.join(root,folder,entry.path);
    const result=await hashFile(full);
    if(result.bytes!==entry.bytes||result.sha256!==entry.sha256)throw new Error('backup_integrity_mismatch: '+entry.path);
  }
  const actual=(await walk(path.join(root,folder))).map(item=>item.split(path.sep).join('/')).sort();
  const expected=[...listed].sort();
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error('backup_file_set_mismatch');
  return {ok:true,files:data.files.length,created_at:data.created_at};
}
async function restore(backupRoot,destination,folder='tgg-connect',manifestFile='TGG_CONNECT_BACKUP.json'){
  const checked=await verify(backupRoot,folder,manifestFile);
  const target=path.resolve(destination);
  try{await fs.access(target);throw new Error('restore_destination_already_exists');}
  catch(error){if(error.message==='restore_destination_already_exists')throw error;if(error.code!=='ENOENT')throw error;}
  await fs.cp(path.join(path.resolve(backupRoot),folder),target,{recursive:true,errorOnExist:true,force:false});
  return {...checked,destination:target};
}
const [command,...args]=process.argv.slice(2);
if(command==='manifest'){
  const [source,output]=args;if(!source||!output)throw new Error('usage: manifest <source-dir> <manifest-json>');
  const result=await manifest(source,output);process.stdout.write(JSON.stringify({ok:true,files:result.files.length,manifest:output})+'\n');
}else if(command==='verify'){
  const [root,folder='tgg-connect',manifestFile='TGG_CONNECT_BACKUP.json']=args;if(!root)throw new Error('usage: verify <backup-root> [service-folder] [manifest-file]');
  process.stdout.write(JSON.stringify(await verify(root,folder,manifestFile),null,2)+'\n');
}else if(command==='restore'){
  const [root,destination,folder='tgg-connect',manifestFile='TGG_CONNECT_BACKUP.json']=args;if(!root||!destination)throw new Error('usage: restore <backup-root> <new-destination> [service-folder] [manifest-file]');
  process.stdout.write(JSON.stringify(await restore(root,destination,folder,manifestFile),null,2)+'\n');
}else{
  process.stderr.write('Usage: node tgg-connect/backup.mjs manifest|verify|restore ...\n');
  process.exit(2);
}
