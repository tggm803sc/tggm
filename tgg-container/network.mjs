import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {probeRuntime} from './runtime.mjs';
const run=promisify(execFile);
export async function ensureNetwork(name,{execute=run,platform=process.platform}={}){
 if(typeof name!=='string'||!/^[a-z][a-z0-9-]{0,47}$/.test(name))throw Error('Invalid network name');
 const cap=await probeRuntime({execute,platform});if(!cap.available)throw Error(cap.reason);
 const id='tgg-'+name,opts={timeout:30000,maxBuffer:1024*1024};
 await execute('podman',['network','create','--ignore','--internal','--label','io.tgg.managed=true',id],opts);
 const {stdout}=await execute('podman',['network','inspect',id],opts);
 const n=JSON.parse(stdout);
 if(n.length!==1||n[0].name!==id||n[0].internal!==true||n[0].labels?.['io.tgg.managed']!=='true')throw Error('Unmanaged or noninternal network');
 return {name:id,status:'verified-present',internal:true};
}
