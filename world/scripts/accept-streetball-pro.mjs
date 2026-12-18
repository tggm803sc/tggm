import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { completeMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url=new URL(process.argv[2] || 'http://127.0.0.1:42231/world.html');
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='regular-career-streetball-qa-do-not-touch';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Pro Court QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
save.settings.displayProfile='mobile-low';
const errors=[];
const browser=await chromium.launch({
  executablePath:process.env.TGG_CHROME || undefined,
  ignoreDefaultArgs:['--disable-dev-shm-usage'],
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});

async function openCourt({mobile,scene,x,z,heading,label}) {
  const slots=new Map();
  const store={getItem:key=>slots.get(key),setItem:(key,value)=>slots.set(key,value)};
  const staged=withWorldPosition(save,{version:1,sceneId:scene,mode:'foot',
    player:{x,z,y:0,heading},vehicle:null,seatId:null});
  assert.equal(writeSave(staged,store).ok,true);
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1160,height:780},
    hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:slots.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    return target.origin===url.origin || ['blob:','data:'].includes(target.protocol) ? route.continue() : route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(40000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.addInitScript(()=>{window.__TGG_GEO__=false;});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session&&window.__TGG_WORLD__?.save?.profile,null,{timeout:75000});
  await page.evaluate(({scene,x,z,heading})=>{
    const s=window.__TGG_WORLD__.session;
    s.applyDisplayProfile('mobile-low',{silent:true});
    s.skipCinematic?.();
    s.enterScene(scene,{spawn:{x,z,heading}});
    s.debugSetHour(12);
  },{scene,x,z,heading});
  const prompt=page.getByRole('button',{name:new RegExp('Play '+label,'i')});
  await prompt.waitFor({state:'visible'});
  if(mobile) await prompt.tap(); else await page.keyboard.press('e',{delay:100});
  const dialog=page.getByRole('dialog',{name:label});
  await dialog.waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  return {context,page,dialog};
}

try {
  const desktop=await openCourt({mobile:false,scene:'scene-neighborhood',x:54,z:24.7,heading:0,label:'Chester Park Pickup'});
  await desktop.dialog.getByText('MyCareer · Badges and rep').click();
  for(const name of ['Limitless Range','Ankle Breaker','Posterizer','Clamps'])
    await desktop.dialog.getByText(name,{exact:true}).waitFor();
  await desktop.dialog.getByLabel('Signature moves').selectOption('uptown');
  await desktop.dialog.getByRole('button',{name:'Play 1v1'}).click();
  await desktop.dialog.locator('[data-actor="jordan"]').waitFor();
  assert.equal(await desktop.dialog.locator('[data-actor]').count(),2);
  assert.ok((await desktop.dialog.getAttribute('class')).includes('s4-live-3d'));
  await desktop.page.keyboard.press('j',{delay:125});
  await desktop.dialog.getByText(/Crossover · change of pace|Crossover · ankle breaker/).waitFor();
  // Release at the visible human-facing target on a rendered frame. Only DOM
  // keyup is sent here: the live simulation and UI determine the grade.
  await desktop.page.keyboard.down('Space');
  await desktop.page.evaluate(()=>new Promise(resolve=>{
    const meter=document.querySelector('.s4-court progress');
    function watch(){
      const target=Number(document.querySelector('.s4-readout').textContent.match(/Release near (\d+)%/)?.[1])/100;
      if(meter.value>=target-.028) {
        document.activeElement.dispatchEvent(new KeyboardEvent('keyup',{key:' ',bubbles:true,cancelable:true}));
        return resolve();
      }
      requestAnimationFrame(watch);
    }
    requestAnimationFrame(watch);
  }));
  await desktop.page.keyboard.up('Space');
  await desktop.dialog.getByText(/GREEN RELEASE — EXCELLENT!/).first().waitFor();
  await desktop.dialog.getByRole('button',{name:'Leave court'}).click();
  await desktop.context.close();
  console.log('Chester keyboard: progression, signature, 3D tip-off/crossover and green shot');

  const mobile=await openCourt({mobile:true,scene:'scene-district',x:-79.3,z:23,heading:Math.PI/2,label:'West End Pickup'});
  await mobile.dialog.getByRole('button',{name:'Play 3v3'}).tap();
  await mobile.dialog.locator('[data-actor="jordan"]').waitFor();
  assert.equal(await mobile.dialog.locator('[data-actor]').count(),6);
  const rect=await mobile.dialog.boundingBox();
  assert.ok(rect.width<=390 && rect.height<400,'portrait dock leaves most court visible');
  await mobile.dialog.getByRole('button',{name:'Behind-back'}).tap();
  await mobile.dialog.getByText(/Behind-the-back · change of pace|Behind-the-back · ankle breaker/).waitFor();
  const shoot=mobile.dialog.getByRole('button',{name:'Hold to shoot'});
  await shoot.scrollIntoViewIfNeeded();
  const box=await shoot.boundingBox();
  const cdp=await mobile.context.newCDPSession(mobile.page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  await mobile.page.waitForFunction(()=>document.querySelector('.s4-court progress').value>.24,null,{timeout:10000,polling:'raf'});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await mobile.dialog.locator('[data-streetball-release]:not([hidden])').waitFor();
  await mobile.context.close();
  assert.deepEqual(errors,[]);
  console.log('West End portrait touch: 3D tip-off, compact dock, behind-back and held touch release');
} finally { await browser.close(); }
