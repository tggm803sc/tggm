/** Isolated browser export acceptance; no borrowed footage or sound. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../film-studio');
const {chromium}=await import(process.env.TGG_QA_PLAYWRIGHT||'playwright');
const server=createServer(async(req,res)=>{try{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'studio-clips.html';if(!['studio-clips.html','studio-clips.css','studio-clips.js','studio-creator-tools.js'].includes(name))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'}).end(await readFile(resolve(root,name)));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.TGG_QA_CHROMIUM?{executablePath:process.env.TGG_QA_CHROMIUM}:{}),args:['--no-sandbox']});
 const reports=[];
 for(const mobile of [false,true]){
  const p=await browser.newPage({viewport:mobile?{width:412,height:892}:{width:1280,height:960},isMobile:mobile,hasTouch:mobile,acceptDownloads:true}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow');
  // Synthetic local color footage, deliberately silent.
  const bytes=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const x=c.getContext('2d'),s=c.captureStream(12),r=new MediaRecorder(s),chunks=[];const done=new Promise(resolve=>r.onstop=resolve);r.ondataavailable=e=>chunks.push(e.data);r.start();for(let i=0;i<12;i++){x.fillStyle=i%2?'#26785e':'#936547';x.fillRect(0,0,320,180);await new Promise(r=>setTimeout(r,80));}r.stop();await done;s.getTracks().forEach(t=>t.stop());return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));});
  const buffer=Buffer.from(bytes);assert.ok(buffer.length>0);
  for(const id of ['upper','lower'])await p.locator('#'+id).setInputFiles({name:id+'.webm',mimeType:'video/webm',buffer});
  await p.waitForFunction(()=>document.getElementById('status').textContent.includes('Both sources ready'));
  await p.locator('#duration').selectOption('5');
  await p.locator('#export').click();await p.locator('#download').waitFor({state:'visible',timeout:20000});
  const split=await p.evaluate(async()=>({bytes:(await(await fetch(document.getElementById('download').href)).blob()).size,w:document.querySelector('canvas').width,h:document.querySelector('canvas').height}));
  assert.ok(split.bytes>4000);assert.equal(split.w,540);assert.equal(split.h,960);
  const d=p.waitForEvent('download');await p.locator('#download').click();assert.ok((await readFile(await (await d).path())).length>4000);
  await p.locator('#story').click();await p.locator('#script').fill('Studio 808 opens. An artist records. The crew reviews.');await p.locator('#plan').click();
  assert.equal(await p.locator('.shot').count(),3);await p.locator('.shot textarea').first().fill('A new session begins.');
  await p.locator('#export').click();await p.locator('#download').waitFor({state:'visible',timeout:20000});
  const story=await p.evaluate(async()=>({bytes:(await(await fetch(document.getElementById('download').href)).blob()).size}));assert.ok(story.bytes>4000);
  assert.deepEqual(errors,[]);reports.push({profile:mobile?'Android-sized Chromium touch emulation':'Desktop Chromium',split,story,errors});await p.close();
 }
 console.log(JSON.stringify({ok:true,reports}));
}finally{await browser?.close();server.close();}
