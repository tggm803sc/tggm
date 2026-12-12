import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {probeRuntime} from './runtime.mjs';
const run=promisify(execFile);
export async function manageContainer(id,action='inspect',{execute=run,platform=process.platform}={}){
 if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||!['inspect','stop','restart'].includes(action))throw Error('Invalid lifecycle request');
 const capability=await probeRuntime({platform,execute});
 if(!capability.available)throw Error(capability.reason);
 const opts={timeout:30000,maxBuffer:1024*1024};
 async function inspect(){
 const {stdout}=await execute('podman',['container','inspect',id],opts);
 const records=JSON.parse(stdout),c=records[0];
 if(records.length!==1||c?.Id!==id||c.Config?.Labels?.['io.tgg.managed']!=='true'||!/^\/?tgg-[a-z][a-z0-9-]{0,47}$/.test(c.Name))throw Error('Unmanaged container');
 return {containerId:id,running:c.State?.Running===true,status:c.State?.Status??'unknown',health:c.State?.Health?.Status??'unverified'};
 }
 const before=await inspect();
 if(action==='inspect')return before;
 await execute('podman',[action,'--time','10',id],opts);
 return inspect();
}
