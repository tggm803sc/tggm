/** Exact before/after excluded layout regression. No world writes after initial disposable fixture. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
const [baseEntry,nextEntry,out]=process.argv.slice(2);
const urls=[baseEntry,nextEntry].map(x=>new URL(x));
for(const u of urls){assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');assert.equal(u.searchParams.get('qa'),'family-house');}
await mkdir(out,{recursive:true});
const qa='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-changed-by-excluded-layout';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const profiles=[
 {id:'touch390',width:390,height:844,touch:true,display:'mobile',mode:'foot',ua:'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'},
 {id:'tv1080',width:1920,height:1080,touch:false,display:'tv',mode:'foot',ua:'Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/5.0 Chrome/108.0.0.0 TV Safari/537.36'},
 {id:'driving1280',width:1280,height:720,touch:false,display:'auto',mode:'vehicle'},
];
const report=[];
function fixture(spec){
 let s=skipMovingDay(createCareerSave({stage:'chester',vehicleId:'performance-sedan',profile:{id:'tgg-foot-hud-excluded-qa',name:'Chester HUD QA',careerId:'music-producer',cash:2600}}).save).save;
 s.world.entry={...s.world.entry,mode:'free-roam',missionId:null,stage:'chester',starterGaragePending:false};
 s.settings={...s.settings,sound:false,touchControls:spec.touch,reducedMotion:true,displayProfile:spec.display,profile:'mobile-low'};
 const driving=spec.mode==='vehicle',pose=driving?{x:19,y:0,z:11.95,heading:Math.PI/2}:{x:18,y:.12,z:17.97,heading:0};
 const saved=withWorldPosition(s,{version:1,sceneId:'scene-neighborhood',mode:spec.mode,player:pose,vehicle:driving?{...pose,id:'performance-sedan'}:null,seatId:driving?'driver':null});
 const m=new Map();assert.ok(writeSave(saved,{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}).ok);return m.get(SAVE_KEY);
}
async function inspect(spec,url,version){
 const errors=[],external=[];
 const context=await browser.newContext({viewport:{width:spec.width,height:spec.height},hasTouch:spec.touch,isMobile:spec.touch,serviceWorkers:'block',reducedMotion:'reduce',...(spec.ua?{userAgent:spec.ua}:{}),storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qa,value:fixture(spec)},{name:SAVE_KEY,value:sentinel}]}]}});
 try{
  await context.addInitScript(()=>{window.__TGG_GEO__=true;});
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return route.continue();external.push(u.origin);return route.abort();});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const button=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();await button.waitFor();
  if(spec.touch){const r=await button.boundingBox();await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);}else await button.click();
  await page.waitForFunction(mode=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-neighborhood'&&window.__TGG_WORLD__.session.debugPose().mode===mode&&window.__TGG_WORLD__.loading?.().finished,spec.mode);
  await page.waitForFunction(mode=>Boolean(document.querySelector(mode==='vehicle'?'.w-hud--road-corners':'.w-hud--chester-foot')),spec.mode);
  if(spec.touch)await page.waitForFunction(()=>!!document.querySelector('.w-hud--touch'));
  if(spec.display==='tv')await page.waitForFunction(()=>document.body.dataset.worldDisplay==='tv');
  // Read actual settled layout after the real resume toast naturally expires.
  await page.waitForFunction(()=>{const t=document.querySelector('.w-hud .w-toast');return !t||t.classList.contains('hidden')||getComputedStyle(t).display==='none'||t.hidden;});
  const snap=await page.evaluate(()=>{
   const hud=document.querySelector('.w-hud'),stack=hud.querySelector('.w-center-stack'),r=e=>{const q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height].map(n=>Math.round(n*100)/100);};
   const style=getComputedStyle(stack),visible=e=>!e.closest('[hidden]')&&!e.classList.contains('hidden')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length>0;
   const buttons=[...hud.querySelectorAll('.w-hud-buttons button')].filter(visible).map(e=>({label:e.getAttribute('aria-label'),rect:r(e)}));
   const touch=[...hud.querySelectorAll('.w-stick,.w-touch-btn')].filter(visible).map(e=>({className:e.className,rect:r(e)}));
   const corners=[...hud.querySelectorAll('.w-road-corner')].filter(visible).map(e=>({className:e.className,width:r(e)[2],x:r(e)[0]}));
   return {viewport:[innerWidth,innerHeight],display:document.body.dataset.worldDisplay,hud:hud.className,eligible:stack.matches('body:not([data-world-display="tv"]) #world-root .w-hud--chester-foot:not(.w-hud--touch):not(.w-hud--road-corners) > .w-center-stack'),stack:{display:style.display,bottom:style.bottom,right:style.right,width:style.width,transform:style.transform},buttons,touch,corners};
  });
  assert.equal(snap.eligible,false,'existing scope must exclude this actual profile');
  if(spec.touch){assert.ok(snap.hud.includes('w-hud--touch'));assert.ok(snap.touch.length>0);assert.equal(snap.stack.bottom,'142px');}
  if(spec.display==='tv'){assert.equal(snap.display,'tv');assert.equal(snap.stack.bottom,'15px');}
  if(spec.mode==='vehicle'){assert.ok(snap.hud.includes('w-hud--road-corners'));assert.equal(snap.stack.display,'none');assert.ok(snap.corners.length>=3);}
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await page.screenshot({path:out+'/'+spec.id+'-'+version+'.png'});
  return snap;
 }finally{await context.close();}
}
try{
 for(const spec of profiles){const baseline=await inspect(spec,urls[0],'baseline'),candidate=await inspect(spec,urls[1],'candidate');
  assert.deepEqual(candidate,baseline,'excluded actual layout changed '+spec.id);
  report.push({id:spec.id,baseline,candidate,unchanged:true});console.log('PASS EXCLUDED '+spec.id+' '+JSON.stringify(candidate));
 }
 await writeFile(out+'/excluded-receipt.json',JSON.stringify(report,null,2));
}finally{await browser.close();}
