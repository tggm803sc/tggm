/** Modern World only: a staged completed prerequisite and a parked car in
 * Meridian. Actual Phone, Continue and driving inputs do the rest. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,applyMissionResult,writeSave,SAVE_KEY } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { recordStoryCompletion,storyOffer } from '../src/world/story-journey.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out]=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
const gate9='m1-01-deadline-gate-9', freight='m6-01-airport-freight';
const qaKey='tgg-world:qa:family-house:saves:v1', sentinel='regular career untouched by story GPS';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Story GPS QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed=createCareerSave({profile,now:20}).save;
const prerequisite=applyMissionResult(seed,{missionId:gate9,rewards:{unlocks:['m1-02-the-room'],districts:['studio-row']}});
assert.ok(prerequisite.ok);
const career=recordStoryCompletion(prerequisite.save,gate9);
assert.equal(storyOffer(career)?.id,freight,'the modern freight-before-Maya rules must be in the exact build');
const start={x:0,y:0,z:190,heading:0};
const position={version:1,sceneId:'scene-district',mode:'vehicle',player:start,
  vehicle:{id:'family-sedan',x:start.x,z:start.z,heading:start.heading},seatId:'driver'};
const memory=new Map();
assert.ok(writeSave(withWorldPosition(career,position),{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const context=await browser.newContext({viewport:{width:680,height:440},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  const outside=[];
  await context.route('**/*',route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return route.continue();
    outside.push(dest.origin);return route.abort();
  });
  const page=await context.newPage(), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(90000);
  const button=(name,within=page)=>within.getByRole('button',{name,exact:typeof name==='string'}).first();
  async function resume(){
    await button(/^Continue(?:\s|$)/i).click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.storyGps);
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  }
  const live=()=>page.evaluate(()=>{
    const {session,save}=window.__TGG_WORLD__;
    return {pose:session.debugPose(),gps:session.storyGps(),wish:save.world.storyGps,
      paid:save.progress.missionsCompleted,money:save.profile.cash,xp:save.progress.xp,mission:session.missionId};
  });
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  assert.equal((await live()).pose.scene,'scene-district');
  const pre=await live();
  assert.equal(pre.mission,null);
  await button(/^Phone(?:, [0-9]+ unread)?$/).click();
  const phone=page.getByRole('dialog',{name:'Phone'});
  await button('Phone home',phone).click();
  await button(/^Missions(?:\b|\s)/i,phone).click();
  await button('Continue Story',phone).click();
  await page.waitForFunction(id=>window.__TGG_WORLD__?.save.world.storyGps?.missionId===id,freight);
  const chosen=await live();
  assert.equal(chosen.mission,null);
  assert.equal(chosen.pose.scene,'scene-district');
  assert.match(chosen.gps.label,/Airport|Air Cargo/i);
  assert.ok(chosen.gps.route.length>1,'visible route is a connected authored road, not a straight line');
  await page.locator('.w-minimap-story-gps:visible').waitFor();
  await page.screenshot({path:out+'/story-gps-district.png'});
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.storyGps()?.route?.length>1);
  await page.locator('.w-minimap-story-gps:visible').waitFor();
  const resumed=await live();
  assert.deepEqual(resumed.wish,chosen.wish);
  assert.equal(resumed.pose.scene,chosen.pose.scene);
  assert.equal(resumed.pose.mode,'vehicle');
  assert.equal(resumed.mission,null);
  assert.ok(Math.hypot(resumed.pose.player.x-chosen.pose.player.x,resumed.pose.player.z-chosen.pose.player.z)<.3);
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-airport');
  }finally{await page.keyboard.up('w');}
  await page.waitForFunction(()=>/Meet Tariq/.test(window.__TGG_WORLD__.session.storyGps()?.label||''));
  const arrived=await live();
  assert.equal(arrived.mission,null);
  assert.deepEqual(arrived.paid,[gate9]);
  assert.equal(arrived.money,pre.money);assert.equal(arrived.xp,pre.xp);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  await page.screenshot({path:out+'/story-gps-airport.png'});
  await writeFile(out+'/story-gps-continue.json',JSON.stringify({actualPhoneIntent:chosen.wish,
    continuedSamePose:true,physicalRoadHandoff:true,airportLabel:arrived.gps.label,missionNotAutoStarted:true,
    scopedPrerequisiteFixture:[gate9],regularCareerUnchanged:true},null,2));
  console.log('PASS modern story GPS saved, resumed, and followed through the real airport exit');
}finally{await browser.close();}
