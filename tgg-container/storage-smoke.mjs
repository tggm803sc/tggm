import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import {ensureVolume} from './storage.mjs';
const run=promisify(execFile);
const name='smoke-'+randomBytes(8).toString('hex');
const v=await ensureVolume(name);
try{
 const again=await ensureVolume(name);
 assert.deepEqual(again,v);
 const {stdout}=await run('podman',['volume','inspect',v.name],{timeout:10000});
 assert.equal(JSON.parse(stdout)[0].Name,v.name);
 console.log(JSON.stringify({volume:v.name,creation:'passed',repeatInspection:'passed',dataPersistence:'not-tested'}));
}finally{await run('podman',['volume','rm',v.name],{timeout:10000})}
