import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {launchService} from './worker.mjs';
import {manageContainer} from './monitor.mjs';
const run=promisify(execFile);
const image=process.argv[2];
if(!image)throw Error('Supply locally available digest-pinned test image');
const result=await launchService({id:'smoke',image,memoryMiB:128,cpus:1,dependsOn:[]});
try{
 assert.equal((await manageContainer(result.containerId)).running,true);
 assert.equal((await manageContainer(result.containerId,'stop')).running,false);
 assert.equal((await manageContainer(result.containerId,'restart')).running,true);
 console.log(JSON.stringify({containerId:result.containerId,lifecycle:'passed',health:'not-tested'}));
}finally{
 await run('podman',['rm','--force',result.containerId],{timeout:30000});
}
