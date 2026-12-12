import {planServices} from './manifest.mjs';
export function compileLaunchPlan(services){
 return planServices(services).map(s=>({
 id:s.id,dependsOn:s.dependsOn,
 executable:'podman',
 args:['run','--detach','--name','tgg-'+s.id,'--pull=never','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=65532:65532','--pids-limit=128','--memory='+s.memoryMiB+'m','--cpus='+s.cpus,'--label=io.tgg.managed=true',s.image],
 status:'planned'
 }));
}
