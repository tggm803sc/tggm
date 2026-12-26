#!/usr/bin/env node
// Disposable physical venue entry and reverse-direction walk-out using normal keyboard inputs.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {enterFreeRoam} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {VENUES} from '../src/world/venues.js';
import {loopbackPage} from './lib/playtest-matrix.mjs';
import {SWIFTSHADER_ARGS} from './lib/playtest-execution.mjs';

const [base,out] = process.argv.slice(2);
const url=loopbackPage(base);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[...SWIFTSHADER_ARGS]});
const receipts=[];
const ordinary='ordinary-save-sentinel-venue-return';
const pose=page=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session;const observed=s.debugScene();return {scene:observed.sceneId,venue:observed.venue,player:s.debugPose().player,cash:w.save.profile.cash,garage:w.save.world.garage,entry:w.save.world.entry};});
const nearest=(p,mark)=>Math.hypot(p.x-mark.x,p.z-mark.z);
try {
 for(const id of ['east-lofts','east-tower','west-annex']){
  const venue=VENUES.find(v=>v.id===id);assert.equal(venue.npc,null);
  const spot={x:venue.entrance.x,z:venue.entrance.z+2.2,y:0,heading:Math.PI};
  const created=createCareerSave({stage:'city',profile:{id:'venue-door-qa-'+id,name:'Jordan',careerId:'music-producer',cash:2600}});assert.ok(created.ok);
  let save=enterFreeRoam(created.save);
  save={...save,world:{...save.world,day:3,hour:12,timeOfDay:'day'},settings:{...save.settings,sound:false,reducedMotion:true,displayProfile:'mobile-low',touchControls:false}};
  save=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',player:spot,vehicle:null,seatId:null});
  const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
  const context=await browser.newContext({viewport:{width:960,height:640},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:ordinary}]}]}});
  try {
   const external=[],errors=[];
   await context.addInitScript(()=>{window.__TGG_GEO__=false;});
   await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===url.origin||['blob:','data:'].includes(u.protocol))return route.continue();external.push(u.origin);return route.abort();});
   await context.routeWebSocket('**/*',socket=>socket.close());
   const page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
   await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugScene()?.sceneId==='scene-district');
   const before=await pose(page);
   assert.ok(nearest(before.player,spot)<0.6,'initial disposable Continue starts outside canonical entrance');
   const shots=[];
   const shot=async label=>{const bytes=await page.screenshot({animations:'disabled',timeout:60000});await writeFile(join(out,id+'-'+label+'.png'),bytes);shots.push({label,sha256:createHash('sha256').update(bytes).digest('hex')});};
   await shot('outside');
   await page.keyboard.press('e');
   await page.waitForFunction(venueId=>window.__TGG_WORLD__?.session?.debugScene()?.sceneId===('scene-venue-'+venueId),id);
   const entered=await pose(page);
   assert.equal(entered.venue,id);
   assert.ok(nearest(entered.player,venue.spawn)<0.6,'authored spawn preserved');
   const rendered=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))));assert.ok(rendered);
   const stable=await pose(page);assert.equal(stable.scene,'scene-venue-'+id,'north door must not auto-return at spawn');
   await shot('inside');
   // Walk away from the north exit, then reverse naturally through its centreline.
   await page.keyboard.down('w');
   try {await page.waitForFunction(z=>window.__TGG_WORLD__.session.debugPose().player.z>z+0.75,venue.spawn.z,{timeout:45000});}finally{await page.keyboard.up('w');}
   const interior=await pose(page);assert.equal(interior.scene,'scene-venue-'+id);assert.ok(interior.player.z>venue.spawn.z+0.65);
   await page.keyboard.down('s');
   try {await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugScene().sceneId==='scene-district',undefined,{timeout:45000});}finally{await page.keyboard.up('s');}
   const returned=await pose(page);assert.ok(nearest(returned.player,spot)<1.0,'return to matching venue street door');
   assert.equal(returned.cash,before.cash);assert.deepEqual(returned.garage,before.garage);assert.deepEqual(returned.entry,before.entry);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),ordinary);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   await shot('returned');
   const result={id,actualBrowser:true,normalKeyboard:true,initialContinueOnly:true,noDebugWrites:true,canonicalEntry:spot,spawn:entered.player,walkedInside:interior.player,returned:returned.player,doorCrossing:true,ordinarySaveUntouched:true,cashGarageEntryUnchanged:true,externalRequests:external.length,pageErrors:errors.length,shots};
   receipts.push(result);await writeFile(join(out,'venue-return.json'),JSON.stringify({actualBrowser:true,physicalDevicesTested:false,receipts},null,2)+'\n');
   console.log('PASS venue entry and physical door return '+JSON.stringify(result));
  } finally {await context.close();}
 }
 assert.equal(receipts.length,3);
} finally {await browser.close();}
