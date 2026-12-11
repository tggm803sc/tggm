import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {probeRuntime} from './runtime.mjs';
const run=promisify(execFile);
export async function ensureVolume(name,{execute=run,platform=process.platform}={}){
 if(typeof name!=='string'||!/^[a-z][a-z0-9-]{0,47}$/.test(name))throw Error('Invalid volume name');
 const cap=await probeRuntime({execute,platform});if(!cap.available)throw Error(cap.reason);
 const id='tgg-'+name,opts={timeout:30000,maxBuffer:1024*1024};
 await execute('podman',['volume','create','--ignore','--label','io.tgg.managed=true',id],opts);
 const {stdout}=await execute('podman',['volume','inspect',id],opts);
 const v=JSON.parse(stdout);
 if(v.length!==1||v[0].Name!==id||v[0].Labels?.['io.tgg.managed']!=='true')throw Error('Unmanaged volume');
 return {name:id,status:'verified-present'};
}
