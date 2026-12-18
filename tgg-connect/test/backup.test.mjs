import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const CLI=path.join(ROOT,'backup.mjs');
function run(args){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[CLI,...args],{cwd:ROOT,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';
    child.stdout.on('data',chunk=>stdout+=chunk);
    child.stderr.on('data',chunk=>stderr+=chunk);
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(stdout.trim()):reject(new Error((stderr||stdout||'backup command failed').trim())));
  });
}
test('TGG CONNECT backup verifies exact files and restores only to a new destination',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-backup-'));
  try{
    const source=path.join(temp,'source');
    const backup=path.join(temp,'backup');
    const restore=path.join(temp,'restored');
    await fs.mkdir(path.join(source,'nested'),{recursive:true});
    await fs.mkdir(path.join(backup,'tgg-connect'),{recursive:true});
    await fs.writeFile(path.join(source,'nested','credentials.json'),'hashed credential metadata');
    await fs.writeFile(path.join(source,'objects','artifact.bin'),'verified artifact').catch(async error=>{
      if(error.code!=='ENOENT')throw error;
      await fs.mkdir(path.join(source,'objects'),{recursive:true});
      await fs.writeFile(path.join(source,'objects','artifact.bin'),'verified artifact');
    });
    await fs.cp(source,path.join(backup,'tgg-connect'),{recursive:true});
    await run(['manifest',path.join(backup,'tgg-connect'),path.join(backup,'TGG_CONNECT_BACKUP.json')]);
    const verified=JSON.parse(await run(['verify',backup]));
    assert.equal(verified.ok,true);
    assert.equal(verified.files,2);
    const restored=JSON.parse(await run(['restore',backup,restore]));
    assert.equal(restored.ok,true);
    assert.equal(await fs.readFile(path.join(restore,'objects','artifact.bin'),'utf8'),'verified artifact');
    await assert.rejects(()=>run(['restore',backup,restore]),/restore_destination_already_exists/);
    await fs.writeFile(path.join(backup,'tgg-connect','objects','artifact.bin'),'tampered');
    await assert.rejects(()=>run(['verify',backup]),/backup_integrity_mismatch/);
  }finally{await fs.rm(temp,{recursive:true,force:true});}
});
