import {compileLaunchPlan} from './launch-plan.mjs';
export const catalog=Object.freeze([
 ['server',[]],['hosting',['server']],['registry',['server']],['gateway',['hosting']],['vault',['server']],['model-cloud',['server','vault']],['agent-factory',['model-cloud']],['bot',['agent-factory']],['builder',['agent-factory']],['gravity',['builder']],['autopilot',['bot','builder']],['studios',['hosting']],['world',['hosting']],['os',['gateway']]
].map(([id,dependencies])=>Object.freeze({id,dependencies:Object.freeze(dependencies)})));
export function infrastructurePlan(config){
 if(!config||typeof config!=='object'||Array.isArray(config))throw Error('Invalid configuration');
 const ids=new Set(catalog.map(s=>s.id));
 for(const id of Object.keys(config))if(!ids.has(id))throw Error('Unknown service: '+id);
 const services=[],missing=[];
 for(const s of catalog){
 if(!Object.hasOwn(config,s.id)){missing.push(s.id);continue}
 const c=config[s.id];
 if(!c||Object.keys(c).some(k=>!['image','memoryMiB','cpus'].includes(k)))throw Error('Invalid service configuration');
 services.push({...c,id:s.id,dependsOn:[...s.dependencies]});
 }
 // Never silently omit a configured service whose prerequisites are absent.
 const plans=services.length?compileLaunchPlan(services):[];
 return {plans,missing,status:'planning-only'};
}
export function readiness(observations={}){
 return catalog.map(s=>({id:s.id,dependencies:[...s.dependencies],status:observations[s.id]?.running===true?'running-reported':'unverified',health:observations[s.id]?.health==='healthy'?'healthy-reported':'unverified'}));
}
