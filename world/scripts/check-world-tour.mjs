
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { TOUR_SPOTS, CLT_SCENE, HUB_SCENE } from '../src/world/world-tour.js';

const [entry,shot] = process.argv.slice(2);
assert.ok(entry, 'Supply the local World entry URL.');
const origin=new URL(entry).origin;
assert.ok(['127.0.0.1','localhost'].includes(new URL(entry).hostname),'Run only against a disposable loopback build');
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const context=await browser.newContext({viewport:{width:800,height:560}});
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
  return {id:profile.id,cash:profile.cash,tour:world.tour||null,progress};
});
const scene=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.session.debugPose().scene===id,id);
const stage=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.save.world.tour?.stage===id,id);
const button = name=>page.getByRole('button',{name,exact:true});
const chooseContinue=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
const chooseCareerContinue=()=>page.getByRole('navigation',{name:'Main menu'}).locator('button.w-menu-entry').filter({has:page.locator('.w-menu-entry-label',{hasText:/^Continue$/})}).click();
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
        },target,{timeout:18000});
      } finally { await page.keyboard.up(key); }
    }
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({point,within})=>{
        const {player:v}=window.__TGG_WORLD__.session.debugPose();
        if(Math.hypot(v.x-point.x,v.z-point.z)<=within)return true;
        const delta=Math.atan2(point.x-v.x,point.z-v.z)-v.yaw-v.orbitYaw;
        return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))>.65;
      },{point,within},{timeout:36000});
    } catch(error) {
      console.log('TOUR_WALK_DEBUG '+JSON.stringify({target:point,before:p,after:await state()}));
      throw error;
    } finally { await page.keyboard.up('w'); }
  }
  assert.fail(`couldn't walk to ${JSON.stringify(point)} from ${JSON.stringify((await state()).player)}`);
}
async function interact(key, text, next){
  await walk(TOUR_SPOTS[key]);
  await prompt('Press E to '+text);
  await page.keyboard.press('e');
  await stage(next);
  console.log(`TOUR_STEP ${next}`);
}
try {
  await page.goto(entry,{waitUntil:'domcontentloaded'});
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
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  await page.waitForFunction(()=>Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip'))||
    /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''));
  if(await skip.isVisible()) { await skip.click(); await skip.waitFor({state:'hidden'}); }
  await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''));
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
  let before=await snapshot();
  assert.equal(before.tour,null,'solo life is independent by default');
  await openTours();
  await page.getByLabel('Tour destination').selectOption('tokyo');
  const flight=process.env.TGG_TOUR_TEST_FLIGHT || 'commercial';
  await page.getByLabel('Flight type').selectOption(flight);
  await button('Reserve round trip').click();
  await stage('reserved');
  await button('Take the landside shuttle to CLT').click();
  await scene(CLT_SCENE); await stage('clt-curb');
  if(shot) await page.screenshot({path:shot});
  await interact('cltDoors','enter the CLT terminal','clt-check-in');
  await interact('checkIn','check in for your TGG flight','clt-gate');
  await walk({x:0,z:1.8}); await walk({x:0,z:-7});
  await interact(flight==='charter'?'charterGate':'commercialGate','board the outbound flight','hub-curb');
  await scene(HUB_SCENE);
  await interact('venue','check in at the tour venue','hub-venue');
  await openTours();
  await button('Schedule soundcheck · 7:00 PM local').click();
  await stage('hub-scheduled');
  await page.waitForFunction(()=>/7:00 PM local/.test(document.querySelector('.w-tour-receipt')?.textContent??''));
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseCareerContinue();
  await scene(HUB_SCENE);await stage('hub-scheduled');
  await interact('stage','run the scheduled soundcheck','hub-checked');
  await walk({x:0,z:0});
  await interact('hubGate','board the return flight to CLT','clt-arrivals');
  await scene(CLT_SCENE);
  await interact('arrivals','claim your bags and request pickup','clt-pickup');
  await walk({x:0,z:5.3}); await walk({x:0,z:9.7});
  await interact('pickup','take your landside pickup home','complete');
  await scene('scene-family-home');
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseCareerContinue();
  await scene('scene-family-home'); await stage('complete');
  const after=await snapshot();
  assert.deepEqual({id:after.id,cash:after.cash,progress:after.progress},{id:before.id,cash:before.cash,progress:before.progress});
  assert.equal(after.tour.completedCount,1);
  assert.equal(after.tour.hub,'tokyo');
  assert.equal(after.tour.flight,flight);
  assert.equal(after.tour.soundcheck,'evening');
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  console.log('TGG_WORLD_TOUR_PROOF '+JSON.stringify({scene:'scene-family-home',flight,hub:'tokyo',normalContinue:true,
    outbound:true,return:true,venueSoundcheck:true,unchangedCashAndProgress:true,externalRequests:outside.length}));
} finally {
  await browser.close();
}
