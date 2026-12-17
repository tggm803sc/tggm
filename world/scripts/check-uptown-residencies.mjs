import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave } from '../src/world/save.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { UPTOWN_CLUBS, uptownDoor, UPTOWN_PROMOTER_DESK, UPTOWN_VIP_DOOR } from '../src/world/uptown-club-catalog.js';

const [entry,shot]=process.argv.slice(2);
assert.ok(entry,'Supply the disposable loopback World entry URL');
const url=new URL(entry);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Run only on loopback with the QA build');
const { save:fixture }=createCareerSave({
  profile:{id:'uptown-residency-qa',name:'Jordan Uptown QA',careerId:'music-producer',cash:400,
    reputation:0,xp:0,avatar:defaultAvatarConfig()},
  stage:'chester',
});
const saveKey='tgg-world:qa:act2-batch-a:saves:v1';
fixture.world.day=8;
fixture.world.hour=23.15;
fixture.world.entry.starterGaragePending=false;
// These fixtures are older releases. Record their already-earned introductions
// so a natural midnight does not fire unrelated first-release story notices.
fixture.world.story.flags={'press-house-introduced':true,'crown-invited':true};
fixture.world.position={version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:7,z:13,y:0,heading:0},vehicle:null,seatId:null};
fixture.world.music={tracks:[
  {id:'uptown-qa-warm',title:'After Midnight QA',status:'released',percent:94,audience:180,release:{day:4}},
  {id:'uptown-qa-close',title:'Porch Light QA',status:'released',percent:92,audience:165,release:{day:3}},
]};
fixture.settings.reducedMotion=true;
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1'?['--no-zygote','--single-process']:[])],
});
const context=await browser.newContext({
  viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,
  reducedMotion:'reduce',serviceWorkers:'block',
});
const page=await context.newPage();
const errors=[],external=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',route=>{
  const req=new URL(route.request().url());
  if (['http:','https:'].includes(req.protocol)&&req.origin!==url.origin) {
    external.push(req.origin);return route.abort();
  }
  return route.continue();
});
await context.addInitScript(({fixture,saveKey})=>{
  if(!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,JSON.stringify({
    format:'tgg-world-save',version:1,slots:[fixture],
  }));
  if(!localStorage.getItem('tgg-world:saves:v1')) localStorage.setItem('tgg-world:saves:v1','original career untouched');
},{fixture,saveKey});
page.setDefaultTimeout(60000);

const button=(name)=>page.getByRole('button',{name,exact:typeof name==='string'});
const state=()=>page.evaluate(()=>window.__TGG_WORLD__?.session?.debugPose?.());
const scene=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugPose()?.scene===id,id);
const prompt=(test)=>page.waitForFunction(text=>
  document.querySelector('.w-prompt:not(.hidden) .w-prompt-label')?.textContent?.includes(text),test);
