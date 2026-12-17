import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {compileLaunchPlan} from './launch-plan.mjs';
import {probeRuntime} from './runtime.mjs';
const run=promisify(execFile);
// Local trusted operator only; never expose directly as a network endpoint.
export async function launchService(service,{execute=run,platform=process.platform}={}){
 const [plan]=compileLaunchPlan([service]);
 const capability=await probeRuntime({platform,execute});
 if(!capability.available)throw Error(capability.reason);
 const opts={timeout:30000,maxBuffer:1024*1024};
 const image=service.image;
 const {stdout:raw}=await execute('podman',['image','inspect',image],opts);
 const records=JSON.parse(raw);
 if(!Array.isArray(records)||records.length!==1||!records[0].RepoDigests?.includes(image))throw Error('Image digest not verified');
 const {stdout}=await execute(plan.executable,plan.args,opts);
 const id=stdout.trim();
 if(!/^[a-f0-9]{64}$/.test(id))throw Error('Unrecognized container ID; inspect worker before retry');
 return {service:plan.id,containerId:id,status:'launch-accepted',health:'unverified'};
}
