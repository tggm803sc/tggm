/** Only synthetic canvas media. Never ask the host for a real webcam. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out]=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Active Fit QA'}),backgroundId:'graft',careerId:'artist',now:10}).profile;
const raw=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const home=withWorldPosition(raw,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:-48,y:.25,z:160.8,heading:Math.PI},vehicle:null,seatId:null});
home.settings={...home.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
const map=new Map();
assert.ok(writeSave(home,{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}).ok);
const careerSentinel='unchanged real-career sentinel';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const ctx=await browser.newContext({viewport:{width:880,height:650},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:map.get(SAVE_KEY)},{name:SAVE_KEY,value:careerSentinel},
    ]}]}});
  await ctx.addInitScript(()=>{
    window.__fitMedia={calls:[],stopped:0,request:'resolve'};
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:args=>{
      const fake=window.__fitMedia;fake.calls.push(args);
      if(fake.request==='deny')return Promise.reject(new DOMException('QA blocked','NotAllowedError'));
      const canvas=document.createElement('canvas');
      canvas.width=32;canvas.height=24;
      const paint=canvas.getContext('2d');
      const stream=canvas.captureStream(12);
      let white=false;
      const draw=()=>{
        white=!white;paint.fillStyle=white?'white':'black';paint.fillRect(0,0,32,24);
      };
      draw();
      const timer=setInterval(draw,390);
      for(const track of stream.getTracks()){
        const original=track.stop.bind(track);let done=false;
        track.stop=()=>{if(!done){fake.stopped++;clearInterval(timer);done=true;}original();};
      }
      if(fake.request==='wait')return new Promise(resolve=>fake.deliver=()=>resolve(stream));
      return Promise.resolve(stream);
    },configurable:true});
  });
  const offOrigin=[],errors=[],networkWrites=[];
  await ctx.route('**/*',router=>{
    const request=router.request(),dest=new URL(request.url());
    if(request.method()!=='GET'&&request.method()!=='HEAD')networkWrites.push(request.method()+' '+dest.pathname);
    if(dest.origin===url.origin||['blob:','data:'].includes(dest.protocol))return router.continue();
    offOrigin.push(dest.origin);return router.abort();
  });
  const page=await ctx.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(33000);
  const btn=(name,within=page)=>within.getByRole('button',{name,exact:true});
  const phone=page.getByRole('dialog',{name:'Phone',exact:true});
  const fit=page.getByRole('dialog',{name:'TGG Active Fit',exact:true});
  const card=phone.getByRole('region',{name:'TGG Active Fit'});
  async function profileCard(){
    if(!await phone.isVisible())await page.keyboard.press('p');
    await phone.waitFor();
    if(!await card.isVisible()){
      await btn('Phone home',phone).click();
      await btn('Profile',phone.getByRole('group',{name:'Life apps'})).click();
    }
    await card.waitFor();
  }
  async function resume(){
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='district');
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();await profileCard();
  assert.equal(await page.evaluate(()=>window.__fitMedia.calls.length),0);
  await btn('Open Active Fit workout',card).click();await fit.waitFor();
  assert.equal(await page.evaluate(()=>window.__fitMedia.calls.length),0);
  await btn('Enable camera for this workout',fit).click();
  await fit.getByText(/Camera active locally/).waitFor();
  await page.waitForFunction(()=>document.querySelector('.active-fit-counter')?.textContent.startsWith('1 /'));
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await fit.getByText(/stopped when this page lost focus/i).waitFor();
  assert.equal(await page.evaluate(()=>window.__fitMedia.stopped),1);
  await page.evaluate(()=>window.__fitMedia.request='wait');
  await btn('Enable camera for this workout',fit).click();
  await page.waitForFunction(()=>typeof window.__fitMedia.deliver==='function');
  await page.keyboard.press('Escape');
  await fit.waitFor({state:'hidden'});
  await page.evaluate(()=>window.__fitMedia.deliver());
  await page.waitForFunction(()=>window.__fitMedia.stopped===2);
  await profileCard();await btn('Open Active Fit workout',card).click();
  await page.evaluate(()=>window.__fitMedia.request='deny');
  await btn('Enable camera for this workout',fit).click();
  await fit.getByText(/Camera unavailable/).waitFor();
  await btn('Start no-camera workout',fit).click();
  for(let i=0;i<12;i++){
    await btn('Mark one activity cue',fit).press('Enter');
    await page.waitForFunction(count=>document.querySelector('.active-fit-counter')?.textContent.startsWith(count+' /'),i+1);
    if(i<11)await page.waitForTimeout(580);
  }
  await fit.getByText('Workout saved.').waitFor();
  console.log('Mock-only camera lifecycle and no-camera workout passed');
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.world.activeFit.workouts),1);
  assert.ok(await page.evaluate(()=>window.__fitMedia.calls.every(args=>args.audio===false)));
  await btn('Close Active Fit',fit).click();await profileCard();
  // Stage only the initial walking start. The ordinary menu may choose a
  // safe fallback checkpoint when the fixture's authored position is blocked.
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(-48,160.8,Math.PI));
  await btn('Start City 100 m',card).click();
  await phone.waitFor({state:'hidden'});
  const readCity=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.activeFit.city);
  assert.equal((await readCity()).meters,0);
  await page.waitForTimeout(400);
  assert.equal((await readCity()).meters,0);
  // Simulated HUD joystick uses the same capsule and movement path as touch.
  // No pose writes, timer credit, or simulated save completions.
  await page.evaluate(async()=>{
    const {session,hud}=window.__TGG_WORLD__;
    const stick=hud.touchState;
    let direction=1;
    let rounds=0;
    const steer=()=>{
      const player=session.debugPose().player;
      if(player.x>-46.2)direction=-1;
      else if(player.x<-47.9)direction=1;
      const heading=player.yaw+player.orbitYaw;
      stick.x=-direction*.83*Math.cos(heading);
      stick.y=-direction*.83*Math.sin(heading);
    };
    try{
      stick.active=true;stick.y=0;
      // First credit must come from regular browser frames.
      const deadline=performance.now()+25000;
      while(window.__TGG_WORLD__.save.world.activeFit.city.meters<5&&performance.now()<deadline){
        steer();
        await new Promise(requestAnimationFrame);
      }
      if(window.__TGG_WORLD__.save.world.activeFit.city.meters<5)
        throw Error('No first 5 m during native browser frames: '+JSON.stringify(session.debugPose()));
      // Bound CPU/time on software Chromium by stepping the actual collision
      // solver for the remainder, without writing a pose or career receipt.
      while(window.__TGG_WORLD__.save.world.activeFit.city.stage==='walking'&&rounds<4500){
        steer();
        session.debugTick(1/40);
        if(++rounds%100===0)await new Promise(requestAnimationFrame);
      }
    }finally{stick.x=stick.y=0;stick.active=false;}
  });
  const completed=await readCity();
  assert.equal(completed.meters,100);
  assert.equal(completed.stage,'done');
  console.log('Actual Meridian capsule recorded the full City 100 m');
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),home.profile.cash);
  await page.reload({waitUntil:'domcontentloaded'});await resume();await profileCard();
  await card.getByText('City 100 m complete.').waitFor();
  assert.deepEqual(await readCity(),completed);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),careerSentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(offOrigin,[]);assert.deepEqual(networkWrites,[]);
  await page.screenshot({path:out+'/active-fit-complete.png'});
  await writeFile(out+'/active-fit.json',JSON.stringify({cameraOffByDefault:true,mockedCamera:true,
    noMicrophone:true,motionCue:true,blurAndLateCloseStopped:true,denialFallback:true,manualCues:12,
    actualDistrictFootMeters:100,first5mNativeBrowserFrames:true,remainingTimestepAccelerated:true,
    stagedStartOnly:true,simulatedHudJoystick:true,continueVerified:true,
    regularSaveUnchanged:true,offOrigin,networkWrites,errors},null,2));
  console.log('PASS mocked camera lifecycle, manual workout, 100 m physically walked, and Continue');
}finally{await browser.close();}
