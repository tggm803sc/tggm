import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import {DriveError,openSkyDrive,ROOT} from './store.mjs';
const STATIC={
  '/skydrive/':['app.html','text/html; charset=utf-8'],
  '/skydrive/app.js':['app.js','text/javascript; charset=utf-8'],
  '/skydrive/app.css':['app.css','text/css; charset=utf-8'],
  '/skydrive/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],
  '/skydrive/service-worker.js':['service-worker.js','text/javascript; charset=utf-8'],
  '/skydrive/icon.svg':['icon.svg','image/svg+xml'],
};
const security={
  'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  'cross-origin-resource-policy':'same-origin','x-frame-options':'DENY',
  'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; media-src blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const json=(res,status,data,headers={})=>{
  res.writeHead(status,{...security,'content-type':'application/json; charset=utf-8',...headers});res.end(JSON.stringify(data));
};
const digest=s=>crypto.createHash('sha256').update(s).digest();
const stop=(status,code)=>{throw new DriveError(status,code);};
const localAddress=value=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(value);
const localHost=value=>['localhost','127.0.0.1','[::1]','::1'].includes(value);
export const isSkyDrivePath=pathname=>pathname==='/skydrive'||pathname.startsWith('/skydrive/')||pathname==='/v1/skydrive'||pathname.startsWith('/v1/skydrive/');
async function readJson(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))stop(415,'json_required');
  const parts=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)stop(413,'request_too_large');parts.push(chunk);}
  try{const obj=JSON.parse(Buffer.concat(parts));if(!obj||Array.isArray(obj)||typeof obj!=='object')stop(400,'invalid_json');return obj;}
  catch(e){if(e instanceof DriveError)throw e;stop(400,'invalid_json');}
}
const contentDisposition=name=>'attachment; filename="'+name.replace(/[^a-zA-Z0-9._-]/g,'_')+'"; filename*=UTF-8\'\''+encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export async function createSkyDrive({host,port,data,masterToken,password,maxFileBytes,quotaBytes}){
  if(!password)return async(req,res)=>json(res,404,{ok:false,error:'skydrive_disabled'});
  if(!localHost(host)||host==='localhost')throw new Error('TGG_SKYDRIVE_requires_explicit_loopback_host');
  // This is a separate owner unlock phrase, never the broad Connect master.
  if(!/^[\x21-\x7e](?:[\x20-\x7e]{14,254})[\x21-\x7e]$/.test(password)||password===masterToken)
    throw new Error('TGG_SKYDRIVE_PASSWORD_requires_distinct_16_to_256_ASCII_characters');
  const secret=digest(password);
  const drive=await openSkyDrive({directory:path.join(data,'skydrive'),maxFileBytes,quotaBytes});
  let failureWindow={time:0,count:0};
  const grants=new Map(); // ephemeral, hash-only read/search grants
  const prune=()=>{for(const [hash,g] of grants)if(g.expiresAt<=Date.now())grants.delete(hash);};
  const allowedHosts=new Set([String(host).includes(':')?'['+host.replace(/^\[|\]$/g,'')+']:'+port:host+':'+port,'127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port]);
  function guard(req){
    const h=req.headers.host;
    if(!localAddress(req.socket.remoteAddress)||!allowedHosts.has(h))stop(403,'loopback_only');
    if(req.headers.origin&&req.headers.origin!=='http://'+h)stop(403,'origin_forbidden');
    if(req.headers['sec-fetch-site']==='cross-site')stop(403,'origin_forbidden');
  }
  function authenticate(req){
    const now=Date.now();if(now-failureWindow.time>=60_000)failureWindow={time:now,count:0};
    if(failureWindow.count>=20)stop(429,'unlock_rate_limited');
    const supplied=String(req.headers.authorization??'');
    const candidate=supplied.startsWith('Bearer ')?supplied.slice(7):'';
    if(candidate&&crypto.timingSafeEqual(digest(candidate),secret))return {kind:'owner'};
    prune();
    const grant=candidate&&grants.get(digest(candidate).toString('hex'));
    if(grant)return {kind:'search',...grant};
    failureWindow.count++;stop(401,'skydrive_locked');
  }
  return async function handle(req,res,url){
    try{
      guard(req);
      if(req.method==='GET'&&url.pathname==='/skydrive'){
        res.writeHead(302,{...security,location:'/skydrive/'});return res.end();
      }
      if(req.method==='GET'&&Object.hasOwn(STATIC,url.pathname)){
        const [name,mime]=STATIC[url.pathname],bytes=await fs.readFile(new URL(name,import.meta.url));
        res.writeHead(200,{...security,'content-type':mime,'content-length':String(bytes.length)});return res.end(bytes);
      }
      const principal=authenticate(req);
      const agent=principal.kind==='search', folder=url.searchParams.get('folder')||(agent?principal.folder:ROOT);
      const scope=agent?principal.folder:ROOT;
      const trimPath=trail=>trail.slice(trail.findIndex(f=>f.id===scope));
      if(agent){
        if(req.method!=='GET'||!['/v1/skydrive/list','/v1/skydrive/search','/v1/skydrive/capabilities'].includes(url.pathname))stop(403,'agent_search_only');
        if(!drive.folderWithin(folder,scope))stop(403,'folder_scope_forbidden');
      }
      if(url.pathname==='/v1/skydrive/list'&&req.method==='GET'){
        const result=drive.list(folder);
        if(agent){delete result.usage;result.breadcrumbs=trimPath(result.breadcrumbs);if(folder===scope)result.folder.parent=null;}
        return json(res,200,{ok:true,...result});
      }
      if(url.pathname==='/v1/skydrive/search'&&req.method==='GET'){
        const result=drive.search(url.searchParams.get('q'),folder);
        if(agent)for(const row of [...result.folders,...result.files])row.path=trimPath(row.path);
        return json(res,200,{ok:true,...result});
      }
      if(agent&&url.pathname==='/v1/skydrive/capabilities')return json(res,200,{ok:true,scope:'managed_folder_only',folder:scope,
        expiresAt:new Date(principal.expiresAt).toISOString(),actions:['folder.list','filename.search'],excludes:['file.bytes','filesystem','write','share','delete']});
      if(url.pathname==='/v1/skydrive/agent-grants'&&req.method==='GET'){
        prune();return json(res,200,{ok:true,grants:[...grants.values()].map(g=>({...g,expiresAt:new Date(g.expiresAt).toISOString()}))});
      }
      if(url.pathname==='/v1/skydrive/agent-grants'&&req.method==='POST'){
        const body=await readJson(req),grantFolder=body.folder||ROOT,minutes=Number(body.minutes??15);
        drive.list(grantFolder);prune();
        if(!Number.isInteger(minutes)||minutes<1||minutes>30)stop(400,'invalid_grant_duration');
        if(grants.size>=10)stop(409,'agent_grant_limit');
        const token='tggsd_'+crypto.randomBytes(32).toString('base64url');
        const g={id:crypto.randomUUID(),folder:grantFolder,expiresAt:Date.now()+minutes*60_000};
        grants.set(digest(token).toString('hex'),g);
        return json(res,201,{ok:true,grant:{...g,expiresAt:new Date(g.expiresAt).toISOString()},token});
      }
      const grantMatch=url.pathname.match(/^\/v1\/skydrive\/agent-grants\/([a-f0-9-]{36})$/);
      if(grantMatch&&req.method==='DELETE'){
        for(const [hash,g] of grants)if(g.id===grantMatch[1]){grants.delete(hash);return json(res,200,{ok:true,revoked:g.id});}
        stop(404,'grant_not_found');
      }
      if(url.pathname==='/v1/skydrive/capabilities'&&req.method==='GET')return json(res,200,{ok:true,scope:'owner_managed_skydrive_only',
        actions:['folder.list','filename.search','folder.create','file.upload','file.rename','file.download','file.preview','file.versions','file.version.add'],
        excludes:['arbitrary_filesystem','desktop_control','public_sharing','delete','automatic_sync'],agentGrants:{actions:['folder.list','filename.search'],maximumMinutes:30,requiresOwnerConsent:true}});
      if(url.pathname==='/v1/skydrive/folders'&&req.method==='POST'){
        const body=await readJson(req);return json(res,201,{ok:true,folder:await drive.newFolder(body.parent||ROOT,body.name)});
      }
      if(url.pathname==='/v1/skydrive/files'&&req.method==='POST')return json(res,201,{ok:true,file:await drive.upload({parent:url.searchParams.get('folder')||ROOT,name:url.searchParams.get('name'),request:req})});
      const m=url.pathname.match(/^\/v1\/skydrive\/files\/([0-9a-f-]{36})(?:\/versions(?:\/([0-9a-f-]{36})\/(download|preview))?)?$/);
      if(m){
        const [,fileId,versionId,action]=m;
        if(req.method==='GET'&&versionId&&action){
          const {path:object,name,version}=await drive.content(fileId,versionId,action==='preview');
          const mime=action==='download'?'application/octet-stream':version.preview==='text'?'text/plain; charset=utf-8':version.preview;
          res.writeHead(200,{...security,'content-type':mime,'content-length':String(version.size),
            'content-disposition':contentDisposition(name),'x-tgg-sha256':version.sha256});
          await pipeline(createReadStream(object),res);return;
        }
        if(url.pathname.endsWith('/versions')&&req.method==='GET')return json(res,200,{ok:true,...drive.history(fileId)});
        if(url.pathname.endsWith('/versions')&&req.method==='POST')return json(res,201,{ok:true,file:await drive.upload({fileId,base:url.searchParams.get('base'),request:req})});
        if(!versionId&&req.method==='PATCH'&&!url.pathname.endsWith('/versions')){
          const body=await readJson(req);return json(res,200,{ok:true,file:await drive.rename(fileId,body.name,body.base)});
        }
      }
      return json(res,404,{ok:false,error:'skydrive_route_not_found'});
    }catch(error){
      if(res.headersSent){res.destroy();return;}
      if(error instanceof DriveError)return json(res,error.status,{ok:false,error:error.code},error.status===401?{'www-authenticate':'Bearer realm="TGG SkyDrive"'}:{});
      return json(res,500,{ok:false,error:'skydrive_operation_failed'});
    }
  };
}