const receipt=id=>page.evaluate(id=>window.__TGG_WORLD__.save.world.venues[id]?.residency,id);
const bank=()=>page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const act=touch=>touch?page.locator('.w-prompt:not(.hidden)').tap():page.keyboard.press('e',{delay:120});
const go=async id=>{
  const door=uptownDoor(UPTOWN_CLUBS.find(c=>c.id===id));
  // Position fixture only: start at the sidewalk following the regional route.
  // The front door, club, promoter, stage, crowd calls and VIP door use ordinary inputs.
  await page.evaluate(door=>window.__TGG_WORLD__.session.enterScene('scene-district',{
    spawn:{x:door.x,z:door.z+5.6,heading:Math.PI},
  }),door);
  await scene('scene-district');
  await walk({x:door.x,z:door.z+1.9},1.0);
};
async function walk(point,within=.9) {
  await page.locator('.w-game canvas').first().focus();
  for(let i=0;i<16;i++) {
    const {player:p}=await state();
    if(Math.hypot(p.x-point.x,p.z-point.z)<=within)return;
    const target=Math.atan2(point.x-p.x,point.z-p.z);
    const delta=wrap(target-p.yaw-p.orbitYaw);
    if(Math.abs(delta)>.21) {
      const turn=delta>0?'a':'d';
      await page.keyboard.down(turn);
      try {
        await page.waitForFunction(t=>{
          const {player}=window.__TGG_WORLD__.session.debugPose();
          const q=t-player.yaw-player.orbitYaw;
          return Math.abs(Math.atan2(Math.sin(q),Math.cos(q)))<.21;
        },target,{timeout:14000});
      } finally { await page.keyboard.up(turn); }
    }
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({point,within})=>{
        const {player}=window.__TGG_WORLD__.session.debugPose();
        if(Math.hypot(player.x-point.x,player.z-point.z)<=within)return true;
        const delta=Math.atan2(point.x-player.x,point.z-player.z)-player.yaw-player.orbitYaw;
        return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))>.6;
      },{point,within},{timeout:22000});
    } finally { await page.keyboard.up('w'); }
  }
  assert.fail(`Could not walk to ${JSON.stringify(point)} from ${JSON.stringify((await state())?.player)}`);
}
async function openMap() {
  await page.locator('button[title="Phone (P)"]').tap();
  const home=page.locator('button.w-home-app[data-app=map]:not(.is-dock)');
  if(await home.isVisible()) await home.tap();
  else if(!await page.getByRole('region',{name:'Uptown Charlotte club residencies'}).isVisible()) {
    await page.getByRole('tab',{name:/Map/}).tap();
  }
  await page.getByRole('region',{name:'Uptown Charlotte club residencies'}).waitFor();
}
async function setlist(handle,touch,resident=false) {
  await walk(UPTOWN_PROMOTER_DESK);
  await prompt('Press E to talk residency with '+handle.promoter);
  await act(touch);
  const choose=async name=>touch?button(name).tap():button(name).click();
  await choose(resident?'Plan tonight’s residency':'Audition for a residency');
  await choose(/^After Midnight QA ·/);
  await choose(/^Porch Light QA ·/);
  await choose(/^Finish set · 2 songs/);
  await walk({x:0,z:-3.15},.75);
  await prompt('Press E to play your Uptown set');
}
async function finishShow(handle,touch) {
  const bankBefore=await bank();
  const old=await receipt(handle.id);
  await act(touch);
  await prompt('drop · “After Midnight QA”');
  await act(touch);
  await prompt('drop · “Porch Light QA”');
  await act(touch);
  await page.waitForFunction(({id,night})=>{
    const show=window.__TGG_WORLD__?.save.world.venues[id]?.residency?.last;
    return show && show.night!==night;
  },{id:handle.id,night:old?.lastNight??null});
  const result=(await receipt(handle.id)).last;
  assert.ok(result.success,JSON.stringify(result));
  assert.equal(result.hits,2);
  assert.equal(await bank(),bankBefore+result.cash);
  return result;
}
const chooseContinue=()=>button(/^continue\b/i).first().click();
try {
  await page.goto(entry,{waitUntil:'domcontentloaded'});
  await chooseContinue();
  await scene('scene-neighborhood');
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  await openMap();
  await button('Route to Afterline').tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugPose()?.navigation?.pendingVenue==='afterline');
  if(await button('Close phone').isVisible()) await button('Close phone').tap();
  console.log('UPTOWN Chester Map route pinned');
  const originals=await page.evaluate(()=>JSON.stringify(window.__TGG_WORLD__.save.world.story));
  for (const [index,club] of UPTOWN_CLUBS.entries()) {
    const touch=index===1;
    await go(club.id);
    console.log(`UPTOWN approached ${club.name}`);    if(index===0){
      await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(13));
      await prompt(club.name+' is closed');
    }
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(23.15));
    await prompt('Press E to enter '+club.name);
    await act(touch);
    await scene('scene-venue-'+club.id);
    console.log(`UPTOWN entered ${club.name}`);    // VIP advertises the real gate; new guests cannot open it.
    await walk({x:6.1,z:.65});
    await walk({x:6.18,z:-2.84},.55);
    await prompt('VIP backstage · earn a residency');
    await setlist(club,touch);
    console.log(`UPTOWN prepared set at ${club.name}`);
    const won=await finishShow(club,touch);
    console.log(`UPTOWN finished set at ${club.name}`);
    assert.equal(won.earnedVIP,true);
    assert.equal(won.cash,club.auditionPay);
    await walk({x:6.15,z:-2.82},.55);
    await prompt('Press E to unlock VIP backstage');
    await act(touch);
    await walk({x:9.9,z:-2.85},.55);
    await walk({x:10.3,z:-4.65},.55);
    await prompt(club.greenRoom);
    if(shot) await page.screenshot({path:shot.replace(/\.png$/, '-'+club.id+'.png')});
    // The official Continue restores the saved exterior position and the
    // residency ledger; it never resurrects transient stage progress.
    await page.reload({waitUntil:'domcontentloaded'});
    await chooseContinue();
    await scene('scene-district');
    assert.deepEqual((await receipt(club.id)).last,won);
    console.log('UPTOWN AUDITION '+JSON.stringify({name:club.name,input:touch?'touch':'keyboard',score:won.score,vip:true,continued:true}));
  }
  // Next night's date is staged, but another actual physical performance must
  // earn the recurring resident payout. The existing clock does the midnight check.
  const after=UPTOWN_CLUBS[0];
  const originalNight=(await receipt(after.id)).lastNight;
  await go(after.id);
  await page.evaluate(day=>{
    const session=window.__TGG_WORLD__.session;
    session.debugSetDay(day);
    session.debugSetHour(23.15);
  },originalNight);
  await prompt('Press E to enter '+after.name);
  await act(false);
  await scene('scene-venue-'+after.id);
  await walk(UPTOWN_PROMOTER_DESK);
  await prompt('Press E to talk residency');
  await act(false);
  await page.getByText(/already on tonight’s sheet/).first().waitFor();
  await button('Step away').click();
  await page.evaluate(day=>{
    const session=window.__TGG_WORLD__.session;
    session.debugSetDay(day);
    session.debugSetHour(23.15);
  },originalNight+1);
  await setlist(after,false,true);
  const resident=await finishShow(after,false);
  assert.equal(resident.earnedVIP,false);
  assert.equal(resident.cash,after.residencyPay);
  assert.equal((await receipt(after.id)).residentSets,1);
  console.log('UPTOWN RESIDENCY '+JSON.stringify({name:after.name,cash:resident.cash,night:resident.night}));
  assert.equal(await page.evaluate(()=>JSON.stringify(window.__TGG_WORLD__.save.world.story)),originals);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'original career untouched');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log('TGG_UPTOWN_PROOF '+JSON.stringify({venues:2,keyboard:true,touch:true,closedDoor:true,vipWalkIn:true,
    continue:true,sameNightBlocked:true,nextNightPaid:resident.cash,unchangedStory:true,externalRequests:0}));
} catch (error) {
  console.error('UPTOWN FAILURE',JSON.stringify({errors,external,pose:await state().catch(()=>null),
    prompt:await page.locator('.w-prompt-label').first().textContent({timeout:800}).catch(()=>null)}));
  throw error;
} finally {
  await browser.close();
}
