import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, applyMissionResult, writeSave, SAVE_KEY } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { storyFreeRoam } from '../src/world/story-journey.js';
import { DISTRICT_VAN_SPAWN } from '../src/world/data/district.js';
import { MISSIONS } from '../src/world/data/story.js';
import { FLATS_INVITE_ID as id } from '../src/world/story/flats-invite-route.js';

const [address,out]=process.argv.slice(2), url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1', sentinel='regular-career-not-opened';
const { profile }=createPlayerProfile({avatar:defaultAvatarConfig({name:'Flats QA'}),backgroundId:'graft',careerId:'producer',now:12});
let base=skipMovingDay(createCareerSave({profile:{...profile,cash:550},now:20}).save,21).save;
for(const mission of MISSIONS.slice(0,MISSIONS.findIndex(m=>m.id===id))) base=applyMissionResult(base,{missionId:mission.id}).save;
base=storyFreeRoam(base);
base.settings={...base.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false,trafficLaws:false};
const spawn=DISTRICT_VAN_SPAWN;
base=withWorldPosition(base,{version:1,sceneId:'scene-district',mode:'foot',player:{x:spawn.x-2,y:0,z:spawn.z,heading:0},
 vehicle:{...spawn,id:'family-sedan',speed:0},seatId:null});
const storage=new Map();
assert.ok(writeSave(base,{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM||process.env.TGG_CHROME,args:[
 '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
 ...(process.env.TGG_CHROMIUM_SINGLE==='1'?['--no-zygote','--single-process']:[]),
]});
try {
 const ctx=await browser.newContext({viewport:{width:960,height:660},reducedMotion:'reduce',serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 const errors=[],external=[];
 await ctx.route('**/*',route=>{
  const req=new URL(route.request().url());
  if(req.origin===url.origin||['blob:','data:'].includes(req.protocol))return route.continue();
  external.push(req.origin);return route.abort();
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message);});
 page.setDefaultTimeout(38_000);
 const key=letter=>page.keyboard.press(letter);
 const save=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const phone=()=>page.evaluate(()=>window.__TGG_WORLD__.hud.togglePhone(true,'missions'));
 const pin=label=>page.evaluate(label=>window.__TGG_WORLD__.hud.state.phone.map.points.find(p=>p.label===label),label);
 const objective=expected=>page.waitForFunction(o=>window.__TGG_WORLD__.session.debugState.objective===o,expected);
 const prompt=text=>page.locator('.w-prompt:not(.hidden) .w-prompt-label').filter({hasText:text});
 const dlg=page.getByRole('dialog',{name:'Conversation'});
 const resume=async()=>{
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
  await page.waitForFunction(profileId=>window.__TGG_WORLD__?.save?.profile?.id===profileId&&
    window.__TGG_WORLD__.session?.debugState.sceneId==='scene-district'&&
    window.__TGG_WORLD__.session.playerIdentity?.status==='licensed',profile.id,{timeout:75000});
  await page.evaluate(()=>window.__TGG_WORLD__.session.skipCinematic());
  await page.locator('#world-loading.is-active').waitFor({state:'hidden'});
 };
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await resume();
 await phone();
 await page.getByRole('button',{name:'Continue Story',exact:true}).click();
 await objective('reach-flats');
 assert.ok(await pin('Get in the driver’s seat'));
 await prompt(/take the driver.s seat/i).waitFor();
 await key('e');
 await objective('meet-crew');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
 const checkIn=await pin('Nia · crew check-in');
 assert.ok(checkIn);
 // Use the game's position fixture only to shorten geographic travel.
 // No step, objective event, input, scene, reward or conversation is synthesized.
 const stage=(p,heading,speed=0)=>page.evaluate(({p,heading,speed})=>window.__TGG_WORLD__.session.debugDrive({x:p.x,z:p.z,heading,speed}),{p,heading,speed});
 await stage(checkIn,0);
 await prompt(/radio Nia/i).waitFor();
 const openTerms=async()=>{
  await key('e');await dlg.waitFor();
  await dlg.getByText('Nia Bellamy', {exact:true}).waitFor();
  await dlg.getByRole('button',{name:'Continue ▸'}).press('Enter');
 };
 await openTerms();
 await dlg.getByRole('button',{name:/^Not yet/}).click();
 await dlg.getByRole('button',{name:'Finish ▸'}).press('Enter');
 await dlg.waitFor({state:'hidden'});
 await objective('meet-crew');
 const cancelled=await save();
 assert.equal(cancelled.world.story.decisions[id],undefined);
 assert.equal(cancelled.profile.cash,base.profile.cash);
 await openTerms();
 await dlg.getByRole('button',{name:/^Run for the card/}).click();
 await page.screenshot({path:out+'/flats-invite-terms.png'});
 await dlg.getByRole('button',{name:'Finish ▸'}).press('Enter');
 await objective('run-route');
 assert.equal((await save()).world.story.decisions[id].choiceId,'run-for-the-card');
 const finish=await pin('Flats Invite · finish marker');
 assert.ok(finish);
 await stage({x:finish.x-3.25,z:finish.z},Math.PI/2);
 await page.keyboard.down('w');
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),id,{timeout:15000});
 await page.keyboard.up('w');
 const settled=await save();
 assert.equal(settled.profile.cash,base.profile.cash+2300);
 await page.reload({waitUntil:'domcontentloaded'}); await resume();
 const continued=await save();
 assert.deepEqual(continued.world.story.decisions[id],settled.world.story.decisions[id]);
 assert.equal(continued.profile.cash,settled.profile.cash);
 assert.ok(continued.progress.missionsCompleted.includes(id));
 await phone();
 await page.getByText('Depot Session',{exact:true}).first().waitFor();
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
 await writeFile(out+'/flats-invite-receipt.json',JSON.stringify({ok:true,mission:id,phone:true,
  driver:true,confirmed:true,cancelNoPay:true,stagedLongApproach:true,keyboardFinish:true,
  paid:continued.profile.cash-base.profile.cash,choice:continued.world.story.decisions[id].choiceId,
  continue:true,next:'m2-05-depot-session',errors,external},null,2)+'\n');
} finally { await browser.close(); }
