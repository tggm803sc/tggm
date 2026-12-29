/** Opt-in policy rehearsal for the existing operator console.
 * No host registration, native capture, input, socket, shell or disk data.
 */
import crypto from 'node:crypto';
import {createSelectedSessionPolicy,MAX_LEASE_MS,SCOPE} from './policy.mjs';

const PREFIX='/v1/control-review/';
export const isControlReviewPath=pathname=>pathname==='/v1/control-review'||pathname.startsWith(PREFIX);
const KEYS=['windowId','roomId','sessionId','receiverId'];
const exact=(value,fields)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).sort().join(',')===[...fields].sort().join(',');
const localRemote=addr=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(addr);

export function createControlReview({enabled=false,host,port,now=()=>performance.now(),makeId=()=>crypto.randomUUID(),interval=setInterval,clear=clearInterval}={}){
  const unavailable={ok:false,error:'control_review_disabled',nativeConnected:false,captureAvailable:false,inputAvailable:false};
  if(!enabled)return {route:async(req,res,url,{json})=>json(res,404,unavailable),stop:()=>{}};
  if(!['127.0.0.1','::1'].includes(host))throw Error('TGG_CONTROL_REVIEW_requires_explicit_loopback_host');
  const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port]);
  const target=Object.freeze({windowId:'fixture-window-'+makeId(),roomId:'fixture-room-'+makeId(),
    sessionId:'fixture-session-'+makeId(),receiverId:'studio-owner-fixture'});
  const descriptor=Object.freeze({...target,kind:'studio-shared-test-room',surface:'disposable-game-canvas',
    disposable:true,isolatedSave:true,protected:false,visible:true,focused:true});
  // Proofs exist only inside this synthetic fixture and never in HTTP/JSON.
  const hostProof=Symbol('synthetic-host'),receiverProof=Symbol('synthetic-receiver'),gameProof=Symbol('synthetic-game');
  const matches=x=>exact(x,KEYS)&&KEYS.every(k=>x[k]===target[k]);
  let frame=0,timer=null,selectionId=null;
  const policy=createSelectedSessionPolicy({now,random:makeId,
    verifyTarget:({proof,descriptor:d})=>proof===hostProof&&KEYS.every(k=>d[k]===target[k]),
    verifyReceiver:({proof,target:t})=>proof===receiverProof&&matches(t),
    verifyGame:({proof,target:t})=>proof===gameProof&&matches(t)});
  const stopClock=()=>{if(timer!==null)clear(timer);timer=null;};
  function tick(){
    return policy.observe({...descriptor,frame:++frame,observedAt:now()},hostProof);
  }
  function snapshot(){
    const status=policy.status();
    if(!status.grant)stopClock();
    return {ok:true,enabled:true,simulationOnly:true,availableTarget:target,targetLabel:'TGG Game Studio · Shared Test Room (synthetic fixture)',
      nativeHostRequired:true,actualGameSession:false,leaseLimitMs:MAX_LEASE_MS,selectionId,...status};
  }
  function takeBack(reason='owner-take-back'){stopClock();selectionId=null;policy.takeBack(reason);}
  const stop=()=>{stopClock();selectionId=null;policy.disconnect('console-preview-stopped');};
  const fail=(res,json,status,error)=>json(res,status,{ok:false,error,nativeConnected:false,captureAvailable:false,inputAvailable:false});
  async function route(req,res,url,{json,readJson,principal}){
    if(principal?.kind!=='master')return fail(res,json,403,'master_credential_required');
    if(!localRemote(req.socket.remoteAddress)||!hosts.has(req.headers.host)||
      (req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)||req.headers['sec-fetch-site']==='cross-site')
      return fail(res,json,403,'control_review_loopback_only');
    if(req.method==='GET'&&url.pathname===PREFIX+'status')return json(res,200,snapshot());
    if(req.method!=='POST'||![PREFIX+'select',PREFIX+'allow',PREFIX+'take-back',PREFIX+'simulate-loss'].includes(url.pathname))
      return fail(res,json,404,'control_review_route_not_found');
    let body;
    try{body=await readJson(req,4096);}catch{return fail(res,json,400,'invalid_control_review_request');}
    const fields=url.pathname===PREFIX+'allow'?['target','mode','selectionId']:url.pathname===PREFIX+'simulate-loss'?['target','reason']:['target'];
    if(!exact(body,fields)||!matches(body.target))return fail(res,json,400,'selected_fixture_identity_required');
    if(url.pathname===PREFIX+'select'){
      stopClock();selectionId=null;frame=0;
      if(!policy.bind(descriptor,hostProof)||!policy.select(target)||!tick())return fail(res,json,409,'fixture_unavailable');
      selectionId=makeId();
    }else if(url.pathname===PREFIX+'allow'){
      if(!['view_only','game_input'].includes(body.mode))return fail(res,json,400,'invalid_review_mode');
      if(!matches(policy.status().target)||!selectionId||selectionId!==body.selectionId)return fail(res,json,409,'select_fixture_first');
      selectionId=null; // consume before processing an explicit approval; Take Back invalidates pending requests
      stopClock(); // a new explicit owner approval replaces any earlier review
      if(!tick()){takeBack('fixture-observation-lost');return fail(res,json,409,'fixture_unavailable');}
      const offer=policy.allow({target,mode:body.mode,leaseMs:MAX_LEASE_MS});
      if(!offer||!policy.confirmReceiver(offer,receiverProof)||!policy.confirmGame(offer,gameProof)){
        takeBack('synthetic-ack-failed');return fail(res,json,409,'fixture_ack_unavailable');
      }
      // Synthetic heartbeat only, while an owner starts a rehearsal. It does
      // not represent a window/canvas frame, capture or native acknowledgement.
      timer=interval(()=>{if(!policy.status().grant||!tick())stopClock();},200);timer?.unref?.();
    }else if(url.pathname===PREFIX+'take-back'){
      takeBack('owner-take-back');
    }else{
      if(!['focus-lost','feed-lost','disconnected','protected-target'].includes(body.reason))
        return fail(res,json,400,'invalid_loss_fixture');
      takeBack('synthetic-'+body.reason);
      if(body.reason!=='feed-lost')policy.disconnect('synthetic-'+body.reason);
    }
    return json(res,200,snapshot());
  }
  return {route,stop};
}
