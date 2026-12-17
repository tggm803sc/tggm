import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { internationalStop } from '../src/world/international-tour.js';
import { TOUR_HUBS, TOUR_SPOTS, CLT_SCENE, HUB_SCENE } from '../src/world/world-tour.js';

const [entry,shot] = process.argv.slice(2);
assert.ok(entry, 'Supply the local World entry URL.');
const origin=new URL(entry).origin;
assert.ok(['127.0.0.1','localhost'].includes(new URL(entry).hostname),'Run only against a disposable loopback build');
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1' ? ['--no-zygote','--single-process'] : [])],
});
const stadiumProof=process.env.TGG_STADIUM_PROOF || '';
assert.ok(['','keyboard','touch'].includes(stadiumProof),'TGG_STADIUM_PROOF must be keyboard or touch');
const touch=stadiumProof==='touch';
const act3Qa=process.env.TGG_ASSERT_ACT3_QA==='1';
const hub=process.env.TGG_TOUR_HUB || 'tokyo';
const destination=TOUR_HUBS.find(row=>row.id===hub);
assert.ok(destination,'Choose a listed TGG_TOUR_HUB.');
const international=internationalStop(hub);
const evening=international?.local[1] || '7:00 PM local';
const context=await browser.newContext(touch ? {
  viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce',
} : {viewport:{width:1100,height:760}});
const page=await context.newPage();
const errors=[], outside=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if (['http:','https:'].includes(u.protocol)&&u.origin!==origin) {
    outside.push(u.origin);
    return route.abort();
  }
  return route.continue();
});
page.setDefaultTimeout(70000);
const state=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
const snapshot=()=>page.evaluate(()=>{
  const { profile,world,progress }=window.__TGG_WORLD__.save;
  return {id:profile.id,cash:profile.cash,tour:world.tour||null,chart:world.internationalTourChart||{},progress};
});
const scene=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.session.debugPose().scene===id,id);
const stage=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.save.world.tour?.stage===id,id);
const button = name=>page.getByRole('button',{name,exact:true});
const chooseContinue=()=>page.getByRole('button',{name:/^continue\b/i}).first().click();
const prompt = expected=>page.waitForFunction(expected=>{
  const el=document.querySelector('.w-prompt:not(.hidden) .w-prompt-label');
  return el?.textContent===expected;
},expected,{timeout:12000});
async function openTours() {
  await page.keyboard.press('p');
  await page.getByRole('dialog',{name:'Phone',exact:true}).waitFor();
  const launch=page.locator('button.w-home-app[data-app=tours]');
  if(await launch.isVisible()) await launch.click();
  else if(!await page.getByRole('region',{name:'TGG World Tours'}).isVisible()) await page.getByRole('tab',{name:/Tours/i}).click();
  await page.getByRole('region',{name:'TGG World Tours'}).waitFor();
}
async function checkStadium() {
  const action=locator=>touch ? locator.tap() : locator.click();
  const panel=page.getByRole('dialog',{name:'Stadium Stage Director'});
  await openTours();
  await action(page.getByTestId('stadium-open'));
  await panel.waitFor();
  assert.match(await panel.locator('[data-stage-venue]').textContent(),new RegExp(destination.venue));
  const back=panel.locator('[data-stage-close]');
  const start=panel.locator('[data-stage-start]');
  const cue=panel.locator('[data-stage-prompt]');
  const receipt=panel.locator('[data-stage-receipt]');
  const openAgain=async()=> {
    await action(page.getByTestId('stadium-open'));
    await panel.waitFor();
  };
  const overflow=await panel.evaluate(el=>({
    fits:el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().width<=innerWidth,
    buttons:[...el.querySelectorAll('[data-stage-cue]')].every(button=>button.getBoundingClientRect().height>=44),
  }));
  assert.deepEqual(overflow,{fits:true,buttons:true});
  await panel.locator('[data-stage-lights]').selectOption('amber-gold');
  await panel.locator('[data-stage-pyro]').selectOption('fountain');
  await action(panel.locator('[data-stage-save]'));
  await action(start);
  await cue.and(panel.locator('[data-phase=live]')).waitFor();
  if(touch) await action(back);
  else await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  const interrupted=(await snapshot()).tour.stadium;
  assert.equal(interrupted.receipt,null,'exiting early pays nothing');
  assert.deepEqual(interrupted.config,{light:'amber-gold',pyro:'fountain'},'setup survives quitting');
  await openAgain();
  assert.equal(await panel.locator('[data-stage-assist]').isChecked(),touch);
  if(touch) assert.equal(await panel.locator('[data-stage-preview]').getAttribute('data-effects'),'static');
  await action(start);
  const steps=[['lights','1'],['crowd','2'],['lights','1'],['crowd','2'],['finale','3']];
  for(const [i,[input,key]] of steps.entries()) {
    await cue.and(panel.locator('[data-phase=live]')).waitFor();
    if(international) assert.ok((await cue.textContent()).includes(international.calls[i]));
    if(touch) await action(panel.locator(`[data-stage-cue=${input}]`));
    else await page.keyboard.press(key);
    await cue.and(panel.locator('[data-phase=feedback]')).waitFor();
  }
  await receipt.waitFor();
  assert.match(await receipt.textContent(),/5\/5 calls · 100% crowd hype/);
  assert.equal(await start.isDisabled(),true,'settled show cannot be repeated');
  if (international) {
    assert.ok((await receipt.textContent()).includes(`City record +${international.perHit*5} chart points`));
    assert.equal((await snapshot()).chart[hub].points,international.perHit*5);
  }
  await action(back);
  await panel.waitFor({state:'hidden'});
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseContinue();
  await scene(HUB_SCENE); await stage('hub-checked');
  if(touch || act3Qa) await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  await openTours();
  await openAgain();
  await receipt.waitFor();
  assert.match(await receipt.textContent(),/5\/5 calls · 100% crowd hype/);
  assert.equal(await panel.locator('[data-stage-lights]').inputValue(),'amber-gold');
  assert.equal(await panel.locator('[data-stage-pyro]').inputValue(),'fountain');
  await action(back);
  await panel.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Close phone'}).click();
  console.log('TGG_ACT2_STADIUM_PROOF '+JSON.stringify({input:stadiumProof,persistedSetup:true,
    handoffToOriginalTour:true,normalContinue:true,recueBlocked:true,hype:100,lowMotion:touch}));
}
async function walk(point,within=1.1) {
  await page.locator('.w-game canvas').first().focus();
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  for(let i=0;i<16;i++){
    const {player:p}=await state();
    if(Math.hypot(p.x-point.x,p.z-point.z)<=within)return;
    const target=Math.atan2(point.x-p.x,point.z-p.z);
    const delta=wrap(target-p.yaw-p.orbitYaw);
    if(Math.abs(delta)>.29){
      const key=delta>0?'a':'d';
      await page.keyboard.down(key);
      try {
        await page.waitForFunction(t=>{
          const {player:a}=window.__TGG_WORLD__.session.debugPose();
          const q=t-a.yaw-a.orbitYaw;
          return Math.abs(Math.atan2(Math.sin(q),Math.cos(q)))<.29;
        },target,{timeout:12000});
      } finally { await page.keyboard.up(key); }
    }
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({point,within})=>{
        const {player:v}=window.__TGG_WORLD__.session.debugPose();
        if(Math.hypot(v.x-point.x,v.z-point.z)<=within)return true;
        const delta=Math.atan2(point.x-v.x,point.z-v.z)-v.yaw-v.orbitYaw;
        return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))>.65;
      },{point,within},{timeout:22000});
    } finally { await page.keyboard.up('w'); }
  }
  assert.fail(`couldn't walk to ${JSON.stringify(point)} from ${JSON.stringify((await state()).player)}`);
}
async function interact(key, text, next){
  if (act3Qa) {
    // Start each local walking approach near its public interaction marker.
    // No milestone, flight, receipt or scene transition is injected.
    const {x,z}=TOUR_SPOTS[key];
    const fromSouth=['cltDoors','checkIn','arrivals','venue','stage'].includes(key);
    await page.evaluate(({x,z,heading})=>window.__TGG_WORLD__.session.debugTeleport(x,z,heading),
      {x,z:z+(fromSouth?1.9:-1.9),heading:fromSouth?Math.PI:0});
  } else {
    await walk(TOUR_SPOTS[key], 2.2);
  }
  await prompt('Press E to '+text);
  await page.keyboard.press('e',{delay:200});
  await stage(next);
  console.log(`TOUR_STEP ${next}`);
}
try {
  await page.goto(entry,{waitUntil:'domcontentloaded'});
  if (process.env.TGG_ASSERT_ACT3_QA === '1') await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'act3-untouched-regular'));
  await button('Start a New Life').click();
  await page.getByLabel('Character name').first().fill('Jordan Tour QA');
  await chooseContinue();
  await page.locator('.w-card-choice').first().click();
  await chooseContinue();
  await chooseContinue();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await chooseContinue();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await scene('scene-family-home');
  if(touch || act3Qa) await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  await page.waitForFunction(()=>Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip'))||
    /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''));
  if(await skip.isVisible()) { await skip.click(); await skip.waitFor({state:'hidden'}); }
  await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''));
  await page.keyboard.press('e',{delay:200});
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
  let before=await snapshot();
  assert.equal(before.tour,null,'solo life is independent by default');
  await openTours();
  await page.getByLabel('Tour destination').selectOption(hub);
  const flight=process.env.TGG_TOUR_TEST_FLIGHT || 'commercial';
  await page.getByLabel('Flight type').selectOption(flight);
  await button('Reserve round trip').click();
  await stage('reserved');
  await button('Take the landside shuttle to CLT').click();
  await scene(CLT_SCENE); await stage('clt-curb');
  if(shot) await page.screenshot({path:shot});
  await interact('cltDoors','enter the CLT terminal','clt-check-in');
  await interact('checkIn','check in for your TGG flight','clt-gate');
  if (!act3Qa) { await walk({x:0,z:1.8}); await walk({x:0,z:-7}); }
  await interact(flight==='charter'?'charterGate':'commercialGate','board the outbound flight','hub-curb');
  await scene(HUB_SCENE);
  await interact('venue','check in at the tour venue','hub-venue');
  await openTours();
  await button(`Schedule soundcheck · ${evening}`).click();
  await stage('hub-scheduled');
  await page.waitForFunction(value=>(document.querySelector('.w-tour-receipt')?.textContent??'').includes(value),evening);
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseContinue();
  await scene(HUB_SCENE);await stage('hub-scheduled');
  await interact('stage','run the scheduled soundcheck','hub-checked');
  if(stadiumProof) await checkStadium();
  if (!act3Qa) await walk({x:0,z:0});
  await interact('hubGate','board the return flight to CLT','clt-arrivals');
  await scene(CLT_SCENE);
  await interact('arrivals','claim your bags and request pickup','clt-pickup');
  if (!act3Qa) { await walk({x:0,z:5.3}); await walk({x:0,z:9.7}); }
  await interact('pickup','take your landside pickup home','complete');
  await scene('scene-family-home');
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseContinue();
  await scene('scene-family-home'); await stage('complete');
  const after=await snapshot();
  assert.deepEqual({id:after.id,cash:after.cash,progress:after.progress},{id:before.id,cash:before.cash,progress:before.progress});
  assert.equal(after.tour.completedCount,1);
  assert.equal(after.tour.hub,hub);
  assert.equal(after.tour.flight,flight);
  assert.equal(after.tour.soundcheck,'evening');
  if(stadiumProof) assert.deepEqual(after.tour.stadium.receipt,{hits:5,cues:5,hype:100,assisted:touch});
  if(international && stadiumProof) assert.equal(after.chart[hub].points,international.perHit*5);
  if (process.env.TGG_ASSERT_ACT3_QA === '1') {
    assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'act3-untouched-regular');
    assert.ok(await page.evaluate(() => localStorage.getItem('tgg-world:qa:act3-batch-b:saves:v1')));
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  console.log('TGG_WORLD_TOUR_PROOF '+JSON.stringify({scene:'scene-family-home',flight,hub,venue:destination.venue,chart:after.chart[hub]?.points||0,normalContinue:true,
    outbound:true,return:true,venueSoundcheck:true,unchangedCashAndProgress:true,externalRequests:outside.length}));
} catch(error) {
  console.error('TGG_WORLD_TOUR_FAILURE',JSON.stringify({errors, outside,
    pose:await state().catch(()=>null),
    prompt:await page.locator('.w-prompt-label').first().textContent({timeout:800}).catch(()=>null),
  }));
  throw error;
} finally {
  await browser.close();
}
