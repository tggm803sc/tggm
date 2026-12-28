/** Local, isolated two-client recording acceptance. Uses a synthetic mic,
 * not an operator's microphone, phone, career, or deployed application. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCoopMiddleware } from '../server/lib/coop-rooms.mjs';
const world=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dependencyRoot=process.env.TGG_QA_NODE_MODULES||resolve(world,'node_modules');
const {chromium}=await import(process.env.TGG_QA_PLAYWRIGHT||'playwright');
const coOp=createCoopMiddleware();
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{background:#10181b;color:#eee;font-family:system-ui}</style>
<link rel="stylesheet" href="/src/world/game/coop-panel.css">
<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/","three/":"/vendor/three/"}}</script>
<div id="host"></div><script type="module">
import {mountCoopPanel} from '/src/world/game/coop-session.js';
const native=navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices);
window.tracks=[];window.micRequests=0;
if(native)navigator.mediaDevices.getUserMedia=async (...args)=>{window.micRequests++;const stream=await native(...args);window.tracks.push(...stream.getTracks());return stream};
window.pose={scene:'scene-venue-studio-808',x:0,y:0,z:0,heading:0,speed:0,onFoot:true};
window.dispose=mountCoopPanel(document.getElementById('host'),{coopPose:()=>window.pose,coopGuests(){}});
window.ready=true;
</script>`;
const server=createServer((req,res)=>{
  void coOp(req,res,async()=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html'}).end(html);return;}
    const vendor=url.pathname.startsWith('/vendor/');
    const root=vendor?resolve(dependencyRoot):world;
    const relative=vendor?url.pathname.slice(8):url.pathname.slice(1);
    const path=resolve(root,relative);
    if(!path.startsWith(root+sep)){res.writeHead(403).end();return;}
    try{const data=await readFile(path);const type={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'}[extname(path)];
      res.writeHead(200,{'content-type':type||'application/octet-stream'}).end(data);
    }catch{res.writeHead(404).end();}
  });
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,
    ...(process.env.TGG_QA_CHROMIUM?{executablePath:process.env.TGG_QA_CHROMIUM}:{}),
    args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const host=await browser.newContext({viewport:{width:1280,height:720},acceptDownloads:true});
  const guest=await browser.newContext({viewport:{width:412,height:892},isMobile:true,hasTouch:true,deviceScaleFactor:2,acceptDownloads:true});
  await guest.grantPermissions(['microphone'],{origin});
  const h=await host.newPage(),g=await guest.newPage(),errors=[];
  for(const p of [h,g])p.on('pageerror',e=>errors.push(String(e)));
  await Promise.all([h.goto(origin),g.goto(origin)]);
  await Promise.all([h.waitForFunction(()=>window.ready),g.waitForFunction(()=>window.ready)]);
  await h.locator('summary').click();await g.locator('summary').click();
  await h.locator('[data-room-alias]').fill('Engineer');await h.locator('[data-room-kind]').selectOption('recording');
  await h.locator('[data-action=create]').click();
  await h.waitForFunction(()=>document.querySelector('output').textContent.includes('In room'));
  const code=await h.locator('[data-room-code]').inputValue();assert.match(code,/^[a-f0-9]{32}$/);
  await g.locator('[data-room-alias]').fill('Vocalist');await g.locator('[data-room-code]').fill(code);
  await g.locator('[data-action=join]').click();
  await h.waitForFunction(()=>document.querySelector('[data-studio-status]').textContent.includes('2 in studio'));
  await g.waitForFunction(()=>document.querySelector('[data-studio-status]').textContent.includes('2 in studio'));
  assert.equal(await g.evaluate(()=>window.micRequests),0);
  assert.equal(await h.evaluate(()=>window.micRequests),0);
  await g.bringToFront();await g.locator('[data-studio-arm]').click();
  await g.waitForFunction(()=>document.querySelector('[data-studio-arm]').textContent==='Disarm microphone');
  await h.waitForFunction(()=>!document.querySelector('[data-studio-start]').disabled);
  await h.locator('[data-studio-start]').click();
  await g.bringToFront();
  await g.waitForFunction(()=>document.querySelector('[data-studio-countdown]').textContent.includes('microphone active'),null,{timeout:10000});
  await g.waitForTimeout(1800);
  await h.locator('[data-studio-finish]').click();
  await g.waitForFunction(()=>!document.querySelector('[data-studio-local]').hidden,null,{timeout:10000});
  assert.equal(await g.evaluate(()=>window.tracks.every(t=>t.readyState==='ended')),true);
  assert.equal(await h.locator('[data-studio-clips] li').count(),0,'no upload before owner consent');
  await g.locator('[data-studio-share]').click();
  await h.waitForFunction(()=>document.querySelector('[data-studio-clips] li')?.textContent.includes('Vocalist'),null,{timeout:10000});
  const d=h.waitForEvent('download');
  await h.locator('[data-studio-clips] button').filter({hasText:'Download'}).click();
  const download=await d, file=await download.path(), bytes=await readFile(file);
  assert.ok(bytes.length>1000,'nonempty encoded audio');
  assert.equal(await h.evaluate(()=>window.micRequests),0,'engineer never requested mic');
  await g.locator('[data-action=leave]').click();
  await h.waitForFunction(()=>document.querySelector('[data-studio-clips] li')===null);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,clients:2,host:'desktop Chromium',guest:'mobile touch emulation',
    syntheticMicrophone:true,downloadedBytes:bytes.length,ownerConsent:true,micReleased:true,errors}));
  await host.close();await guest.close();
}finally{await browser?.close();server.close();}
