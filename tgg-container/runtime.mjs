import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
export async function probeRuntime({platform=process.platform,execute=run}={}){
 if(platform!=='linux')return {available:false,reason:'linux_worker_required'};
 try{
 const {stdout}=await execute('podman',['info','--format','json'],{timeout:30000,maxBuffer:1024*1024});
 const info=JSON.parse(stdout);
 if(info.host?.security?.rootless!==true)return {available:false,reason:'rootless_required'};
 if(info.host?.cgroupVersion!=='v2')return {available:false,reason:'cgroups_v2_required'};
 return {available:true,backend:'podman',rootless:true,cgroupVersion:'v2'};
 }catch{return {available:false,reason:'runtime_unavailable'}}
}
