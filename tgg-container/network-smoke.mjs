import {ensureNetwork} from './network.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const n=await ensureNetwork('smoke-'+randomBytes(8).toString('hex'));
try{assert.equal(n.internal,true);console.log(JSON.stringify(n))}finally{await promisify(execFile)('podman',['network','rm',n.name],{timeout:10000})}
