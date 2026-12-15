// Optional private, already-authenticated game-input relay. No network bind,
// filesystem, shell, remote device access, logging or ambient identity parsing.
import { createHash,randomBytes } from 'node:crypto';
const PREFIX='/__tgg/controller/';
const ROUTES=new Set(['start','join','input','poll','stop','telemetry','view']);
const DIRECTIONS=new Set(['north','south','west','east','neutral']);
const VEHICLE_DIRECTIONS=new Set([...DIRECTIONS,'northwest','northeast']);
const VEHICLE_VIEW_MS=1500;
const VEHICLE_FIELDS=['pairId','x','z','heading','speed'];
const vehicleFrame=body=>exact(body,VEHICLE_FIELDS)
  && [body.x,body.z,body.heading,body.speed].every(Number.isFinite)
  && Math.abs(body.x)<=100000 && Math.abs(body.z)<=100000
  && body.heading>=0 && body.heading<360 && Math.abs(body.speed)<=120;
const freshVehicle=(pair,time)=>!!pair.telemetry && pair.telemetry.at+VEHICLE_VIEW_MS>time;
const idleSample=()=>({direction:'neutral',at:0});
const CODE=/^[a-f0-9]{20}$/;
const PAIR=/^[a-f0-9]{32}$/;
const CODE_MS=60000, SESSION_MS=600000, SAMPLE_MS=350, MAX_PAIRS=16, MAX_IDENTITIES=128;

