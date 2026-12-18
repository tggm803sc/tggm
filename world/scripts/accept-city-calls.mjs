import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { applyMissionResult, createCareerSave, SAVE_FORMAT, SAVE_VERSION } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { proceduralStoryBoard } from '../src/world/procedural-stories.js';
import { SIDE_HUSTLES } from '../src/world/side-hustles.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:48931/world.html?qa=family-house');
assert.equal(url.hostname,'127.0.0.1','This fixture must never run on production.');
const chapter=['m1-01-deadline-gate-9','m1-02-the-room','m1-03-play-it-for-the-city','m1-04-first-drop'];
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'City Calls QA'}),backgroundId:'graft',careerId:'producer'});
const initial=skipMovingDay(createCareerSave({profile}).save).save;
initial.settings={...initial.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
const qualified=chapter.reduce((save,missionId)=>applyMissionResult(save,{missionId,rewards:{}}).save,structuredClone(initial));
let offer,day;
for(day=1;day<301;day++){
  offer=proceduralStoryBoard(qualified,{day}).offer;
  if(offer?.family==='escort')break;
}
assert.equal(offer.family,'escort','Deterministic fixture must select actual VIP work.');
qualified.world.day=day;qualified.world.hour=16;
const job=SIDE_HUSTLES.find(row=>row.id==='vip-chauffeur');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM||undefined,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
  ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1'?['--no-zygote','--single-process']:[]),
]});
try{
  const c=await browser.newContext({viewport:{width:1100,height:760},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await c.newPage();
  const external=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await c.route('**/*',route=>{
    const request=new URL(route.request().url());
    if(request.origin===url.origin||['blob:','data:'].includes(request.protocol))return route.continue();
    external.push(request.origin);return route.abort();
  });
  page.setDefaultTimeout(70_000);
  const exact=name=>page.getByRole('button',{name,exact:true});
  const open=async()=>{
    await page.keyboard.press('p');
    await page.getByRole('dialog',{name:'Phone',exact:true}).waitFor();
    if(!await exact('City Calls').isVisible())await exact('Phone home').click();
    await exact('City Calls').click();
    return page.getByRole('region',{name:'City Calls',exact:true});
  };
  let fixtureRevision=9000;
  const seed=async(save)=>{
    fixtureRevision+=1000;
    await page.evaluate(value=>{
      // This new browser context and exact loopback origin are synthetic. Seed
      // either production-format or family-house QA **key**, never real data.
      for(const key of ['tgg-world:saves:v1','tgg-world:qa:family-house:saves:v1']){
        localStorage.setItem(key,JSON.stringify(value));
      }
    },{format:SAVE_FORMAT,version:SAVE_VERSION,slots:[{...save,revision:fixtureRevision}]});
  };
  const resume=async()=>{
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue\b/i}).first().click({noWaitAfter:true});
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session&&window.__TGG_WORLD__.save.profile.name==='City Calls QA');
  };
  const park=async point=>{
    const restored=await page.evaluate(point=>{
      const pose={x:point.x,z:point.z,heading:Math.PI/2};
      return window.__TGG_WORLD__.session.restoreWorldPosition({version:1,sceneId:point.sceneId,mode:'vehicle',
        player:{...pose,y:.06},vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
    },point);
    assert.equal(restored.restored,true);
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugDriveState().canDrive);
  };
  const wallet=()=>page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await seed(initial);
  await resume();
  await (await open()).getByText('Finish an authored story chapter to open the board.').waitFor();
  await exact('Close phone').click();
  await seed(qualified);
  await resume();
  await park(job.pickup);
  const before=await wallet();
  let panel=await open();
  await panel.getByRole('heading',{name:'VIP escort run',exact:true}).waitFor();
  await exact('Hear fictional briefing').click();
  await panel.getByText(offer.twist,{exact:true}).waitFor();
  await exact('Accept City Call').click();
  await exact('Route to City Call').click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugPose().navigation.target==='side-hustle:vip-chauffeur:pickup');
  assert.equal(await wallet(),before);
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.save.world?.sideHustles?.active?.id==='vip-chauffeur');
  assert.equal(await wallet(),before);
  await park(job.destination);
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.save.world?.proceduralStories?.history?.some(row=>row.status==='completed'));
  assert.equal(await wallet(),before+job.pay+offer.pay);
  await resume();
  assert.equal(await wallet(),before+job.pay+offer.pay);
  panel=await open();
  await panel.getByText(/VIP escort run · completed/).waitFor();
  assert.equal(await exact('Route to City Call').count(),0);
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: native phone gate, deterministic briefing, signed VIP GPS/wheel handoff, base plus bonus once, normal Continue; no external requests.');
}finally{await browser.close();}
