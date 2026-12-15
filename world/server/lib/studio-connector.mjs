import { createHash, randomBytes } from 'node:crypto';

const CLAIM='/__tgg/connector/claim';
const COOKIE='tgg_studio_room';
const VALUE=/^[a-f0-9]{32}$/;
const IDLE_INVITE_MS=120000;
const SESSION_MS=15*60*1000;
const digest=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(16).toString('hex');
const privatePeer=req=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress);

// One disposable room per connector. The operator calls issuePair() locally.
// No web route can issue codes, create a user, or grant admin/desktop rights.
export function createStudioConnector({origin,now=Date.now}={}){
  const url=new URL(origin);
  const secure=url.protocol==='https:'&&url.hostname.endsWith('.ts.net');
  if(url.origin!==origin||(!secure&&!(url.protocol==='http:'&&url.hostname==='127.0.0.1')))
    throw TypeError('Studio connector needs an exact private game origin');
  let room=null;
  const isPrivate=req=>privatePeer(req)&&req.headers.host===url.host&&req.headers.origin===origin
    &&req.headers['tailscale-funnel-request']===undefined&&req.headers['sec-fetch-site']==='same-origin';

  function issuePair(){
    const host=random(),pad=random(),issuedAt=now();
    room={subject:random(),expiresAt:issuedAt+SESSION_MS,inviteEnd:issuedAt+IDLE_INVITE_MS,
      claims:0,invites:new Map([[digest(host),'host'],[digest(pad),'pad']]),sessions:new Map()};
    return {host,pad,inviteExpiresAt:room.inviteEnd,sessionExpiresAt:room.expiresAt};
  }
  function revoke(){room=null;}
  function authenticate(req,{scope}={}){
    if(!isPrivate(req)||!room||now()>=room.expiresAt)return null;
    const cookies=String(req.headers.cookie||'').split(';').map(x=>x.trim());
    const matches=cookies.filter(x=>x.startsWith(COOKIE+'='));
    const key=matches.length===1?matches[0].slice(COOKIE.length+1):null;
    if(!key||!VALUE.test(key))return null;
    const actor=room.sessions.get(digest(key));
    if(!actor||actor.scope!==scope)return null;
    return {privateIngress:true,active:true,revoked:false,subject:room.subject,sessionId:actor.id,
      expiresAt:room.expiresAt,scopes:[actor.scope]};
  }
  function reply(res,status,payload,headers={}){
    const data=JSON.stringify(payload);
    res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
      'x-content-type-options':'nosniff','content-length':Buffer.byteLength(data),...headers});
    res.end(data);
  }
  async function claim(req,res){
    if(req.url!==CLAIM||!isPrivate(req)){reply(res,403,{ok:false});return;}
    if(req.method!=='POST'){reply(res,405,{ok:false});return;}
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')){
      reply(res,415,{ok:false});return;
    }
    const target=room;
    if(!target||now()>=target.inviteEnd){reply(res,409,{ok:false});return;}
    if(++target.claims>32){reply(res,429,{ok:false});return;}
    // Reject chunked/unbounded input before accepting this deliberately tiny form.
    const length=req.headers['content-length'];
    if(typeof length!=='string'||!/^\d{1,3}$/.test(length)||Number(length)>128){
      reply(res,400,{ok:false},{connection:'close'});return;
    }
    const chunks=[];
    let bytes=0;
    try{
      for await(const part of req){
        bytes+=part.length;if(bytes>128){reply(res,400,{ok:false},{connection:'close'});return;}
        chunks.push(part);
      }
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(room!==target||now()>=target.inviteEnd||!body||typeof body.code!=='string'||
        Object.keys(body).length!==2||!['host','pad'].includes(body.role)||!VALUE.test(body.code)){reply(res,400,{ok:false});return;}
      const key=digest(body.code),role=target.invites.get(key);
      if(!role||role!==body.role){reply(res,409,{ok:false});return;}
      target.invites.delete(key);
      const session=random();
      target.sessions.set(digest(session),{id:random(),scope:'controller:'+role});
      const age=Math.floor((target.expiresAt-now())/1000);
      reply(res,200,{ok:true,role},{'set-cookie':COOKIE+'='+session+
        '; Path=/__tgg/controller/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'')});
    }catch{if(!res.headersSent)reply(res,400,{ok:false},{connection:'close'});}
  }
  return Object.freeze({origin,issuePair,authenticate,claim,revoke});
}