const hash=code=>createHash('sha256').update(code).digest('hex');
const exact=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(name=>Object.hasOwn(v,name));
const typed=(value,regex)=>typeof value==='string'&&regex.test(value);
const identity=value=>typeof value==='string'&&value.length>0&&value.length<=200&&!/[\x00-\x1f\x7f]/.test(value);
function json(res,status,body){
  const data=JSON.stringify(body);
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff','content-length':Buffer.byteLength(data),connection:'close'});
  res.end(data);
}
function readBody(req){
  const limit=1024;
  if(req.headers['content-length']!==undefined&&(!/^\d+$/.test(req.headers['content-length'])||Number(req.headers['content-length'])>limit)){
    req.resume();return Promise.reject(Error('body'));
  }
  return new Promise((resolve,reject)=>{
    let chunks=[],n=0;
    const finish=(error,value)=>{
      clearTimeout(timer);
      req.off('data',read);req.off('end',done);req.off('error',fail);req.off('aborted',fail);
      if(error){req.resume();reject(error);}else resolve(value);
    };
    const read=chunk=>{n+=chunk.length;if(n>limit){chunks=[];finish(Error('body'));}else chunks.push(chunk);};
    const done=()=>{try{finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{finish(Error('body'));}};
    const fail=()=>finish(Error('body'));
    const timer=setTimeout(fail,2500);
    req.on('data',read);req.once('end',done);req.once('error',fail);req.once('aborted',fail);
  });
}

export function createPrivateControllerRelay({appOrigin,authenticate,now=Date.now}={}){
  let origin=null;
  try{const url=new URL(appOrigin);if(url.origin===appOrigin&&
    ((url.protocol==='http:'&&url.hostname==='127.0.0.1')||
      (url.protocol==='https:'&&url.hostname.endsWith('.ts.net'))))origin=url.origin;}catch{}
  const configured=origin&&typeof authenticate==='function';
  const host=origin?new URL(origin).host:null;
  const pairs=new Map(), limits=new Map();
  function sweep(time){
    for(const [id,p] of pairs)if((p.pad?p.endAt:p.codeAt)<=time)pairs.delete(id);
    for(const [key,b] of limits)if(b.ends<=time)limits.delete(key);
  }
  function within(id,time,window,maximum){
    const rate=limits.get(id);
    if(rate&&rate.ends>time){rate.count++;return rate.count<=maximum;}
    if(limits.size>=MAX_IDENTITIES)return false;
    limits.set(id,{ends:time+window,count:1});return true;
  }
  async function actor(req,scope){
    const signal=AbortSignal.timeout(1500);
    let listener;
    try{
      const v=await Promise.race([
        authenticate(req,{signal,scope}),
        new Promise((_,reject)=>{listener=()=>reject(Error('auth'));signal.addEventListener('abort',listener,{once:true});}),
      ]);
      if(signal.aborted||v?.privateIngress!==true||v.active!==true||v.revoked!==false||
        !identity(v.subject)||!identity(v.sessionId)||!Number.isSafeInteger(v.expiresAt)||v.expiresAt<=now()||
        !Array.isArray(v.scopes)||!v.scopes.includes(scope))return null;
      return v;
    }finally{if(listener)signal.removeEventListener('abort',listener);}
  }
  return async function handle(req,res,pathname){
    if(!pathname.startsWith(PREFIX))return false;
    const op=pathname.slice(PREFIX.length);
    const out=(status,value)=>{json(res,status,value);return true;};
    const err=(status,error)=>out(status,{ok:false,error});
    if(!ROUTES.has(op)||!configured)return err(404,'controller_unavailable');
    if(req.method!=='POST')return err(405,'controller_method');
    if(req.url!==pathname||req.headers.host!==host||req.headers.origin!==origin||req.headers['tailscale-funnel-request']!==undefined||
      (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return err(403,'controller_origin');
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return err(415,'controller_json');
    const isPad=op==='join'||op==='input'||op==='view';
    let principal;
    try{principal=await actor(req,isPad?'controller:pad':'controller:host');}
    catch{return err(503,'controller_identity_unavailable');}
    if(!principal)return err(401,'controller_identity_required');
    let body;
    try{body=await readBody(req);}catch{return err(400,'controller_invalid_body');}
    const time=now();sweep(time);
    if(op==='start'){
      const vehicle=exact(body,['mode'])&&body.mode==='vehicle';
      if(!exact(body,[])&&!vehicle)return err(400,'controller_invalid_body');
      if(!within('start\u0000'+principal.subject,time,60000,3))return err(429,'controller_rate');
      if(pairs.size>=MAX_PAIRS)return err(429,'controller_capacity');
      // Only one live pair per host login. Never reissue an existing code.
      if([...pairs.values()].some(p=>p.subject===principal.subject&&p.host===principal.sessionId))return err(409,'controller_pair_exists');
      const id=randomBytes(16).toString('hex'),code=randomBytes(10).toString('hex');
      const codeAt=Math.min(time+CODE_MS,principal.expiresAt);
      pairs.set(id,{subject:principal.subject,host:principal.sessionId,hostAt:principal.expiresAt,code:hash(code),codeAt,pad:null,vehicle,telemetry:null});
      return out(200,{ok:true,pairId:id,code,expiresAt:codeAt});
    }
    if(op==='join'){
      if(!within('join\u0000'+principal.subject,time,60000,6))return err(429,'controller_rate');
      if(!exact(body,['code'])||!typed(body.code,CODE))return err(400,'controller_invalid_body');
      const wanted=hash(body.code);
      const allowed=[...pairs].find(([,p])=>p.code===wanted&&p.subject===principal.subject&&p.host!==principal.sessionId);
      if(!allowed)return err(409,'controller_pair_denied');
      const [id,p]=allowed;
      p.code=null;p.pad=principal.sessionId;p.endAt=Math.min(time+SESSION_MS,p.hostAt,principal.expiresAt);
      p.seq=0;p.sample={direction:'neutral',at:0};p.pulse=false;
      return out(200,{ok:true,pairId:id,expiresAt:p.endAt,...(p.vehicle?{mode:'vehicle'}:{})});
    }
    if(!typed(body?.pairId,PAIR))return err(400,'controller_invalid_body');
    const p=pairs.get(body.pairId);
    if(!p||p.subject!==principal.subject||(isPad?p.pad!==principal.sessionId:p.host!==principal.sessionId)){
      return err(409,'controller_pair_denied');
    }
    if(op==='stop'){
      if(!exact(body,['pairId']))return err(400,'controller_invalid_body');
      pairs.delete(body.pairId);return out(200,{ok:true,status:'revoked'});
    }
    if(op==='telemetry'){
      if(!p.vehicle||!p.pad)return err(409,'controller_pair_denied');
      if(!vehicleFrame(body))return err(400,'controller_invalid_body');
      if(!within('vehicle-feed\u0000'+principal.sessionId,time,1000,6))return err(429,'controller_rate');
      // A returning game feed never replays throttle or an interact pulse.
      if(!freshVehicle(p,time)){p.sample=idleSample();p.pulse=false;}
      const round=value=>Math.round(value*10)/10;
      p.telemetry={at:time,vehicle:{x:round(body.x),z:round(body.z),heading:Math.round(body.heading)%360,speed:round(body.speed)}};
      return out(200,{ok:true});
    }
    if(op==='view'){
      if(!p.vehicle||!exact(body,['pairId']))return err(400,'controller_invalid_body');
      if(!within('vehicle-view\u0000'+principal.sessionId,time,1000,10))return err(429,'controller_rate');
      const fresh=freshVehicle(p,time);
      return out(200,{ok:true,fresh,vehicle:fresh?p.telemetry.vehicle:null});
    }
    if(op==='poll'){
      if(!exact(body,['pairId']))return err(400,'controller_invalid_body');
      if(!within('poll\u0000'+principal.sessionId,time,1000,18))return err(429,'controller_rate');
      if(!p.pad)return out(200,{ok:true,paired:false,direction:'neutral',interact:false});
      const fresh=p.sample.at+SAMPLE_MS>time&&(!p.vehicle||freshVehicle(p,time));
      const sample={ok:true,paired:true,direction:fresh?p.sample.direction:'neutral',interact:fresh&&p.pulse};
      p.pulse=false;return out(200,sample);
    }
    if(!exact(body,['pairId','seq','direction','interact'])||!Number.isSafeInteger(body.seq)||body.seq<1||
      !(p.vehicle?VEHICLE_DIRECTIONS:DIRECTIONS).has(body.direction)||typeof body.interact!=='boolean'||(p.vehicle&&body.interact))return err(400,'controller_invalid_input');
    if(!within('input\u0000'+principal.sessionId,time,1000,18))return err(429,'controller_rate');
    if(body.seq<=p.seq)return err(409,'controller_replay');
    if(p.vehicle&&!freshVehicle(p,time)){p.sample=idleSample();p.pulse=false;return err(409,'controller_vehicle_view_stale');}
    p.seq=body.seq;
    if(p.sample.at+SAMPLE_MS<=time)p.pulse=false;
    p.sample={direction:body.direction,at:time};p.pulse=p.pulse||body.interact;
    return out(200,{ok:true,accepted:true});
  };
}
