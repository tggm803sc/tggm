// Hosted acceptance only. Uses a private throwaway SQLite file, never an app DB.
// This fixture is not a Builder route, provider, migration, or deployment dependency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

function connect(filename){
  const db=new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  return db;
}

function tx(db,body){
  db.exec('BEGIN IMMEDIATE');
  try{
    const out=body();
    db.exec('COMMIT');
    return out;
  }catch(error){
    db.exec('ROLLBACK');
    throw error;
  }
}

function openFixture(filename){
  const db=connect(filename);
  db.exec(`
    CREATE TABLE scenes(id TEXT PRIMARY KEY, owner TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE TABLE receipts(id TEXT PRIMARY KEY, scene TEXT NOT NULL, owner TEXT NOT NULL,
      before_version INTEGER NOT NULL, after_version INTEGER NOT NULL,
      before_body TEXT NOT NULL, after_body TEXT NOT NULL, action TEXT NOT NULL);
    INSERT INTO scenes VALUES('bench','owner-one',1,'original mock scene');
  `);
  db.close();
}

const current=(db,id)=>db.prepare('SELECT * FROM scenes WHERE id=?').get(id);
const receipts=db=>db.prepare('SELECT * FROM receipts ORDER BY after_version').all();

function commitFixture(db,{actor,id,expectedVersion,after,receiptId,injectFailure=false}){
  if(!db)throw Error('authoritative_store_missing');
  return tx(db,()=>{
    const previous=current(db,id);
    if(!previous||previous.owner!==actor)throw Error('ownership_denied');
    if(previous.version!==expectedVersion)throw Error('revision_conflict');
    if(db.prepare('SELECT 1 FROM receipts WHERE id=?').get(receiptId))throw Error('receipt_replay');
    const changed=db.prepare('UPDATE scenes SET body=?,version=version+1 WHERE id=? AND owner=? AND version=?')
      .run(after,id,actor,expectedVersion);
    if(changed.changes!==1)throw Error('revision_conflict');
    if(injectFailure)throw Error('injected_post_update_failure');
    db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?)')
      .run(receiptId,id,actor,expectedVersion,expectedVersion+1,previous.body,after,'apply');
    return {version:expectedVersion+1,receiptId};
  });
}

function undoFixture(db,{actor,receiptId,undoId}){
  if(!db)throw Error('authoritative_store_missing');
  return tx(db,()=>{
    const source=db.prepare("SELECT * FROM receipts WHERE id=? AND action='apply'").get(receiptId);
    if(!source||source.owner!==actor)throw Error('ownership_denied');
    const before=current(db,source.scene);
    if(!before||before.owner!==actor||before.version!==source.after_version||before.body!==source.after_body){
      throw Error('revision_conflict');
    }
    const changed=db.prepare('UPDATE scenes SET body=?,version=version+1 WHERE id=? AND owner=? AND version=?')
      .run(source.before_body,source.scene,actor,source.after_version);
    if(changed.changes!==1)throw Error('revision_conflict');
    db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?)').run(undoId,source.scene,actor,before.version,
      before.version+1,before.body,source.before_body,'undo');
    return {version:before.version+1,receiptId:undoId};
  });
}

function competingWriter(filename,submission,gate){
  return new Promise((resolve,reject)=>{
    const job=new Worker(new URL(import.meta.url),{workerData:{filename,submission,gate}});
    job.once('error',reject);
    job.once('message',resolve);
    job.once('exit',code=>{if(code!==0)reject(Error('sqlite fixture writer exited '+code));});
  });
}

if(!isMainThread){
  const db=connect(workerData.filename);
  try{
    // Start both independent SQLite writers at the same barrier.
    const gate=new Int32Array(workerData.gate);
    Atomics.add(gate,0,1);
    Atomics.notify(gate,0);
    const count=Atomics.load(gate,0);
    if(count<2&&Atomics.wait(gate,0,count,3000)==='timed-out')throw Error('writer_barrier_timed_out');
    parentPort.postMessage({ok:true,...commitFixture(db,workerData.submission)});
  }catch(error){
    parentPort.postMessage({ok:false,error:error.message});
  }finally{db.close();}
}else{
  test('fixture-only SQLite: two writers, exact owner/revision, failed transaction, durable undo',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'tgg-builder-storage-fixture-'));
    const filename=join(dir,'isolated.sqlite');
    const submit={actor:'owner-one',id:'bench',expectedVersion:1,after:'updated test scene',receiptId:'first'};
    try{
      assert.throws(()=>commitFixture(null,submit),/authoritative_store_missing/);
      openFixture(filename);
      let db=connect(filename);
      try{
        assert.throws(()=>commitFixture(db,{...submit,actor:'owner-two'}),/ownership_denied/);
        assert.throws(()=>commitFixture(db,{...submit,injectFailure:true}),/injected_post_update_failure/);
        assert.equal(current(db,'bench').version,1);
        assert.equal(current(db,'bench').body,'original mock scene');
        assert.equal(receipts(db).length,0);
      }finally{db.close();}
      const gate=new SharedArrayBuffer(4);
      const attempts=await Promise.all([
        competingWriter(filename,submit,gate),
        competingWriter(filename,{...submit,receiptId:'competitor',after:'alternative test scene'},gate),
      ]);
      assert.equal(attempts.filter(a=>a.ok).length,1);
      assert.deepEqual(attempts.filter(a=>!a.ok),[{ok:false,error:'revision_conflict'}]);
      const winning=attempts.find(a=>a.ok);
      db=connect(filename); // reopen from disk, not an in-memory snapshot
      try{
        assert.equal(current(db,'bench').version,2);
        assert.equal(receipts(db).length,1);
        assert.equal(receipts(db)[0].id,winning.receiptId);
        assert.throws(()=>undoFixture(db,{actor:'owner-two',receiptId:winning.receiptId,undoId:'not-owner'}),/ownership_denied/);
        assert.deepEqual(undoFixture(db,{actor:'owner-one',receiptId:winning.receiptId,undoId:'reversal'}),{version:3,receiptId:'reversal'});
        assert.throws(()=>undoFixture(db,{actor:'owner-one',receiptId:winning.receiptId,undoId:'duplicate-reversal'}),/revision_conflict/);
      }finally{db.close();}
      db=connect(filename);
      try{
        assert.equal(current(db,'bench').version,3,'undo must not reuse a prior revision');
        assert.equal(current(db,'bench').body,'original mock scene');
        assert.deepEqual(receipts(db).map(r=>r.action),['apply','undo']);
      }finally{db.close();}
    }finally{await rm(dir,{recursive:true,force:true});}
  });
}
