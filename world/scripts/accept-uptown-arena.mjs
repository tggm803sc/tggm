// Disposable browser checkpoint. Only approach positions and clock are staged;
// the actual plaza prompts, purchases, Continue, venue entrance and lifts use input.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readNeeds } from '../src/world/life/needs.js';
import { ARENA_LIFT,ROOF_HEIGHT,ROOF_LIFT,UPTOWN_PLAZA } from '../src/world/life/uptown-plaza.js';
import { UPTOWN_ARENA,uptownDoor } from '../src/world/uptown-club-catalog.js';
import { residencySetlist,settleResidencyShow } from '../src/world/uptown-residency.js';
import { crownPerformanceTimeline } from '../src/world/crown-show.js';

const origin=new URL(process.argv[2]);assert.equal(origin.hostname,'127.0.0.1');
const touch=process.argv.includes('--touch');
const qa='tgg-world:qa:family-house:saves:v1',sentinel='uptown-accept-never-write-regular-save';
const starter=createCareerSave({profile:{id:'arena-qa',name:'Uptown QA',careerId:'producer',cash:900}}).save;
const trackIds=['opening','headliner'];
starter.world.music={tracks:trackIds.map(id=>({id,title:id,status:'released',percent:92,audience:200,release:{day:1}}))};
const cues=crownPerformanceTimeline(residencySetlist(starter,trackIds).tracks).songs.map(song=>song.cue);
const earned=settleResidencyShow(starter,{venueId:UPTOWN_ARENA.id,startedDay:1,startedHour:18.5,trackIds,cueElapsed:cues});
assert.ok(earned.result.earnedVIP);
const door=uptownDoor(UPTOWN_ARENA);
const checkpoint={version:1,sceneId:'scene-district',mode:'foot',player:{...door,y:0,heading:Math.PI},vehicle:null,seatId:null};
const initial=withWorldPosition(earned.save,checkpoint);
initial.settings={...initial.settings,displayProfile:'performance',reducedMotion:true};
Object.assign(initial.world,{day:2,hour:18.5});
const mem=new Map();
assert.ok(writeSave(initial,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:780,height:530},
    hasTouch:touch,isMobile:touch,reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:origin.origin,localStorage:[
      {name:qa,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  page.setDefaultTimeout(75000);
  const errors=[];
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)});page.on('crash',()=>console.error('Chromium page crashed'));
  const live=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const scene=async id=>{await page.waitForFunction(value=>window.__TGG_WORLD__?.session?.sceneName===value,id);};
  const phase=async value=>{await page.waitForFunction(v=>window.__TGG_WORLD__?.session?.debugState?.uptownLighting?.phase===v,value);};
  const hour=value=>page.evaluate(h=>window.__TGG_WORLD__.session.debugSetHour(h),value);
  const at=({x,z})=>page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),{x,z});
  const resume=async()=> {
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().evaluate(button=>button.click());
    await scene('district');
  };
  const press=async text=>{
    await page.waitForFunction(s=>document.querySelector('.w-prompt-label')?.textContent?.includes(s),text);
    if(touch)await page.locator('.w-touch-btn.interact').tap({noWaitAfter:true});
    else await page.keyboard.press('e');
  };
  await page.goto(origin.href,{waitUntil:'domcontentloaded'});
  await resume();
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.skipCinematic?.();});
  await hour(12);await phase('day');
  await hour(18.5);await phase('sunset');
  await hour(22);await phase('night');
  console.log('PASS clock-driven day, sunset and night on the Performance profile');
  const before=await live();
  await at(UPTOWN_PLAZA[0]);await press('Grilled street wrap ($11)');
  await page.waitForFunction(c=>window.__TGG_WORLD__.save.profile.cash===c-11,before.profile.cash);
  assert.ok(readNeeds(await live()).hunger>readNeeds(before).hunger);
  await at(UPTOWN_PLAZA[2]);await press('listen to Lena Keys');
  await page.getByRole('button',{name:'Leave $3 tip'}).click({noWaitAfter:true});
  await page.waitForFunction(c=>window.__TGG_WORLD__.save.profile.cash===c-14,before.profile.cash);
  console.log('PASS physical vendor and busker prompts, wallet and needs');
  await at(door);await press('enter Uptown Arena');
  console.log('Interacted with the studio-row entrance');
  await scene('venue-uptown-arena');
  await at(ARENA_LIFT);await press('lift to Rooftop VIP Lounge');
  await page.waitForFunction(y=>Math.abs(window.__TGG_WORLD__.session.debugPose().player.y-y)<.05,ROOF_HEIGHT);
  const rooftop=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  assert.ok(Math.abs(rooftop.player.y-ROOF_HEIGHT)<.05,JSON.stringify(rooftop.player));
  assert.ok(rooftop.camera.y>=ROOF_HEIGHT+.8,JSON.stringify(rooftop.camera));
  // Approach the return lift by actual walking when keyboard is available; touch
  // coverage uses the same interact button as the venue and vendor prompts.
  if(touch)await at(ROOF_LIFT);
  else {
    await page.keyboard.down('s');
    try{await page.waitForFunction(z=>window.__TGG_WORLD__.session.debugPose().player.z>z-1,zForLift(),{timeout:7500});}
    finally{await page.keyboard.up('s');}
  }
  await press('lift down to Uptown Arena');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().player.y<.05);
  console.log('PASS venue door, elevated VIP roof and return lift');
  await at(venueExit());await press('leave Uptown Arena');
  await scene('district');
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  assert.equal((await live()).profile.cash,before.profile.cash-14);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  console.log('PASS purchases survived Continue and regular save stayed untouched');
} catch(error) {
  const pages=browser.contexts()[0]?.pages() || [];
  const state=await pages[0]?.evaluate(()=>({
    prompt:document.querySelector('.w-prompt-label')?.textContent,
    pose:window.__TGG_WORLD__?.session?.debugPose?.(),
    hour:window.__TGG_WORLD__?.session?.clock?.(),
  })).catch(()=>null);
  console.error(state);throw error;
} finally {await browser.close();}

function zForLift(){return ROOF_LIFT.z;}
function venueExit(){return {x:0,z:7.5};}
