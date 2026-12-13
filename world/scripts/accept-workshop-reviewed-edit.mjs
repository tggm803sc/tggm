/** Actual cross-repository local acceptance. Run from world/ after npm run build.
 * Requires a separate isolated AI Studio test checkout listening on literal
 * 127.0.0.1 and a pinned/local copy of the reviewed Builder transport module.
 * No production paths, credentials, private source bundles or external URLs.
 * Example: node scripts/accept-workshop-reviewed-edit.mjs --transport=/tmp/scene-review-transport.mjs
 * A test-only server token must be provided via TGG_SCENE_REVIEW_FIXTURE_TOKEN.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { checkGlb } from '../src/world/builder/gltf.js';
import { readFile } from 'node:fs/promises';
import { timingSafeEqual, randomBytes } from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const argv = process.argv.slice(2);
const options = Object.fromEntries(argv.map(flag => {
 if (!/^--(?:builder-port|studio-port|transport|screenshot)=.+/.test(flag)) throw new Error('Unsupported fixture argument');
 return flag.slice(2).split(/=(.*)/s).slice(0,2);
}));
const port=Number(options['builder-port'] || 4903), django=Number(options['studio-port'] || 4913);
if ([port,django].some(n=>!Number.isInteger(n)||n<1024||n>65535)||port===django) throw new Error('Require two distinct unprivileged loopback test ports.');
if (!options.transport || !path.isAbsolute(options.transport) || !process.env.TGG_SCENE_REVIEW_FIXTURE_TOKEN) {
 throw new Error('Provide an exact reviewed local transport module and an ephemeral test-only token for an already-running isolated Django fixture.');
}
const origin='http://127.0.0.1:'+port;
const operator=randomBytes(24).toString('hex');
const { createBuilderSceneTransport } = await import(pathToFileURL(options.transport).href);
const transport=createBuilderSceneTransport({builderOrigin:origin,aiStudioPort:django,aiStudioToken:process.env.TGG_SCENE_REVIEW_FIXTURE_TOKEN,
 authenticateBuilder:req=>{
   const value=String(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith('fixture_operator='))?.slice(17);
   return value?.length===operator.length&&timingSafeEqual(Buffer.from(value),Buffer.from(operator))
     ? {userId:'isolated-test-operator',scopes:['scene:review','scene:approve']} : null;
 }});
const srv=await preview({plugins:[{name:'real-tgg-review-local-fixture',configurePreviewServer(server){
 server.middlewares.use((req,res,next)=>{
   const pathname=new URL(req.url,origin).pathname;
   if (!['/builder-api/scene-review','/builder-api/scene-approval'].includes(pathname))return next();
   void transport(req,res,pathname);
 });
}}],preview:{host:'127.0.0.1',port,strictPort:true}});
const browserEnv = {...process.env};
delete browserEnv.TGG_SCENE_REVIEW_FIXTURE_TOKEN;
delete browserEnv.TGG_API_TOKEN;
const browser=await chromium.launch({env:browserEnv,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true});
await page.context().addCookies([{name:'fixture_operator',value:operator,url:origin,httpOnly:true,sameSite:'Strict'}]);
page.setDefaultTimeout(35000);
const btn=(name)=>page.getByRole('button',{name,exact:true});
const tab=(name)=>page.getByRole('tab',{name:new RegExp(name,'i')}).first();
const slider=(name)=>page.getByLabel(name,{exact:true});
const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tgg:builder:library:v1')));
const open=async()=>{await btn('3D Workshop').tap();await page.locator('.w-builder-viewport canvas').waitFor();};
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 const denied=await fetch(origin+'/builder-api/scene-review',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
 assert.equal(denied.status,401);
 await page.goto(origin+'/builder.html',{waitUntil:'domcontentloaded'});
 await open();await btn('Sphere').tap();
 await slider('Lift').fill('0.5');
 await tab('Library').tap();
 await btn('Save current scene').tap();
 const first=(await data()).assets[0];
 assert.equal(first.payload.transform.lift,0.5);
 await page.getByLabel('Proposed value').fill('0.83');
 const reviewing = page.waitForResponse(r=>new URL(r.url()).pathname==='/builder-api/scene-review');
 await btn('Request scene review').tap();
 const reviewResp = await reviewing;
 assert.equal(reviewResp.status(),200);
 let receipt=await reviewResp.json();
 await page.getByText(/Before: 0\.5 · After: 0\.83/).waitFor();
 assert.equal((await data()).assets[0].version,1);
 assert.equal((await data()).assets[0].payload.transform.lift,.5);
 if (options.screenshot) { await btn('Approve and apply locally').scrollIntoViewIfNeeded(); await page.screenshot({path:options.screenshot,timeout:15000}); }
 console.log('Live local Django: matching before/after and unchanged prior to explicit approval.');
 // Force only local browser persistence to fail; real server still grants one use.
 await page.evaluate(() => {
   const setItem = Storage.prototype.setItem;
   window.restoreWorkshopTestWrites = () => { Storage.prototype.setItem = setItem; delete window.restoreWorkshopTestWrites; };
   Storage.prototype.setItem = function(key,value) {
     if (key === 'tgg:builder:library:v1') throw new DOMException('Fixture write failure','QuotaExceededError');
     return setItem.call(this,key,value);
   };
 });
 const blockedApproval=page.waitForResponse(r=>new URL(r.url()).pathname==='/builder-api/scene-approval');
 await btn('Approve and apply locally').tap();
 assert.equal((await blockedApproval).status(),200);
 await page.getByText('Could not save to this browser. The previous library was kept.').waitFor();
 assert.deepEqual((await data()).assets,[first]);
 await page.evaluate(()=>window.restoreWorkshopTestWrites());
 const retryReview=page.waitForResponse(r=>new URL(r.url()).pathname==='/builder-api/scene-review');
 await btn('Request scene review').tap();
 const freshResponse=await retryReview;
 assert.equal(freshResponse.status(),200);
 receipt=await freshResponse.json();
 await page.getByText(/Before: 0\.5 · After: 0\.83/).waitFor();
 console.log('FAILED WRITE guard kept v1 unchanged and required a fresh review.');

 const approving=page.waitForResponse(r=>new URL(r.url()).pathname==='/builder-api/scene-approval');
 await btn('Approve and apply locally').tap();
 const response=await approving;
 assert.equal(response.status(),200);
 await page.getByText(/Approved change applied locally in v2/).waitFor();
 assert.match(await page.locator('.w-builder-field').filter({hasText:'Lift'}).innerText(),/0\.83/);
 const [second]=(await data()).assets;
 assert.equal(second.payload.transform.lift,0.83);
 assert.equal(second.versions[0].payload.transform.lift,.5);
 assert.equal(second.approvedForWorld,false);
 const repeat=await page.evaluate(async receipt=>{
   const {reviewId,assetId,expectedVersion,baseProjectionSha256,candidateProjectionSha256}=receipt;
   return (await fetch('/builder-api/scene-approval',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({reviewId,assetId,expectedVersion,baseProjectionSha256,candidateProjectionSha256,confirmed:true})})).status;
 },receipt);
 assert.equal(repeat,409);
 await tab('Export').tap();
 const downloading=page.waitForEvent('download');
 await btn('Export GLB').tap();
 const glb=await readFile(await (await downloading).path());
 const check=checkGlb(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength));
 assert.ok(check.ok);assert.equal(check.counts.meshes,1);assert.ok(check.json.nodes.some(n=>Math.abs((n.translation?.[1]??n.matrix?.[13]??0)-.83)<1e-6));
 await tab('Library').tap();
 await btn('Undo applied review').tap();
 await page.getByText(/Previous scene restored as v3/).waitFor();
 assert.equal((await data()).assets[0].payload.transform.lift,0.5);
 assert.equal((await data()).assets[0].versions[0].payload.transform.lift,0.83);
 await page.reload({waitUntil:'domcontentloaded'});
 await open();await tab('Library').tap();
 await btn('Open in Workshop').tap();
 assert.equal(await slider('Lift').inputValue(),'0.5');
 assert.deepEqual(errors,[]);
 console.log('PASS authenticated same-origin review, unchanged before explicit click, applied v2 only once, retained v1, GLB '+glb.byteLength+' B, undo to v3 and reload/reopen, no JS errors');
}finally{await browser.close();srv.httpServer.close()}
