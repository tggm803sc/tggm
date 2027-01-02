
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
const port=Number(process.env.TGG_COL_QA_PORT||8796);assert(Number.isInteger(port)&&port>=1024&&port<=65535);
const origin='http://127.0.0.1:'+port, label=process.argv[2]||'first';
const out=new URL('../columbia-browser-evidence/',import.meta.url);
const evidence={passed:false,scope:'Actual production browser; seeded disposable positions; normal keyboard input drives transitions; accelerated same game tick; no position setters or scene entry hooks after seed.',steps:[],pageErrors:[],consoleErrors:[],httpErrors:[],requestFailures:[]};
function seeded(scene,x,z,heading){
 const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Columbia Route QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
 const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save,id='family-sedan';
 save.settings={...save.settings,sound:false,reducedMotion:true,profile:'mobile-low',displayProfile:'mobile'};
 save.world.hour=10;
 save.world.entry={...save.world.entry,stage:'corridor',vehicleId:id,starterGaragePending:false,movingDay:{...save.world.entry.movingDay,firstNightClosed:true}};
 save.world.garage={...save.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG QA',fuel:100,condition:100}]};
 const pose={x,z,heading};const staged=withWorldPosition(save,{version:1,sceneId:scene,mode:'vehicle',player:{...pose,y:0},vehicle:{...pose,id},seatId:'driver'});
 const mem=new Map();assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);return mem.get(SAVE_KEY);
}
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
let context;
const state=page=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {scene:s.debugState.sceneId,vehicle:s.debugDriveState(),position:s.debugPosition};});
const tick=async(page,n=30)=>page.evaluate(n=>{const s=window.__TGG_WORLD__.session;for(let i=0;i<n;i++)s.debugTick(1/60);return s.debugDriveState()},n);
async function boot(scene,x,z,heading){
 context=await browser.newContext({viewport:{width:1120,height:740},serviceWorkers:'block'});
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await context.addInitScript(({key,rec})=>{if(!localStorage.getItem(key))localStorage.setItem(key,rec);},{key:SAVE_KEY,rec:seeded(scene,x,z,heading)});
 const page=await context.newPage();page.setDefaultTimeout(30000);
 page.on('pageerror',x=>evidence.pageErrors.push(String(x)));
 page.on('console',m=>{if(m.type()==='error')evidence.consoleErrors.push(m.text())});
 page.on('response',x=>{if(x.status()>=400)evidence.httpErrors.push({url:x.url(),status:x.status()})});
 page.on('requestfailed',x=>evidence.requestFailures.push({url:x.url(),error:x.failure()?.errorText}));
 await page.goto(origin+'/world.html#debug',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.(),null,{timeout:45000});
 await page.locator('.w-loadscreen').waitFor({state:'hidden'});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity?.status!=='loading');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
 const start=await state(page);assert.equal(start.scene,scene);assert.ok(Math.hypot(start.vehicle.x-x,start.vehicle.z-z)<1.5,JSON.stringify(start));
 console.log('seed restored',JSON.stringify(start));return page;
}
async function driveGate(page,target,maxBatches=160){
 const start=await state(page);let prior=start.vehicle,travel=0;await page.keyboard.down('w');
 try{
  for(let i=0;i<maxBatches;i++){
   await tick(page,20);const a=await state(page);
   if(a.scene===target){
    assert.ok(a.vehicle.canDrive&&a.vehicle.seated,JSON.stringify(a));
    evidence.steps.push({name:'drive_gate',from:start.scene,to:target,measuredWithinSceneM:Math.round(travel*100)/100,arrival:a.vehicle});
    console.log('actual drive gate',JSON.stringify(evidence.steps.at(-1)));return a;
   }
   assert.equal(a.scene,start.scene,'unexpected road transition '+JSON.stringify(a));
   assert.ok(a.vehicle.canDrive,'driver lost '+JSON.stringify(a));
   travel+=Math.hypot(a.vehicle.x-prior.x,a.vehicle.z-prior.z);prior=a.vehicle;
   if(i%25===0)console.log('driving',target,i,JSON.stringify(a.vehicle));
  }
  throw Error('gate not reached '+target+' '+JSON.stringify(await state(page)));
 }finally{await page.keyboard.up('w')}
}
async function brake(page){await page.keyboard.down('Space');try{for(let i=0;i<60;i++){await tick(page,12);if(Math.abs((await state(page)).vehicle.speed)<.2)return}}finally{await page.keyboard.up('Space')}throw Error('brake failed')}
async function capture(page,name){await page.screenshot({path:new URL(label+'-'+name+'.png',out).pathname.replace(/^\/([A-Za-z]:)/,'$1')})}
try{
 let page=await boot('scene-corridor',28,96,Math.PI);
 await driveGate(page,'scene-i77-southern',75);
 await driveGate(page,'scene-corridor-columbia');
 await capture(page,'i77-south');
 await driveGate(page,'scene-columbia-arrival');
 await brake(page);
 const arrived=await state(page);assert.equal(arrived.scene,'scene-columbia-arrival');assert.ok(arrived.vehicle.z<75);
 await capture(page,'arrival');
 evidence.steps.push({name:'arrival_braked',pose:arrived});
 // Persist through the player's actual menu, then restore from that browser save.
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/Save career/i}).click();
 const before=await state(page);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.(),null,{timeout:45000});
 await page.locator('.w-loadscreen').waitFor({state:'hidden'});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
 const restored=await state(page);assert.equal(restored.scene,'scene-columbia-arrival');assert.ok(Math.hypot(restored.vehicle.x-before.vehicle.x,restored.vehicle.z-before.vehicle.z)<1.5,JSON.stringify({before,restored}));
 evidence.steps.push({name:'arrival_save_reload',restored:restored.vehicle});
 await context.close();context=null;
 // Independent northbound seeded checkpoint tests the real return crossings,
 // not a claimed continuous U-turn or a full hometown departure.
 page=await boot('scene-columbia-arrival',-4,10,0);
 await driveGate(page,'scene-corridor-columbia',80);
 await driveGate(page,'scene-i77-southern');
 await driveGate(page,'scene-corridor');
 await brake(page);evidence.steps.push({name:'returned_existing_corridor',pose:await state(page)});
 assert.deepEqual(evidence.pageErrors,[]);assert.deepEqual(evidence.consoleErrors,[]);assert.deepEqual(evidence.httpErrors,[]);assert.deepEqual(evidence.requestFailures,[]);
 evidence.passed=true;
}catch(e){evidence.failure=String(e);throw e}finally{await writeFile(new URL(label+'-receipt.json',out),JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));await context?.close();await browser.close()}
