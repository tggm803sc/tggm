import http from 'node:http';
import { realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=await realpath(fileURLToPath(new URL('./web/',import.meta.url)));
const requested=Number(process.env.TGG_BREAKFAST_PORT||0);
if(!Number.isInteger(requested)||requested<0||requested>65535) throw Error('Invalid loopback port.');
const csp="default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; worker-src 'self' blob:; media-src 'self' data: blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.mp3':'audio/mpeg','.ogg':'audio/ogg','.glb':'model/gltf-binary'};
function reject(res,status){res.writeHead(status,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end();}
const server=http.createServer(async(req,res)=>{
  try{
    const addr=server.address();
    if(req.headers.host!=='127.0.0.1:'+addr.port)return reject(res,403);
    if(req.method!=='GET'&&req.method!=='HEAD')return reject(res,405);
    if(!req.url?.startsWith('/')||req.url.startsWith('//'))return reject(res,400);
    const uri=new URL(req.url,'http://127.0.0.1');
    if(uri.hostname!=='127.0.0.1') return reject(res,400);
    const route=decodeURIComponent(uri.pathname);
    if(route.includes('\\')||route.includes('\0')||route.includes(':'))return reject(res,400);
    const file=await realpath(resolve(root,'.'+(route==='/'?'/world.html':route)));
    const location=relative(root,file);
    if(!location||location==='..'||location.startsWith('..'+sep)||isAbsolute(location))return reject(res,403);
    const info=await stat(file);
    if(!info.isFile())return reject(res,404);
    res.writeHead(200,{
      'Content-Type':types[extname(file).toLowerCase()]||'application/octet-stream',
      'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff',
      'Content-Length':info.size,'Cache-Control':'no-store',
    });
    if(req.method==='HEAD')return res.end();
    const stream=createReadStream(file);
    stream.on('error',()=>res.destroy());
    stream.pipe(res);
  }catch{if(!res.headersSent)reject(res,404);else res.destroy();}
});
server.listen(requested,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/world.html';
  console.log('TGG Breakfast local preview: '+url);
  console.log('Open this address on this Windows computer. Close this window to stop it.');
});
