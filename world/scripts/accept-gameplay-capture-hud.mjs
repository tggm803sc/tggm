/** Regression: the capture affordance must not resize the actual action rail,
 * intercept the central mission prompt or disappear off the viewport. */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const {chromium}=await import(process.env.TGG_QA_PLAYWRIGHT||'playwright');
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/src/world/game/coop-panel.css">
<link rel="stylesheet" href="/src/world/world.css">
<link rel="stylesheet" href="/src/world/visual-2027.css">
<link rel="stylesheet" href="/src/world/ui/tgg-theme.css">
<link rel="stylesheet" href="/src/world/ui/menu-2027.css">
<link rel="stylesheet" href="/src/world/ui/game-shell-2027.css">
<div id="world-root"><main class="w-game" style="position:fixed;inset:0"><div class="w-hud">
<div class="w-center-stack"><button class="w-prompt" aria-label="Interact"><span class="w-prompt-label">Deliver supplies at the Chester Main Street counter</span><span class="w-prompt-hint">E</span></button></div>
<div class="w-hud-buttons"><button class="w-round-btn w-driving-view-btn hidden">FULL VIEW</button><button class="w-round-btn" aria-label="Phone">☎</button><button class="w-round-btn" aria-label="Pause">⏸</button><details class="w-coop-panel"><summary>Private co-op</summary><div>Room controls</div></details></div>
</div><div id="host"><canvas></canvas></div></main></div>
<script type="module">import {mountGameplayCapture} from '/src/world/game/gameplay-capture.js';window.mount=()=>mountGameplayCapture(document.querySelector('.w-hud-buttons'),document.querySelector('#host'));window.interactions=0;document.querySelector('.w-prompt').onclick=()=>window.interactions++;</script>`;
const server=await createServer({configFile:false,root,server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{name:'tgg-hud-fixture',configureServer(s){s.middlewares.use('/qa-capture-hud',(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(html);});}}]});await server.listen();
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.TGG_QA_CHROMIUM?{executablePath:process.env.TGG_QA_CHROMIUM}:{}),args:['--no-sandbox']});
 const profiles=[['Chester regular',960,640,false],['desktop',1280,720,false],['Android portrait',412,892,true],['Android landscape',915,412,true],['TV',1920,1080,false],['No co-op',960,640,false],['Full driving view',960,640,false]];
 const results=[];
 for(const [name,width,height,touch] of profiles){
  const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/qa-capture-hud');await page.waitForFunction(()=>window.mount);
  if(touch)await page.locator('.w-hud').evaluate(e=>e.classList.add('w-hud--touch'));
  if(name==='No co-op')await page.locator('.w-coop-panel').evaluate(e=>e.remove());
  if(name==='Full driving view'){await page.locator('.w-game').evaluate(e=>e.classList.add('w-driving-view'));await page.locator('.w-driving-view-btn').evaluate(e=>e.classList.remove('hidden'));}
  if(name==='TV')await page.locator('body').evaluate(e=>e.dataset.worldDisplay='tv');
  const rail=page.locator('.w-hud-buttons'),phone=page.getByRole('button',{name:'Phone'}),pause=page.getByRole('button',{name:'Pause'}),prompt=page.getByRole('button',{name:'Interact'});
  const before=await Promise.all([rail.boundingBox(),name==='Full driving view'?Promise.resolve(null):phone.boundingBox(),pause.boundingBox()]);
  await page.evaluate(()=>window.dispose=window.mount());
  const after=await Promise.all([rail.boundingBox(),name==='Full driving view'?Promise.resolve(null):phone.boundingBox(),pause.boundingBox()]);
  assert.deepEqual(after,before,name+': capture changed action rail geometry');
  const summary=page.locator('.w-gameplay-capture > summary');
  const box=await summary.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,name+': capture outside viewport');
  if(touch)assert.ok(box.height>=44,name+': insufficient touch target');
  if(name!=='Full driving view'){await prompt.click({timeout:3000});assert.equal(await page.evaluate(()=>window.interactions),1,name+': interaction intercepted');await phone.click({timeout:3000});}await pause.click({timeout:3000});
  await summary.click({timeout:3000});
  const popup=page.locator('.w-gameplay-capture > div'),pop=await popup.boundingBox();assert.ok(pop&&pop.x>=0&&pop.y>=0&&pop.x+pop.width<=width&&pop.y+pop.height<=height,name+': popup outside viewport '+JSON.stringify(pop));
  await summary.click();await page.evaluate(()=>window.dispose());assert.equal(await page.locator('.w-gameplay-capture').count(),0);
  results.push({profile:name,railStable:true,promptClickable:name==='Full driving view'?'not applicable':true,phonePauseClickable:name==='Full driving view'?'pause only':true,captureReachable:true,popupInViewport:true});
  await page.close();
 }
 console.log(JSON.stringify({ok:true,results}));
}finally{await browser?.close();await server.close();}
