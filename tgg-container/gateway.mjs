// Route planning only: no public listener or proxy is created.
export function planRoutes(routes){
 if(!Array.isArray(routes)||routes.length>32)throw Error('Invalid routes');
 const seen=new Set();
 return routes.map(r=>{
 if(!r||typeof r.path!=='string'||!/^\/[a-z][a-z0-9-]{0,47}\/$/.test(r.path)||seen.has(r.path)||!Number.isInteger(r.port)||r.port<1024||r.port>65535||Object.keys(r).some(k=>!['path','port'].includes(k)))throw Error('Invalid route');
 seen.add(r.path);return {path:r.path,target:'http://127.0.0.1:'+r.port,status:'planned'};
 });
}
