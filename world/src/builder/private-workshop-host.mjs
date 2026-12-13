// Explicit native host composition for Node 24. Never loaded by the legacy
// Builder, never starts a server, and never makes an approval a browser write.
import { openPrivateWorkshopStore } from './private-workshop-store.mjs';
import { createBuilderSceneTransport } from './scene-review-transport.mjs';

const SCOPES=new Set(['scene:review','scene:approve','scene:provision','scene:undo']);
const ID=/^[a-f0-9]{32}$/;
const MAX_GRANTS=64, GRANT_TTL_MS=300000;
const validSubject=value=>typeof value==='string'&&value.length>0&&value.length<=200&&value.trim()===value&&!/[\x00-\x1f\x7f]/.test(value);
function failure(code){return Object.assign(Error(code),{code});}

export function createPrivateWorkshopHost({databasePath,builderOrigin,aiStudioPort,aiStudioToken,readVerifiedSession,grants}={}){
  // Explicit configuration is mandatory. No implicit migration or default state path.
  if(typeof readVerifiedSession!=='function'||!(grants instanceof Map)||!grants.size||
    typeof builderOrigin!=='string'||typeof aiStudioPort!=='number'||
    !Number.isSafeInteger(aiStudioPort)||aiStudioPort<1||aiStudioPort>65535||
    typeof aiStudioToken!=='string'||!/^[\x21-\x7e]{16,256}$/.test(aiStudioToken))throw failure('private_workshop_host_not_configured');
  let origin;
  try{origin=new URL(builderOrigin);}catch{throw failure('private_workshop_host_not_configured');}
  if(origin.origin!==builderOrigin||!(origin.protocol==='https:'||(origin.protocol==='http:'&&origin.hostname==='127.0.0.1'))){
    throw failure('private_workshop_host_not_configured');
  }
  const scopeById=new Map();
  for(const [id,rights] of grants){
    if(!validSubject(id)||!Array.isArray(rights)||rights.some(scope=>!SCOPES.has(scope))){
      throw failure('private_workshop_host_not_configured');
    }
    scopeById.set(id,Object.freeze([...new Set(rights)]));
  }
  const approvalLedger=new Map();
  let closed=false;
  function prune(time){for(const [id,entry] of approvalLedger){if(entry.expiresAt<=time)approvalLedger.delete(id);}}
  async function verified(request){
    if(closed||!request)return null;
    const signal=AbortSignal.timeout(2000);
    let listener;
    try{
      const state=await Promise.race([
        readVerifiedSession(request,{signal}),
        new Promise((_,reject)=>{listener=()=>reject(failure('scene_identity_unavailable'));signal.addEventListener('abort',listener,{once:true});}),
      ]);
      if(closed||signal.aborted||!validSubject(state?.subject)||!validSubject(state.sessionId)||state.active!==true||
        state.revoked!==false||!Number.isSafeInteger(state.expiresAt)||state.expiresAt<=Date.now())return null;
      return {subject:state.subject,sessionId:state.sessionId,expiresAt:state.expiresAt,
        active:true,revoked:false,scopes:scopeById.get(state.subject)||[]};
    }finally{if(listener)signal.removeEventListener('abort',listener);}
  }
  const store=openPrivateWorkshopStore({
    databasePath,
    authorizeActor:verified,
    async redeemApproval(handle,{subject,sessionId,id,expectedVersion}){
      if(closed)return null;
      prune(Date.now());
      const entry=approvalLedger.get(handle);
      if(!entry||entry.subject!==subject||entry.sessionId!==sessionId||
        entry.receipt.assetId!==id||entry.receipt.expectedVersion!==expectedVersion)return null;
      approvalLedger.delete(handle);
      return entry.receipt;
    },
  });
  const transport=createBuilderSceneTransport({
    builderOrigin,aiStudioPort,aiStudioToken,
    async authenticateBuilder(request){
      const actor=await verified(request);
      return actor&&{userId:actor.subject,sessionId:actor.sessionId,scopes:actor.scopes};
    },
    async resolveOwnedScene({request,userId,sessionId,assetId}){
      const actor=await verified(request);
      if(!actor||actor.subject!==userId||actor.sessionId!==sessionId)return null;
      try{return await store.resolveOwnedScene({credential:request,id:assetId});}
      catch(error){if(error.code==='scene_unavailable'||error.code==='scene_authorization_required')return null;throw error;}
    },
    async recordAuthorizedApproval({request,principal,receipt,signal}){
      const actor=await verified(request);
      if(closed||signal.aborted||!actor||actor.subject!==principal.userId||actor.sessionId!==principal.sessionId||
        !actor.scopes.includes('scene:approve')||typeof receipt?.reviewId!=='string'||!ID.test(receipt.reviewId))return false;
      const now=Date.now();prune(now);
      if(approvalLedger.size>=MAX_GRANTS||approvalLedger.has(receipt.reviewId))return false;
      approvalLedger.set(receipt.reviewId,{subject:actor.subject,sessionId:actor.sessionId,
        expiresAt:Math.min(now+GRANT_TTL_MS,actor.expiresAt),receipt:structuredClone(receipt)});
      return true;
    },
  });

  return Object.freeze({
    transport,
    // These methods are only for trusted in-process host code, not browser routes.
    provision(request,{id,ownerId,name,payload,initialVersion}){
      return store.provision({credential:request,id,ownerId,name,payload,initialVersion});
    },
    applyApproved(request,{id,expectedVersion,reviewId}){
      return store.applyApproved({credential:request,id,expectedVersion,approvalHandle:reviewId});
    },
    undoApproved(request,{id,eventId,undoId,expectedVersion}){
      return store.undoApproved({credential:request,id,eventId,undoId,expectedVersion});
    },
    history(request,{id}){return store.history({credential:request,id});},
    close(){
      if(closed)return;
      closed=true;
      approvalLedger.clear();
      store.close();
    },
  });
}
