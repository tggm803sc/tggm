/** One same-user local Windows Input Lab request, not desktop or remote control.
 * No listener here: only a fixed local pipe client to a user-created fixture.
 * Pairing is owner-only, one-use, volatile; adapter requests cannot grant.
 */
import net from 'node:net';
import crypto from 'node:crypto';
export const LAB_SCOPE='input-lab:request',LAB_PROJECT='input-lab-fixture',LAB_ACTION='own-window-virtual-pad-sample';
export const LAB_ADAPTERS=Object.freeze(['tgg-astro','tgg-skydrive','tgg-codex']);
const PREFIX='/v1/input-lab-ipc/',SESSION=/^[a-f0-9]{32}$/,CAP=/^[a-f0-9]{64}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const match=(x,rx)=>typeof x==='string'&&rx.test(x);
const time=(x)=>Number.isSafeInteger(x)&&x>=0;
const local=a=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(a);
export const isInputLabIpcPath=p=>p==='/v1/input-lab-ipc'||p.startsWith(PREFIX);
export const inputLabPrincipal=p=>p?.kind==='adapter'&&p.scopes?.includes(LAB_SCOPE);
export function parsePairTicket(t,now=Date.now()){
 if(!exact(t,['schema','session','capability','issued_ms','expires_ms'])||t.schema!=='tgg.input-lab.ipc-pair.v1'||
    !match(t.session,SESSION)||!match(t.capability,CAP)||!time(t.issued_ms)||!time(t.expires_ms)||
    t.issued_ms>now||t.expires_ms<=now||t.expires_ms-t.issued_ms>60000)return null;
 return t;
}
export function verifyLabReceipt(r,q,now=Date.now()){
 const fields=['schema','session','request_id','requester_adapter_id','credential_id','action','issued_ms','expires_ms','allowed_ms','completed_ms','state','actions','value_match','pointer_target','render_pixel_changed'];
 return exact(r,fields)&&r.schema==='tgg.input-lab.ipc-receipt.v1'&&['session','request_id','requester_adapter_id','credential_id','action','issued_ms','expires_ms'].every(k=>r[k]===q[k])&&
  time(r.allowed_ms)&&time(r.completed_ms)&&r.allowed_ms>=q.issued_ms&&r.completed_ms>=r.allowed_ms&&r.completed_ms<q.expires_ms&&
  r.completed_ms-r.allowed_ms<30000&&r.completed_ms<=now&&r.state==='passed'&&r.actions===10&&r.value_match===true&&r.pointer_target===true&&r.render_pixel_changed===true;
}
export function pipeAddress(session){
 if(!match(session,SESSION))throw Error('invalid_fixed_lab_session');
 return '\\\\.\\pipe\\TGG.InputLab.VirtualPad.'+session;
}
export function sendLabPipe(request,{signal,platform=process.platform,connect=net.createConnection}={}){
 if(platform!=='win32')return Promise.reject(Error('local_windows_pipe_only'));
 const pipe=pipeAddress(request.session);
 return new Promise((resolve,reject)=>{
  let socket,done=false,buffer=Buffer.alloc(0);
  const finish=(error,result)=>{if(done)return;done=true;signal?.removeEventListener('abort',abort);socket?.destroy();error?reject(error):resolve(result);};
  const abort=()=>finish(Error('local_lab_revoked'));
  if(signal?.aborted)return abort();
  try{
   socket=connect({path:pipe});
   signal?.addEventListener('abort',abort,{once:true});
   socket.once('connect',()=>{if(!signal?.aborted)socket.write(JSON.stringify(request)+'\n');else abort();});
   socket.on('data',chunk=>{
    if(done)return;
    if(buffer.length+chunk.length>1900){finish(Error('local_lab_receipt_too_large'));return;}
    buffer=Buffer.concat([buffer,chunk]);
    const newline=buffer.indexOf(10);
    if(newline<0)return;
    if(newline!==buffer.length-1||buffer.subarray(0,newline).some(b=>b<32||b>126)){finish(Error('invalid_lab_receipt_frame'));return;}
    try{
     const raw=buffer.subarray(0,newline).toString('utf8');
     if(raw.includes('\\'))throw Error();
     const keys=[...raw.matchAll(/"([a-z_]+)"\s*:/g)].map(m=>m[1]);if(new Set(keys).size!==keys.length)throw Error();
     finish(null,JSON.parse(raw));
    }catch{finish(Error('invalid_lab_receipt_frame'));}
   });
   socket.once('error',()=>finish(Error('local_lab_pipe_unavailable')));
   socket.once('close',()=>finish(Error('local_lab_closed_without_receipt')));
  }catch{finish(Error('local_lab_pipe_unavailable'));}
 });
}
export function createInputLabIpc({enabled=false,host,port,listAdapters,listCredentials,platform=process.platform,transport=sendLabPipe,now=Date.now,mono=()=>performance.now()}={}){
 if(enabled&&(!['127.0.0.1','::1'].includes(host)||platform!=='win32'))throw Error('TGG_INPUT_LAB_IPC_requires_local_Windows_Connect');
 const hosts=new Set(['127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port]);
 let pair=null,active=null,last=null,pairing=false,timer=null;
 const seen=new Set(),audit=[];
 const event=(type,g)=>{audit.push({type,session:g?.session??null,requester_adapter_id:g?.adapter_id??null,at:new Date(now()).toISOString()});if(audit.length>24)audit.shift();};
 const owner=p=>p?.kind==='master';
 const bound=(p,g)=>inputLabPrincipal(p)&&p.scopes.length===1&&p.scopes[0]===LAB_SCOPE&&p.projects?.length===1&&p.projects[0]===LAB_PROJECT&&p.adapter_id===g.adapter_id&&p.credential_id===g.credential_id;
 const current=g=>!!g&&now()<g.expires_ms&&mono()<g.deadlineMono;
 const safe=g=>g?{session:g.session,adapter_id:g.adapter_id,credential_id:g.credential_id,expires_ms:g.expires_ms,state:g.state,action:LAB_ACTION}:null;
 function clearTimer(){if(timer){clearTimeout(timer);timer=null;}}
 function cancel(reason='taken_back'){
  const g=active||pair;if(!g)return;
  clearTimer();g.controller?.abort();
  g.state=reason;g.capability=null;last=safe(g);event(reason,g);pair=active=null;
 }
 function expire(){if(pair&&!current(pair)||active&&!current(active))cancel('expired');}
 async function credentialOkay(g){
  const c=(await listCredentials()).find(x=>x.id===g.credential_id);
  return !!c&&!c.revoked_at&&Date.parse(c.expires_at)>now()&&c.adapter_id===g.adapter_id&&c.scopes?.length===1&&c.scopes[0]===LAB_SCOPE&&c.projects?.length===1&&c.projects[0]===LAB_PROJECT;
 }
 const status=principal=>({ok:true,enabled:true,scope:LAB_SCOPE,project:LAB_PROJECT,action:LAB_ACTION,nativeOwnerAllowRequired:true,desktopControl:false,remoteTransport:false,
  session:safe(active||pair)||(owner(principal)||last&&bound(principal,last)?last:null),
  audit:owner(principal)?audit.slice():undefined});
 const fail=(json,res,code,error)=>json(res,code,{ok:false,error,nativeOwnerAllowRequired:true,desktopControl:false,remoteTransport:false});
 async function route(req,res,url,{principal,json,readJson}){
  if(!enabled)return fail(json,res,404,'input_lab_ipc_disabled');
  if(!local(req.socket.remoteAddress)||!hosts.has(req.headers.host)||url.search||
    req.headers.origin&&req.headers.origin!=='http://'+req.headers.host||req.headers['sec-fetch-site']==='cross-site')return fail(json,res,403,'input_lab_ipc_loopback_only');
  expire();const path=url.pathname;
  if(req.method==='GET'&&path===PREFIX+'status'){
   if(!owner(principal)&&(!inputLabPrincipal(principal)||(!pair&&!active&&!last)||!bound(principal,active||pair||last)))return fail(json,res,403,'input_lab_scope_forbidden');
   return json(res,200,status(principal));
  }
  if(req.method!=='POST'||![PREFIX+'pair',PREFIX+'request',PREFIX+'take-back'].includes(path))return fail(json,res,404,'input_lab_route_not_found');
  let body;try{body=await readJson(req,4096);}catch{return fail(json,res,400,'invalid_input_lab_request');}
  if(path===PREFIX+'take-back'){
   if(!owner(principal)||!exact(body,['session'])||!match(body.session,SESSION))return fail(json,res,403,'input_lab_owner_required');
   const g=active||pair;if(!g||g.session!==body.session)return fail(json,res,409,'input_lab_session_missing');
   cancel('taken_back');return json(res,200,status(principal));
  }
  if(path===PREFIX+'pair'){
   if(!owner(principal))return fail(json,res,403,'input_lab_owner_required');
   if(pair||active||pairing)return fail(json,res,409,'input_lab_pair_already_active');
   if(!exact(body,['ticket','adapter_id','credential_id'])||!LAB_ADAPTERS.includes(body.adapter_id)||!match(body.credential_id,UUID))return fail(json,res,400,'invalid_input_lab_pair');
   const t=parsePairTicket(body.ticket,now());if(!t||seen.has(t.session)||seen.size>=256)return fail(json,res,409,'input_lab_ticket_unavailable');
   pairing=true;
   try{
    const g={session:t.session,capability:t.capability,ticketIssued:t.issued_ms,expires_ms:t.expires_ms,deadlineMono:mono()+t.expires_ms-now(),adapter_id:body.adapter_id,credential_id:body.credential_id,state:'paired_view_only'};
    if(!await credentialOkay(g)||!(await listAdapters()).some(a=>a.adapter_id===g.adapter_id&&a.capabilities?.includes('input-lab.ipc.request')))return fail(json,res,403,'input_lab_requester_not_approved');
    if(!current(g))return fail(json,res,409,'input_lab_ticket_expired');
    seen.add(g.session);pair=g;last=null;event('paired_view_only',g);
    timer=setTimeout(()=>{if(pair===g||active===g)cancel('expired');},Math.max(1,g.expires_ms-now()));timer.unref?.();
    return json(res,201,status(principal));
   }catch{return fail(json,res,409,'input_lab_pair_held');}finally{pairing=false;}
  }
  const g=pair;
  if(!g||!current(g)||!bound(principal,g)||!exact(body,['session','action'])||body.session!==g.session||body.action!==LAB_ACTION)
   return fail(json,res,403,'input_lab_requester_or_scope_forbidden');
  // Consume synchronously before awaits. It can never be replayed or extended.
  pair=null;active=g;g.state='waiting_native_owner_allow';g.controller=new AbortController();event('request_accepted',g);
  const disconnect=()=>{if(!res.writableEnded&&active===g)cancel('requester_disconnected');};
  res.on?.('close',disconnect);
  try{
   if(!await credentialOkay(g)||active!==g||!current(g))throw Error();
   const request={schema:'tgg.input-lab.ipc-request.v1',session:g.session,capability:g.capability,request_id:crypto.randomBytes(16).toString('hex'),requester_adapter_id:g.adapter_id,credential_id:g.credential_id,action:LAB_ACTION,issued_ms:now(),expires_ms:g.expires_ms};
   g.capability=null;
   const receipt=await transport(request,{signal:g.controller.signal,platform});
   if(active!==g||!current(g)||!await credentialOkay(g)||!verifyLabReceipt(receipt,request,now()))throw Error();
   if(active!==g||!current(g))throw Error();
   clearTimer();g.state='verified_fixed_sample';last=safe(g);event('verified_fixed_sample',g);active=null;
   return json(res,200,{...status(principal),receipt});
  }catch{
   if(active===g)cancel('held_without_verified_receipt');
   if(!res.destroyed)return fail(json,res,409,'input_lab_native_receipt_unavailable');
  }finally{res.off?.('close',disconnect);}
 }
 return {route,cancelCredential:id=>{const g=active||pair;if(g?.credential_id===id)cancel('credential_revoked');},stop:()=>cancel('service_stopped')};
}
