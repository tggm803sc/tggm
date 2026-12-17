import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,stat,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {acquireWorkerInstance} from '../studio-cloud/worker-instance.mjs';

test('a separate process with the same instance directory refuses before worker registration',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'tgg-worker-instance-'));
  const release=acquireWorkerInstance(directory);
  try{
    const child=spawn(process.execPath,[fileURLToPath(new URL('../studio-cloud/worker.mjs',import.meta.url)),'--once'],{
      env:{...process.env,TGG_WORKER_INSTANCE_DIR:directory,TGG_WORKER_ID:'other-id'},stdio:['ignore','ignore','pipe'],
    });
    let stderr='';
    child.stderr.on('data',chunk=>{stderr+=chunk;});
    const deadline=setTimeout(()=>child.kill(),2500);
    const [code]=await once(child,'close');
    clearTimeout(deadline);
    assert.equal(code,1);
    assert.match(stderr,/instance lock already exists/);
    assert.doesNotMatch(stderr,/waiting for internal API/);
    await stat(join(directory,'studio-cloud-worker.lock'));
    release();
    const next=acquireWorkerInstance(directory);
    next();
  }finally{
    release();
    await rm(directory,{recursive:true,force:true});
  }
});

test('ambiguous existing marker is preserved and invalid directory is refused',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'tgg-worker-instance-'));
  try{
    const marker=join(directory,'studio-cloud-worker.lock');
    await writeFile(marker,'do not replace');
    assert.throws(()=>acquireWorkerInstance(directory),/instance lock already exists/);
    assert.equal(await readFile(marker,'utf8'),'do not replace');
    assert.throws(()=>acquireWorkerInstance('relative'),/absolute directory/);
  }finally{await rm(directory,{recursive:true,force:true});}
});
