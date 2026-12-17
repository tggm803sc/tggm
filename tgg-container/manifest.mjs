export function planServices(services){
 if(!Array.isArray(services)||!services.length||services.length>32)throw Error('Invalid service list');
 const map=new Map();
 for(const s of services){
 if(!s||!/^[a-z][a-z0-9-]{0,47}$/.test(s.id)||map.has(s.id))throw Error('Invalid or duplicate service ID');
 if(typeof s.image!=='string'||!/^[a-z0-9][a-z0-9./:_-]*@sha256:[a-f0-9]{64}$/.test(s.image))throw Error('Digest-pinned image required');
 if(!Number.isInteger(s.memoryMiB)||s.memoryMiB<32||s.memoryMiB>8192||!Number.isInteger(s.cpus)||s.cpus<1||s.cpus>8)throw Error('Invalid resource budget');
 if(Object.keys(s).some(k=>!['id','image','memoryMiB','cpus','dependsOn'].includes(k)))throw Error('Unsupported service option');
 if(!Array.isArray(s.dependsOn)||s.dependsOn.some(d=>typeof d!=='string'))throw Error('Invalid dependencies');
 map.set(s.id,s);
 }
 const done=new Set(),active=new Set(),order=[];
 function visit(id){if(done.has(id))return;if(active.has(id))throw Error('Dependency cycle');const s=map.get(id);if(!s)throw Error('Missing dependency: '+id);active.add(id);for(const d of s.dependsOn)visit(d);active.delete(id);done.add(id);order.push({...s,dependsOn:[...s.dependsOn]})}
 for(const id of map.keys())visit(id);
 return order;
}
