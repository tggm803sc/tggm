import { closeSync, fstatSync, lstatSync, openSync, unlinkSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

// Use one pre-provisioned, private local filesystem directory shared by every
// participating instance on this host. Never reclaim a file based on its age.
export function acquireWorkerInstance(directory){
  if(!isAbsolute(directory)||!lstatSync(directory).isDirectory()){
    throw Error('Worker instance directory must be an existing absolute directory');
  }
  const path=join(directory,'studio-cloud-worker.lock');
  let fd;
  try{fd=openSync(path,'wx',0o600);}
  catch(error){
    if(error.code==='EEXIST')throw Error('Studio Cloud worker instance lock already exists');
    throw error;
  }
  const identity=fstatSync(fd,{bigint:true});
  let released=false;
  return ()=>{
    if(released)return;
    released=true;
    closeSync(fd);
    try{
      const current=lstatSync(path,{bigint:true});
      if(current.dev===identity.dev&&current.ino===identity.ino)unlinkSync(path);
    }catch(error){if(error.code!=='ENOENT')throw error;}
  };
}
