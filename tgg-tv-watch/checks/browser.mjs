import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname,isAbsolute,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const world = resolve(process.argv[2]);
const {chromium} = await import(pathToFileURL(join(world,'node_modules/playwright/index.mjs')));
const root=resolve('dist');
let marker=JSON.parse(await readFile(join(root,'watch.json'), 'utf8')), denyNext=false;
const digest=async extension=>createHash('sha256').update(await readFile(join(root,'clips/abcdef0.'+extension))).digest('hex');
const sha=await digest('mp4'), alternateSha256=await digest('webm');

const server=http.createServer(async (request,response)=>{
  try{
    const pathname=new URL(request.url,'http://127.0.0.1').pathname;
    if(pathname==='/watch.json'){
      response.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
      return response.end(JSON.stringify(marker));
    }
    if(denyNext && /^\/clips\/abcdef0\.(?:mp4|webm)$/.test(pathname)){
      response.writeHead(404);return response.end();
    }
    const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    const local=relative(root,file);
    if(local.startsWith('..'+sep)||isAbsolute(local)) throw Error('not found');
    const body=await readFile(file);
    const mime={'.html':'text/html','.mp4':'video/mp4','.webm':'video/webm','.jpg':'image/jpeg'}[extname(file)]||'application/octet-stream';
    response.writeHead(200,{'content-type':mime,'content-length':body.length});
    response.end(body);
  }catch{response.writeHead(404);response.end();}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
let browser;
try{
  browser=await chromium.launch({args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:960,height:540}});
  // Shorten the poll only inside the test. The shipped page still checks every 12 seconds.
  await page.addInitScript(()=>{
    const native=window.setInterval;
    window.setInterval=(fn,ms,...rest)=>native(fn,ms===12000?350:ms,...rest);
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.waitForFunction(()=>{const v=document.querySelector('video:not(.pending)'); return v?.videoWidth>0&&!v.paused;});
  assert.equal(await page.locator('iframe').count(),0);
  const playback=()=>page.locator('video:not(.pending)').evaluate(v=>({src:new URL(v.currentSrc).pathname,paused:v.paused}));
  const old=await playback();
  marker={id:'abcdef0',clip:'clips/abcdef0.mp4',ready:false,sha256:sha,alternate:'clips/abcdef0.webm',alternateSha256,updatedAt:'2026-12-13T20:10:00Z'};
  await page.getByText(/keeping this clip/).waitFor();
  assert.deepEqual(await playback(),old);
  denyNext=true; marker.ready=true;
  await page.waitForResponse(r=>/\/clips\/abcdef0\.(?:mp4|webm)$/.test(r.url())&&r.status()===404);
  await page.locator('video.pending').waitFor({state:'detached'});
  assert.deepEqual(await playback(),old);
  denyNext=false;
  await page.getByText(/Build abcdef0/).waitFor();
  const next=await playback();
  assert.match(next.src,/^\/clips\/abcdef0\.(?:mp4|webm)$/);
  assert.equal(next.paused,false);
  console.log('Signed-out Chromium played the first clip, retained it after a failed replacement, and switched after the new video started.');
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
