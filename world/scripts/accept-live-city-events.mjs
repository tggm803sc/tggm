/** Real Chromium session, real controller input path, disposable save.
 * Existing debugTick advances only the game clock to skip a minute of idle QA.
 * No teleport or fabricated reward API is used after the fixture loads. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { liveCityEventLayout } from '../src/world/live-city-events.js';

const [entry,out='live-city-events-proof.json'] = process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
assert.equal(url.searchParams.get('qa'),'family-house');
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Courtside QA'}),backgroundId:'graft',careerId:'artist',now:10});
const career=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
career.world.day=2;career.world.hour=14;
career.settings={...career.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
const sceneId='scene-neighborhood';
const start=liveCityEventLayout(sceneId,'park-cypher').start;
const staged=withWorldPosition(career,{version:1,sceneId,mode:'foot',
  player:{x:start.x,y:.08,z:start.z,heading:0},vehicle:null,seatId:null});
const cache=new Map();
assert.equal(writeSave(staged,{getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value)}).ok,true);
const regular='tgg-world:saves:v1', qa='tgg-world:qa:family-house:saves:v1';
const sentinel='regular career must remain unchanged';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({viewport:{width:960,height:580},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qa,value:cache.get(SAVE_KEY)},{name:regular,value:sentinel},
    ]}]},
  });
  await context.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,value:0,touched:false}));
      const pad={index:0,connected:true,id:'QA virtual Xbox 360',mapping:'standard',axes:[0,0,0,0],buttons};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    window.__liveTestPad=buttons;
  });
  const errors=[],external=[];
  await context.route('**/*',route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return route.continue();
    external.push(dest.href);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(55_000);
  const panel=page.getByRole('complementary',{name:'Live city pop-up'});
  const state=()=>page.evaluate(()=>window.__TGG_WORLD__?.save);
  const resume=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood');
    await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
  };
  const advance=sec=>page.evaluate(seconds=>{
    const session=window.__TGG_WORLD__.session;
    for(let rest=seconds;rest>1e-6;) { const step=Math.min(rest,.25);session.debugTick(step);rest-=step; }
  },sec);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  const initial=await state();
  assert.equal(initial.profile.id,profile.id);
  assert.equal(await panel.isVisible(),false);
  await advance(61);
  await panel.waitFor();
  assert.match(await panel.textContent(),/Courtside Cypher/);
  assert.match(await page.locator('.w-prompt-label').textContent(),/E \/ ACT \/ A/);
  const played=await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session, pad=window.__liveTestPad;
    const panel=document.querySelector('.w-live-city-event');
    const advance=seconds=>{for(let left=seconds;left>1e-7;) {
      const step=Math.min(.075,left);session.debugTick(step);left-=step;
    }};
    const press=index=>{
      pad[index]={pressed:true,value:1,touched:true};advance(.01);
      pad[index]={pressed:false,value:0,touched:false};advance(.01);
    };
    press(0);
    const accepted=panel.dataset.phase==='playing';
    advance(1.08);press(0);
    advance(.78);press(0);
    advance(.78);press(0);
    advance(1.52);
    return {accepted,receipt:window.__TGG_WORLD__.save.world.liveCityEvents?.receipts?.['park-cypher'],
      pose:session.debugPose().player};
  });
  assert.equal(played.accepted,true);
  assert.equal(played.receipt?.count,3);
  assert.equal(played.receipt?.sceneId,sceneId);
  assert.ok(Math.hypot(played.pose.x-start.x,played.pose.z-start.z)<1.1);
  const paid=await state();
  assert.equal(paid.profile.cash,initial.profile.cash+18);
  assert.equal(paid.profile.reputation,initial.profile.reputation+2);
  console.log('Xbox A accepted and scored three actual simulated beat presses at the Chester court mark.');

  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const reloaded=await state();
  assert.equal(reloaded.profile.cash,paid.profile.cash);
  assert.equal(reloaded.profile.reputation,paid.profile.reputation);
  assert.deepEqual(reloaded.world.liveCityEvents,paid.world.liveCityEvents);
  await advance(61);
  await panel.waitFor();
  assert.match(await panel.textContent(),/Rival Footwork Relay/);
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session, pad=window.__liveTestPad;
    pad[1]={pressed:true,value:1,touched:true};session.debugTick(.02);
    pad[1]={pressed:false,value:0,touched:false};session.debugTick(.02);
  });
  await panel.waitFor({state:'hidden'});
  const done=await state();
  assert.equal(done.profile.cash,paid.profile.cash);
  assert.deepEqual(done.world.liveCityEvents,paid.world.liveCityEvents);
  await advance(61);
  await panel.waitFor();
  assert.match(await panel.textContent(),/Pop-Up Video/);
  const take=await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session, pad=window.__liveTestPad;
    const press=()=>{
      pad[0]={pressed:true,value:1,touched:true};session.debugTick(.02);
      pad[0]={pressed:false,value:0,touched:false};session.debugTick(.02);
    };
    const before=session.debugPose().player.y;
    press();
    session.debugTick(.04); // establish a valid framed grounded takeoff
    press();
    let peak=before;
    for(let i=0;i<50;i++){
      session.debugTick(.02);
      peak=Math.max(peak,session.debugPose().player.y);
    }
    return { before, peak, after:session.debugPose().player.y, receipt:window.__TGG_WORLD__.save.world.liveCityEvents?.receipts?.['camera-pop'] };
  });
  console.log('Camera physics evidence:',JSON.stringify(take));
  assert.ok(take.peak-take.before>.2,'camera take must lift the real 3D player via physics');
  assert.ok(Math.abs(take.after-take.before)<.1,'player must land back on the mark');
  assert.equal(take.receipt?.count,1);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regular),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  await writeFile(out,JSON.stringify({sceneId,virtualXbox:true,debugClockOnly:true,
    acceptedAndHitThreeLiveCuesWithA:true,declinedNextOfferWithB:true,ordinaryContinueKeptReward:true,
    cameraHopLandedInFrame:true,cameraPeakGain:take.peak-take.before,regularSaveUntouched:true,noExternalRequests:true},null,2));
  console.log('PASS Live City Events: A accept/play/jump, B decline, fair rewards, ordinary Continue and regular save isolation');
} finally { await browser.close(); }
