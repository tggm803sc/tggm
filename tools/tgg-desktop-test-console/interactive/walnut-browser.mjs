// Timed Walnut Crossing browser check from a disposable INITIAL checkpoint.
// No direct save writes after context creation, no teleport or simulated clock.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {validatePreview} from './server.mjs';
import {permittedRequest} from './preview-worker.mjs';

const [world,input,out]=process.argv.slice(2);
const base=validatePreview(input),url=new URL(base);url.searchParams.set('qa','family-house');
const imp=path=>import(pathToFileURL(join(world,path)).href);
const {loadStudioBrowser,describeStudioBrowser}=await imp('tools/tgg-browser/src/studio-runtime.mjs');
const {chromium,launchOptions,diagnostic}=await loadStudioBrowser();
const {createCareerSave,SAVE_KEY,writeSave}=await imp('src/world/save.js');
const {withWorldPosition}=await imp('src/world/world-position.js');
const {WALNUT_CROSSING:C}=await imp('src/world/game/chester-walnut-railroad.js');
const seed=createCareerSave({profile:{id:'walnut-console-qa',name:'Walnut QA',cash:950,careerId:'producer'}}).save;
const career={...seed,settings:{...seed.settings,displayProfile:'mobile',profile:'mobile-low',reducedMotion:true,sound:false},
 world:{...seed.world,entry:{...seed.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const memory=new Map(),qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-untouched-by-walnut-console';
assert.notEqual(SAVE_KEY,qaKey);
assert.ok(writeSave(withWorldPosition(career,{version:1,sceneId:'scene-neighborhood',mode:'foot',
 player:{x:C.x-1.3,z:C.z-12,y:.06,heading:0},vehicle:null,seatId:null}),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({...launchOptions,args:['--disable-dev-shm-usage']});
console.log('TGG browser receipt: '+JSON.stringify(describeStudioBrowser(diagnostic,browser)));
const observations=[],errors=[];
try{
 const context=await browser.newContext({viewport:{width:880,height:590},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.route('**/*',r=>permittedRequest(r.request().url(),url.href,r.request().isNavigationRequest())?r.continue():r.abort('blockedbyclient'));
 if(typeof context.routeWebSocket!=='function')throw Error('WebSocket isolation support required');
 await context.routeWebSocket('**/*',ws=>ws.close());
 const page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugWalnutRailroad?.());
 await page.locator('.w-loadscreen').waitFor({state:'hidden'});
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.skipCinematic?.();s.applyProfile('mobile-low');});
 const pose=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 assert.equal(pose.scene,'scene-neighborhood');
 assert.ok(Math.hypot(pose.player.x-C.x,pose.player.z-C.z)<20,'not at the disposable Walnut approach');
 const measure=()=>page.evaluate(({x,z,gateOffset})=>{const s=window.__TGG_WORLD__.session;return {
  state:s.debugWalnutRailroad(),gate:s.debugPointBlocked(x,z-gateOffset)?.tag??null,track:s.debugPointBlocked(x,z)?.tag??null
 };},{x:C.x,z:C.z,gateOffset:C.gateOffset});
 async function waitStage(stage){
  await page.waitForFunction(stage=>window.__TGG_WORLD__?.session?.debugWalnutRailroad?.()?.stage===stage,stage,{timeout:150000,polling:100});
  const m=await measure();assert.equal(m.state.stage,stage);
  return m;
 }
 async function capture(label,expected,m){
  const filename='walnut-'+label+'.png';await page.screenshot({path:join(out,filename),timeout:10000});
  const after=await measure();assert.equal(after.state.stage,expected,'screenshot did not remain within the expected phase');
  observations.push({label,at:new Date().toISOString(),phase:expected,before:m,after,filename});
 }
 // Wait for the real warning cycle and capture actual transition frames.
 const warning=await waitStage('warning');assert.ok([0,1].includes(warning.state.lamp));assert.equal(warning.state.blocked,false);
 await capture('warning','warning',warning);
 await page.waitForFunction(({x,z,gateOffset})=>{const s=window.__TGG_WORLD__?.session;const phase=s?.debugWalnutRailroad?.();return phase?.stage==='freight'&&phase.blocked&&s.debugPointBlocked(x,z-gateOffset)?.tag==='walnut-closed-crossing-gate';},{x:C.x,z:C.z,gateOffset:C.gateOffset},{timeout:150000,polling:100});
 const closed=await measure();assert.equal(closed.gate,'walnut-closed-crossing-gate');await capture('closed','freight',closed);
 await page.waitForFunction(({x,z})=>{const s=window.__TGG_WORLD__?.session;return s?.debugWalnutRailroad?.()?.stage==='freight'&&s.debugPointBlocked(x,z)?.tag==='walnut-moving-freight';},{x:C.x,z:C.z},{timeout:150000,polling:100});
 const freight=await measure();assert.equal(freight.track,'walnut-moving-freight');await capture('freight','freight',freight);
 const open=await waitStage('open');assert.equal(open.state.blocked,false);assert.notEqual(open.gate,'walnut-closed-crossing-gate');assert.notEqual(open.track,'walnut-moving-freight');
 await capture('open','open',open);
 assert.deepEqual(errors,[]);assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 await writeFile(join(out,'walnut-receipt.json'),JSON.stringify({version:1,passed:true,scope:'staged disposable approach; natural game clock, no teleport or drive-through',observations,regularSlotUntouched:true},null,2));
 console.log('PASS Walnut crossing: natural warning, closed barrier, solid freight, reopened crossing; isolated regular-slot sentinel unchanged.');
}finally{await browser.close();}
