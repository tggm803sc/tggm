import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { TOUR_SPOTS, CLT_SCENE, HUB_SCENE } from '../src/world/world-tour.js';

const [entry,shot] = process.argv.slice(2);
assert.ok(entry, 'Supply the local World entry URL.');
const origin=new URL(entry).origin;
assert.ok(['127.0.0.1','localhost'].includes(new URL(entry).hostname),'Run only against a disposable loopback build');
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1' ? ['--no-zygote','--single-process'] : [])],
});
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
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
    console.log('WALK_TARGET',JSON.stringify({point,from:p}));
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({point,within})=>{
        const {player:v}=window.__TGG_WORLD__.session.debugPose();
        if(Math.hypot(v.x-point.x,v.z-point.z)<=within)return true;
        const delta=Math.atan2(point.x-v.x,point.z-v.z)-v.yaw-v.orbitYaw;
        return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))>.65;
      },{point,within},{timeout:22000});
    } catch (error) { console.log('WALK_FAILED_FROM',JSON.stringify(await state())); throw error; } finally { await page.keyboard.up('w'); }
  }
  assert.fail(`couldn't walk to ${JSON.stringify(point)} from ${JSON.stringify((await state()).player)}`);
}
async function interact(key, text, next){
  await walk(TOUR_SPOTS[key]);
  await prompt('Press E to '+text);
  await page.keyboard.press('e',{delay:200});
  await stage(next);
  console.log(`TOUR_STEP ${next}`);
}
try {
  await page.goto(entry,{waitUntil:'domcontentloaded'});
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'untouched regular save'));
  assert.equal(await page.evaluate(() => typeof window.matchMedia), 'function');
  console.log('ACT2 loaded entry');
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
  console.log('ACT2 disposable career created');
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  await page.waitForFunction(()=>Boolean(document.querySelector('.w-cinema:not([hidden]) .w-cinema-skip'))||
    /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''));
  if(await skip.isVisible()) { await skip.click(); await skip.waitFor({state:'hidden'}); }
  await page.waitForFunction(()=>/get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent??''));
  await page.keyboard.press('e',{delay:200});
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
  // Stage only the room/starting position. All production, publishing and
  // rhythm scoring below run through the actual Studio controls.
  await page.evaluate(() => {
    const {session} = window.__TGG_WORLD__;
    session.enterScene('scene-studio',{spawn:{x:0,z:1.4,heading:0}});
    session.debugSetHour(18.25);
  });
  await scene('scene-studio');
  await prompt('Press E to open the recording console');
  await page.keyboard.press('e',{delay:150});
  const desk = page.getByRole('dialog',{name:'TGG Studio console'});
  await desk.waitFor();
  console.log('ACT2 recording console open at Studio 808');
  const wav=Buffer.alloc(44+8000*2);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40);
  for(let i=0;i<8000;i++) wav.writeInt16LE(Math.round(Math.sin(i/10)*600),44+i*2);
  await desk.locator('input[type=file]').setInputFiles({name:'original-qa-tone.wav',mimeType:'audio/wav',buffer:wav});
  await button('Release…').click();
  await desk.getByLabel('Release title').fill('Blue Orbit QA');
  await button('Release it').click();
  const track=await page.evaluate(()=>window.__TGG_WORLD__.save.world.music.tracks.at(-1));
  assert.equal(track.title,'Blue Orbit QA');
  assert.equal(track.status,'released');
  console.log('ACT2 released synthetic QA track');
  await page.locator('[data-studio-video-launch]').tap();
  const movie=page.locator('dialog[data-surreal-video]');
  await movie.waitFor();
  assert.equal(await movie.getAttribute('data-render'),'mobile-low');
  assert.equal(await movie.getAttribute('data-motion'),'still');
  await movie.locator('button[data-video-stage="zero-gravity-turntable"]').tap();
  await movie.locator('[data-next-cue]').waitFor();
  // A timing bot consumes the authored cue read-outs and sends the same pad
  // clicks a player sends. It does not write to the score or save.
  await page.evaluate(() => {
    const movie=document.querySelector('dialog[data-surreal-video]');
    let last = null;
    const follow = () => {
      if (movie.dataset.phase!=='playing') return;
      const cue=movie.querySelector('[data-next-cue]');
      const target = Number(cue?.dataset.targetAt);
      const delay = target - performance.now();
      if (Number.isFinite(target) && target!==last && delay < 12 && delay > -145) {
        last = target;
        movie.querySelector(`[data-video-action="${cue.dataset.nextCue}"]`).click();
      }
      setTimeout(follow, Number.isFinite(delay) && target!==last && delay>15 ? Math.min(100,delay-8) : 15);
    };
    follow();
  });
  await movie.locator('[data-video-keep]').tap();
  await movie.waitFor({state:'detached'});
  const record=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.music.tracks.find(t=>t.title==='Blue Orbit QA'));
  const video = (await record()).video;
  assert.ok(video.hype > 0, JSON.stringify(video));
  assert.equal(video.dropId, 'zero-gravity-high-tops', JSON.stringify(video));
  assert.equal((await state()).scene,'scene-studio');
  const covers=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChartCovers());
  await page.evaluate(() => {
    const {session} = window.__TGG_WORLD__;
    session.enterScene('scene-neighborhood',{spawn:{x:7,z:13,heading:0}});
    session.debugSetHour(18.55);
  });
  await scene('scene-neighborhood');
  assert.deepEqual(await covers(),[], 'no canvas upload before the campaign boundary');
  await page.evaluate(() => window.__TGG_WORLD__.session.debugSetHour(19.02));
  const chester=await covers();
  assert.equal(chester.length,3);
  assert.ok(chester.every(face=>face.visible && face.title.includes('Blue Orbit QA')));
  assert.equal(chester.filter(face=>face.parent==='chester-77x').length,2);
  assert.equal(new Set(chester.map(face=>face.texture)).size,1);
  if(shot) await page.screenshot({path:shot.replace(/\.png$/, '-chester.png')});
  const withoutAward=await snapshot();
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseContinue();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.profile?.name==='Jordan Tour QA');
  assert.equal((await record()).video.dropId,'zero-gravity-high-tops');
  assert.equal((await snapshot()).cash,withoutAward.cash);
  if((await state()).scene!=='scene-family-home') await page.evaluate(()=>window.__TGG_WORLD__.session.enterScene('scene-family-home'));
  await scene('scene-family-home');
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    session.applyDisplayProfile('mobile-low',{silent:true});
    session.debugSetHour(19.2);
  });
  console.log('ACT2 Studio release, touch video, outfit, Continue, and Chester billboard/bus passed');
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
  const clt=await covers();
  assert.equal(clt.length,3);
  assert.ok(clt.every(face=>face.visible && face.title.includes('Blue Orbit QA')));
  assert.equal(new Set(clt.map(face=>face.texture)).size,1);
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
  await chooseContinue();
  await scene(HUB_SCENE);await stage('hub-scheduled');
  await interact('stage','run the scheduled soundcheck','hub-checked');
  await openTours();
  await page.getByTestId('stadium-open').tap();
  const director=page.locator('.w-stadium-director');
  await director.waitFor();
  assert.equal(await director.locator('[data-stage-preview]').getAttribute('data-effects'),'static');
  await director.locator('[data-stage-lights]').selectOption('amber-gold');
  await director.locator('[data-stage-pyro]').selectOption('fountain');
  await director.locator('[data-stage-save]').tap();
  await director.locator('[data-stage-start]').tap();
  for (const cue of ['lights','crowd','lights','crowd','finale']) {
    await director.locator('[data-stage-prompt][data-phase=live]').waitFor();
    await director.locator(`[data-stage-cue="${cue}"]`).tap();
  }
  await director.locator('[data-stage-receipt]').waitFor();
  assert.match(await director.locator('[data-stage-receipt]').innerText(),/5\/5 calls.*100% crowd hype/);
  await director.locator('[data-stage-close]').tap();
  await page.getByRole('dialog',{name:'Phone',exact:true}).waitFor();
  await button('Close phone').tap();
  await page.getByRole('dialog',{name:'Phone',exact:true}).waitFor({state:'hidden'});

  await walk({x:0,z:0});
  await interact('hubGate','board the return flight to CLT','clt-arrivals');
  await scene(CLT_SCENE);
  await interact('arrivals','claim your bags and request pickup','clt-pickup');
  await walk({x:0,z:5.3}); await walk({x:0,z:9.7});
  await interact('pickup','take your landside pickup home','complete');
  await scene('scene-family-home');
  await page.reload({waitUntil:'domcontentloaded'});
  await chooseContinue();
  await scene('scene-family-home'); await stage('complete');
  const after=await snapshot();
  assert.deepEqual({id:after.id,cash:after.cash,progress:after.progress},{id:before.id,cash:before.cash,progress:before.progress});
  assert.equal(after.tour.completedCount,1);
  assert.equal(after.tour.hub,'tokyo');
  assert.equal(after.tour.flight,flight);
  assert.equal(after.tour.soundcheck,'evening');
  assert.equal(after.tour.stadium.receipt.hits,5);
  assert.equal(after.tour.stadium.config.light,'amber-gold');
  assert.equal(after.tour.stadium.config.pyro,'fountain');
  assert.equal((await record()).video.dropId,'zero-gravity-high-tops');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'untouched regular save');
  assert.deepEqual(errors,[]);
  assert.deepEqual(outside,[]);
  console.log('TGG_ACT2_BATCH_A_PROOF '+JSON.stringify({scene:'scene-family-home',flight,hub:'tokyo',normalContinue:true,
    outbound:true,return:true,venueSoundcheck:true,unchangedCashAndProgress:true,externalRequests:outside.length}));
} catch (error) {
  console.error('ACT2 failed', error, { errors, outside });
  if (shot) await page.screenshot({ path:shot.replace(/\.png$/, '-failure.png'), timeout:5000 }).catch(()=>{});
  throw error;
} finally {
  await browser.close();
}
