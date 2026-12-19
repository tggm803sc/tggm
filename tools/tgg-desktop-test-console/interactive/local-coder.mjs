import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {LOCAL_MODELS,infer,status} from '../local-coder/tgg-coder.mjs';
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const validTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&Date.parse(x)<=Date.now();
const models=new Set(LOCAL_MODELS);
// The console only requests a fixed smoke test. No prompt, shell, model download,
// arbitrary endpoint, file loading, or native F8 input can be supplied by a browser.
export function validatedReceipt(r,model){
 if(!r||r.type!=='local-smoke'||r.model!==model||!models.has(model)||!validTime(r.at)||r.exactSmokeReply!==true||
 count(r.promptTokens)===null||r.promptTokens<1||count(r.generatedTokens)===null||r.generatedTokens<1||
 count(r.requestedContext)===null||r.requestedContext<1||r.requestedContext>8192||
 !['full','partial-or-unverified','unverified-or-CPU'].includes(r.gpuOffload))throw Error('Incomplete local smoke receipt');
 if(r.gpuOffload==='full'&&(!(count(r.vramBytes)>0)||!(count(r.totalBytes)>0)||r.vramBytes<r.totalBytes))throw Error('Inconsistent GPU allocation receipt');
 if(r.gpuOffload==='partial-or-unverified'&&!(count(r.vramBytes)>0))throw Error('Inconsistent GPU allocation receipt');
 return {type:r.type,model:r.model,at:r.at,promptTokens:r.promptTokens,generatedTokens:r.generatedTokens,requestedContext:r.requestedContext,
 observedContext:count(r.observedContext),gpuNames:Array.isArray(r.gpuNames)?r.gpuNames.filter(s=>typeof s==='string').slice(0,8).map(s=>s.slice(0,100)):[],
 vramBytes:count(r.vramBytes),totalBytes:count(r.totalBytes),gpuOffload:r.gpuOffload,exactSmokeReply:true,finishReason:typeof r.finishReason==='string'?r.finishReason.slice(0,30):null};
}
export function createLocalCoder({enabled=false,stateDir,legacyDir,root,localStatus=status,localInfer=infer}){
 let phase=enabled?'unverified':'disabled',receipt=null,inventory=null,task=null,message=enabled?'No smoke run has been recorded in this console session.':'Local Coder is disabled unless explicitly enabled at launch.';
 return {
  get running(){return phase==='running';},
  snapshot:()=>({enabled,phase,receipt,inventory,message,models:LOCAL_MODELS}),
  async inspect(model){
   if(!enabled||!models.has(model))throw Error('Local Coder disabled or unsupported model');
   try{
    const info=await localStatus({dir:stateDir,model});
    inventory={ollama:typeof info.ollama==='string'?info.ollama.slice(0,40):null,
     installed:(Array.isArray(info.installed)?info.installed:[]).filter(x=>models.has(x.model)).map(x=>({model:x.model,architectureContext:count(x.architectureContext)})),
     loadedCount:Array.isArray(info.loaded)?info.loaded.length:null,at:new Date().toISOString()};
    return inventory;
   }catch{inventory=null;throw Error('Local Ollama status unavailable. No inference was started.');}
  },
  start({model,confirmIdle}){
   if(!enabled||!models.has(model)||confirmIdle!==true||phase==='running')return false;
   phase='running';receipt=null;message='Local Ollama smoke in progress; no game control. Wait for model unload and lane release.';
   task=(async()=>{
    try{
     const result=await localInfer({dir:stateDir,legacyDir,model,verify:true,confirmIdle:true,output:()=>{}});
     const verified=validatedReceipt(result,model);
     const name='local-coder-'+randomBytes(8).toString('hex')+'.json';
     await writeFile(join(root,name),JSON.stringify(verified,null,2),{flag:'wx',mode:0o600});
     receipt=verified;phase='verified';message='Local inference and lane release completed. GPU allocation is shown only if observed.';
    }catch{phase='blocked';message='Local smoke not verified. Check Ollama and the shared/legacy GPU lock. Do not delete a retained lock automatically.';}
   })();return true;
  },
  async wait(){await task;}
 };
}
