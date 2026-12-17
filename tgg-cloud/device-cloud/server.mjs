import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {createPool} from './core.mjs';
const key=process.env.TGG_DEVICE_KEY;
if(!key||key.length<24)throw Error('Set TGG_DEVICE_KEY to a random secret of at least 24 characters');
const pool=createPool();
function authorized(req){const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+key);return a.length===b.length&&timingSafeEqual(a,b);}
async function body(req){let s='';for await(const c of req){s+=c;if(s.length>16384)throw Error('request too large');}return s?JSON.parse(s):{};}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json');
 const json=(code,v)=>{res.writeHead(code);res.end(JSON.stringify(v));};
 try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(req.method==='GET'&&path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src blob:");res.end(await readFile(new URL('./dashboard.html',import.meta.url)));return;}
 if(!authorized(req))return json(401,{error:'unauthorized'});
 if(req.method==='GET'&&path==='/v1/devices')return json(200,await pool.devices());
 if(req.method==='GET'&&path==='/v1/sessions')return json(200,pool.list());
 if(req.method==='POST'&&path==='/v1/sessions')return json(201,await pool.create(await body(req)));
 const m=path.match(/^\/v1\/sessions\/([a-f0-9-]+)(?:\/(screenshot|tap|open-url|back))?$/);
 if(m&&req.method==='DELETE'&&!m[2])return json(200,pool.release(m[1]));
 if(m&&req.method==='POST'&&m[2]){const out=await pool.act(m[1],m[2],await body(req));if(m[2]==='screenshot'){res.setHeader('Content-Type','image/png');res.end(out);return;}return json(200,{ok:true});}
 return json(404,{error:'not found'});
 }catch(e){return json(400,{error:e.message});}
});
server.requestTimeout=30000;server.listen(Number(process.env.PORT||8789),'127.0.0.1',()=>console.log('TGG Device Cloud: http://127.0.0.1:'+ (process.env.PORT||8789)));
