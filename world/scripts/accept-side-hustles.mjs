/** Use a disposable loopback save; staged bays, real driver inputs and Continue. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, loadSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { SIDE_HUSTLES } from '../src/world/side-hustles.js';

const url = new URL(process.argv[2]);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
const key='tgg-world:qa:family-house:saves:v1', sentinel='leave the ordinary career unchanged';
const chosen=process.argv[3] ? SIDE_HUSTLES.filter(job=>job.id===process.argv[3]) : SIDE_HUSTLES;
assert.ok(chosen.length);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
const opts={viewport:{width:860,height:580},reducedMotion:'reduce'};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Road Jobs QA'}),backgroundId:'graft',careerId:'producer'}).profile;
const sceneStage={'scene-neighborhood':'neighborhood','scene-corridor':'corridor','scene-district':'city'};
function staged(career,point) {
  const parking={x:point.x,z:point.z,heading:Math.PI/2};
  return withWorldPosition(career,{version:1,sceneId:point.sceneId,mode:'vehicle',
    player:{...parking,y:.06},vehicle:{...parking,id:'family-sedan'},seatId:'driver'});
}
const open = async (serialized, point) => {
  const context=await browser.newContext({...opts,storageState:{cookies:[],origins:[{origin:url.origin,
    localStorage:[{name:key,value:serialized},{name:SAVE_KEY,value:sentinel}]}]}});
  const page=await context.newPage();
  page.on('pageerror',error=>{errors.push(error.message);console.error('Page error:',error.message);});
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000});
  const resume=page.getByRole('button',{name:/^continue(?:\s|$)/i}).first();
  await resume.waitFor({timeout:90000});
  // Dispatch only the DOM button click without Playwright waiting for an
  // unrelated menu background navigation during the WebGL scene load.
  await resume.evaluate(button=>button.click());
  try{
    await page.waitForFunction(point=>{
      const session=window.__TGG_WORLD__?.session;
      const state=session?.debugDriveState?.();
      return state?.canDrive && session.debugPose()?.scene===point.sceneId &&
        Math.hypot(state.x-point.x,state.z-point.z)<.6;
    },point,{timeout:115000});
  }catch(error){
    console.error(await page.evaluate(()=>({state:window.__TGG_WORLD__?.session?.debugState,prompt:document.querySelector('.w-prompt')?.textContent})).catch(()=>null));
    await context.close();
    throw error;
  }
  return {page,context};
};
try {
  for(const job of chosen){
    const memory=new Map();
    const store={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
    const first=createCareerSave({profile:{...profile,cash:1200},stage:sceneStage[job.pickup.sceneId]}).save;
    assert.ok(writeSave(staged(first,job.pickup),store).ok);
    let {page,context}=await open(store.getItem(SAVE_KEY),job.pickup);
    await page.getByText(new RegExp('Press E to '+job.pickupAction)).waitFor({timeout:45000});
    await page.keyboard.press('e');
    await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.world?.sideHustles?.active?.id===id,job.id,{timeout:45000});
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),1200);
    store.setItem(SAVE_KEY,await page.evaluate(k=>localStorage.getItem(k),key));
    const accepted=loadSave(first.slot,store).save;
    console.log('PASS actual pickup input',job.id,accepted.world.sideHustles.active);
    await context.close();
    assert.ok(writeSave(staged(accepted,job.destination),store).ok);
    ({page,context}=await open(store.getItem(SAVE_KEY),job.destination));
    await page.getByText(new RegExp('Press E to '+job.deliveryAction)).waitFor({timeout:45000});
    await page.keyboard.press('e');
    await page.waitForFunction(pay=>window.__TGG_WORLD__?.save?.profile?.cash===pay,1200+job.pay,{timeout:45000});
    await page.keyboard.press('e');
    const final=await page.evaluate(k=>({save:window.__TGG_WORLD__.save,sentinel:localStorage.getItem(k)}),SAVE_KEY);
    assert.equal(final.save.profile.cash,1200+job.pay);
    assert.equal(final.save.world.sideHustles.completed[job.id],1);
    assert.equal(final.save.world.sideHustles.active,null);
    assert.equal(final.sentinel,sentinel);
    console.log('PASS driver-seat delivery after Continue',job.id,'paid once',job.pay);
    await context.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
