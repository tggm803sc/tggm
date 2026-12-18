import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, SAVE_FORMAT, SAVE_VERSION } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:48918/world.html');
assert.equal(url.hostname,'127.0.0.1','Use disposable loopback only.');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM||undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-zygote','--single-process']});
const context=await browser.newContext({viewport:{width:1100,height:760},reducedMotion:'reduce',serviceWorkers:'block'});
const outside=[],errors=[];
await context.route('**/*',route=>{
  const request=new URL(route.request().url());
  if(request.origin===url.origin||['data:','blob:'].includes(request.protocol))return route.continue();
  outside.push(request.origin);return route.abort();
});
const page=await context.newPage();
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(70_000);
const exact=name=>page.getByRole('button',{name,exact:true});
const ready=()=>page.waitForFunction(()=>window.__TGG_WORLD__?.session && window.__TGG_WORLD__?.save?.profile?.name==='Awards QA');
const resume=async()=>{
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue\b/i}).first().click({noWaitAfter:true});
  await ready();
  console.log('Career ready');
};
const scene=async id=>{
  await page.evaluate(id=>window.__TGG_WORLD__.session.enterScene(id),id);
  await page.waitForFunction(id=>window.__TGG_WORLD__?.session.debugPose().scene===id,id);
};
const app=page.locator('[data-music-awards]');
const open=async()=>{
  await page.keyboard.press('p');
  const phone=page.getByRole('dialog',{name:'Phone',exact:true});
  await phone.waitFor();
  const home=phone.getByRole('button',{name:'Phone home',exact:true});
  if(!await phone.getByRole('button',{name:'TGG Top 40',exact:true}).isVisible())await home.click();
  await phone.getByRole('button',{name:'TGG Top 40',exact:true}).click();
  await app.waitFor();
};
const cash=()=>page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
try{
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Awards QA'}),backgroundId:'graft',careerId:'producer'});
  const initial=skipMovingDay(createCareerSave({profile}).save).save;
  initial.settings.profile='mobile-low';
  initial.settings.displayProfile='mobile-low';
  initial.settings.reducedMotion=true;
  initial.settings.sound=false;
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.evaluate(value=>localStorage.setItem('tgg-world:saves:v1',JSON.stringify(value)),{
    format:SAVE_FORMAT,version:SAVE_VERSION,slots:[{...initial,revision:1}],
  });
  await resume();
  await scene('scene-venue-studio-808');
  assert.deepEqual(await page.evaluate(()=>window.__TGG_WORLD__.session.debugMusicPlaques()),[]);
  await open();
  assert.equal(await app.locator('[data-music-rank]').count(),40);
  assert.equal(await app.getByText(/Your release/).count(),0);
  await exact('Close phone').click();
  // Populate only this temporary browser's current career prerequisites.
  await page.evaluate(()=>{
    const key='tgg-world:saves:v1', index=JSON.parse(localStorage.getItem(key));
    const save=index.slots.find(slot=>slot?.profile?.name==='Awards QA');
    save.world.day=27;save.world.hour=19;
    save.world.music={tracks:[{id:'master-qa',title:'Queen City Nights',status:'released',percent:100,
      release:{day:1,channel:'independent',rate:100},revenue:{streams:10_010_000,streamDays:[{day:26,streams:26000}]}}]};
    save.world.life={...save.world.life,storefronts:{properties:{'uptown-penthouse':{business:'residence',purchaseDay:3,paidThrough:27,lifetime:0}}}};
    save.revision+=100;
    localStorage.setItem(key,JSON.stringify(index));
  });
  await resume();
  const expected=['gold','platinum','diamond'];
  for(const [id,x,z] of [['scene-venue-studio-808',-12.58,4],['scene-storefront-uptown-penthouse',-5.72,.35]]){
    await scene(id);
    assert.deepEqual(await page.evaluate(()=>window.__TGG_WORLD__.session.debugMusicPlaques()),expected);
    await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugObserve({x:x+3,y:1.96,z,tx:x,ty:1.96,tz:z}),{x,z});
    if(process.env.TGG_AWARDS_SHOTS) await page.screenshot({path:process.env.TGG_AWARDS_SHOTS+'/'+id+'.png'});
  }
  await open();
  await app.getByText('Queen City Nights · Awards QA · 26,000 streams · Your release',{exact:true}).waitFor();
  await app.getByText('Nominated: Queen City Nights',{exact:true}).waitFor();
  assert.equal(await exact('Walk on stage').count(),0);
  await exact('Close phone').click();
  await scene('scene-venue-the-crown');
  await open();
  const before=await cash();
  await exact('Walk on stage').click();
  await exact('On the name call').click();
  // Reopen through ordinary Continue mid-ceremony. Scene staging only places
  // the player back in The Crown, and does not create or resume the cue.
  await resume();
  await scene('scene-venue-the-crown');
  await open();
  await exact('The studio crew').click();
  await exact('From Chester, with love').click();
  await app.getByText('Record of the Year winner',{exact:true}).waitFor();
  assert.equal(await cash(),before+300);
  await resume();
  await scene('scene-venue-the-crown');
  await open();
  await app.getByText('Record of the Year winner',{exact:true}).waitFor();
  assert.equal(await cash(),before+300);
  assert.equal(await exact('Walk on stage').count(),0);
  assert.deepEqual(outside,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: real phone chart; three mounted plaques in both actual scenes; three playable Crown cues; mid-ceremony and post-settlement Continue; +300 once; no external requests.');
}finally{await browser.close();}
