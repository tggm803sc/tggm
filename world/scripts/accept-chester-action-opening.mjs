import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_ACTION_POINT } from '../src/world/action-opening.js';

const url=new URL(process.argv[2]);
assert.equal(url.hostname,'127.0.0.1');
const ordinary='regular-career-sentinel-action-opening';
const fixture=createCareerSave({profile:{id:'opening-browser-fixture',name:'Jordan QA',cash:1200,careerId:'producer'}}).save;
fixture.world.hour=10.25;
const save=withWorldPosition(fixture,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:0,z:5.85,y:0,heading:0},vehicle:null,seatId:null});
const mem=new Map();
assert(writeSave(save,{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const context=await browser.newContext({viewport:{width:760,height:470},reducedMotion:'no-preference',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:ordinary}]}]}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(90000);
  const read=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugActionOpening());
  const continueCareer=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-family-home');
    await page.evaluate(()=>{
      const session=window.__TGG_WORLD__.session;
      session.skipCinematic?.();
      session.applyProfile('mobile-low');
      session.debugSetCamera({yaw:0});
      session.debugFace(0);
    });
  };
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await continueCareer();
  const initial=await page.evaluate(()=>({...window.__TGG_WORLD__.save.profile,
    gear:[...window.__TGG_WORLD__.save.world.entry.movingDay.done]}));
  assert.equal((await read()).state.state,'armed');
  await page.keyboard.down('w');
  try{ await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().player.z>8.45); }
  finally{ await page.keyboard.up('w'); }
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugActionOpening().curb?.actor===true);
  console.log('Physical doorway crossed; parked 3D car and rival appeared.');
  assert.equal((await read()).state.state,'pending');
  const choicePrompt=()=>page.getByText(/Static Order curb challenge/).first().waitFor({state:'visible'});
  const curb=async()=>{
    // Only stage the curb approach after proving the ordinary doorway traverse.
    await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),CHESTER_ACTION_POINT);
    await choicePrompt();
    const accepted=await page.evaluate(()=>window.__TGG_WORLD__.session.tapInteract());
    assert.equal(accepted,true);
  };
  await curb();
  await page.getByRole('button',{name:'Not now · keep Moving Day going'}).click();
  assert.equal((await read()).state.state,'pending');
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  assert.equal((await read()).state.state,'pending');
  await curb();
  const select=page.getByRole('button',{name:'Answer Static Order · curb cypher'});
  await select.waitFor({state:'visible'});
  // The existing plaza acceptance uses this same browser test clock. It
  // controls only timing; the visible cue button and scorer process real input.
  const date=new Date('2026-12-17T18:00:00Z');
  await page.clock.install({time:date});
  await page.clock.pauseAt(new Date(+date+1400));
  await select.click({force:true});
  await page.getByText('Make it land',{exact:true}).waitFor();
  assert.equal((await read()).state.choice,'cypher');
  await page.clock.fastForward(1055);
  await page.clock.runFor(16);
  const cue=page.locator('.act2-radio-cue[data-active="true"]').first();
  await cue.waitFor();
  const token=await cue.getAttribute('data-token');
  await page.locator(`[data-cypher-token="${token}"]`).click({force:true});
  await page.clock.fastForward(35);
  await page.locator('.act2-radio-cue[data-result="hit"]').first().waitFor();
  const after=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,
    gear:window.__TGG_WORLD__.save.world.entry.movingDay.done,
    save:window.__TGG_WORLD__.session.debugActionOpening().state}));
  assert.equal(after.cash,initial.cash);
  for(const key of ['breakfast','pack','gear'])assert.equal(after.gear.includes(key),initial.gear.includes(key));
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),ordinary);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({actualNormalWalk:true,actPath:true,deferredAndContinued:true,curbRhythmHit:true,testClock:true,ordinarySaveUnchanged:true,choice:after.save}));
}finally{await browser.close();}
