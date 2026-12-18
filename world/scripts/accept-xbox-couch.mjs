/** World couch acceptance. Only a simulated standard Gamepad drives UI and
 * actions. Disposable checkpoints shorten the trip, not the input path. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { CHESTER_COURT } from '../src/world/game/streetball-venues.js';
import { FAMILY_GARAGE_START } from '../src/world/game/family-driveway-link.js';

const [url='http://127.0.0.1:8947/world.html',out='../.proof/evidence']=process.argv.slice(2);
const host=new URL(url);
assert(host.protocol==='http:'&&['127.0.0.1','localhost'].includes(host.hostname),'Use a disposable, isolated loopback build.');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const ctx=await browser.newContext({viewport:{width:760,height:520},serviceWorkers:'block',reducedMotion:'reduce'});
const page=await ctx.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
await ctx.route('**/*',r=>new URL(r.request().url()).origin===host.origin ? r.continue() : r.abort());
await page.addInitScript(()=>{
  window.__TGG_GEO__=false;
  window.__padQA={
    pad:{index:0,id:'Xbox standard synthetic fixture',connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))},
    trusted:[],
    cursorClicks:[],
  };
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__padQA.pad]});
  for (const type of ['keydown','pointerdown','mousedown','touchstart']) {
    window.addEventListener(type,e=>{if(e.isTrusted)window.__padQA.trusted.push(type);},true);
  }
  window.addEventListener('click',e=>{
    if(e.clientX>0&&e.clientY>0)window.__padQA.cursorClicks.push({text:e.target.getAttribute('aria-label')||e.target.textContent,synthetic:!e.isTrusted});
  },true);
  localStorage.setItem('tgg-world:saves:v1','leave the real slot alone');
});
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:60000});
const frames=(n=1)=>page.evaluate(n=>new Promise((resolve,reject)=>{
  const deadline=setTimeout(()=>reject(Error('No rendered controller frame in 15 seconds.')),15000);
  function next(){if(--n<0){clearTimeout(deadline);resolve();}else requestAnimationFrame(next);}
  requestAnimationFrame(next);
}),n);
const press=(index,value)=>page.evaluate(([i,v])=>{
  const b=window.__padQA.pad.buttons[i];b.value=v;b.pressed=v>.5;
},[index,value]);
const axes=(x,y,u=0,v=0)=>page.evaluate(a=>{window.__padQA.pad.axes=a;},[x,y,u,v]);
async function tap(button) {await press(button,1);await frames();await press(button,0);await frames();}
const focusName=()=>page.evaluate(()=>{
  const el=document.activeElement;
  return (el?.getAttribute('aria-label')||el?.textContent||'').trim().replace(/\s+/g,' ');
});
async function focusMatch(pattern,limit=38) {
  const seen=[];
  for(let n=0;n<limit;n++){
    const name=await focusName();
    if(pattern.test(name)){console.log('FOCUS',name,'via',n,'pad presses');return name;}
    seen.push(name.slice(0,78));
    if(n%7===6)console.log('FOCUS_TRAVEL',pattern,JSON.stringify(seen.slice(-7)));
    await tap(13);
  }
  throw Error('Controller focus did not reach '+pattern+'; saw '+JSON.stringify(seen));
}
async function clickWithStick(selector) {
  const result = await page.evaluate(selector=>new Promise(resolve=>{
    const get=()=>document.querySelector(selector)?.getBoundingClientRect();
    const target=get();
    if(!target||target.top<0||target.bottom>innerHeight||target.left<0||target.right>innerWidth){
      resolve(false);return;
    }
    const axes=window.__padQA.pad.axes;
    const deadline=performance.now()+3500;
    function frame(){
      const cursor=document.querySelector('.w-pad-cursor:not([hidden])');
      const current=cursor?.getBoundingClientRect()||document.activeElement?.getBoundingClientRect();
      const rect=get();
      if(!rect||performance.now()>deadline){axes[2]=axes[3]=0;resolve(false);return;}
      const dx=rect.left+rect.width/2-(current?.width?current.left+current.width/2:innerWidth/2);
      const dy=rect.top+rect.height/2-(current?.height?current.top+current.height/2:innerHeight/2);
      if(cursor&&Math.hypot(dx,dy)<5){
        axes[2]=axes[3]=0;resolve(true);return;
      }
      const scale=(delta)=>Math.abs(delta)<2?0:Math.sign(delta)*Math.min(1,.24+Math.abs(delta)/100);
      axes[2]=scale(dx);axes[3]=scale(dy);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }),selector);
  if(!result)return false;
  await tap(0);
  return true;
}

try{
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await wait(()=>document.querySelector('.w-menu')&&document.body.classList.contains('w-controller'));
  assert.match(await focusName(),/^Start a New Life$/i);
  // Reticle activation sends one coordinate-derived app click, not a CDP
  // mouse press. One short right-stick movement stays inside the focused card.
  await axes(0,0,.31,0);await frames(2);await axes(0,0);
  await wait(()=>document.querySelector('.w-pad-cursor.is-target:not([hidden])'));
  await tap(0);
  await wait(()=>document.querySelector('.w-creation[data-step="look"]'));
  assert.deepEqual(await page.evaluate(()=>window.__padQA.cursorClicks.filter(e=>e.text==='Start a New Life')),[{text:'Start a New Life',synthetic:true}]);
  console.log('TITLE_CURSOR_PASS');

  // Xbox-only text entry: open the game keyboard and cancel its disposable
  // draft. Creation already has the valid default name Jordan.
  if (!await clickWithStick('input[aria-label="Character name"]')) {
    await focusMatch(/^Character name$/i);
    await tap(0);
  }
  await wait(()=>document.querySelector('.w-pad-keyboard'));
  console.log('CREATOR_SOFT_KEYBOARD_OPEN');
  await tap(0);await wait(()=>document.querySelector('.w-pad-keyboard output')?.textContent==='Jordan1');
  await tap(1);await wait(()=>!document.querySelector('.w-pad-keyboard'));
  assert.equal(await page.locator('input[aria-label="Character name"]').inputValue(),'Jordan');
  await tap(5);
  await wait(()=>document.querySelector('.w-creation[data-step="background"]'));
  console.log('CREATOR_BACKGROUND');
  await tap(0);await tap(5);
  await wait(()=>document.querySelector('.w-creation[data-step="origin"]'));
  await tap(5);
  await wait(()=>document.querySelector('.w-creation[data-step="career"]'));
  console.log('CREATOR_CAREER');
  await focusMatch(/Music Producer/i);
  await tap(0);await tap(5);
  await wait(()=>document.querySelector('.w-creation[data-step="confirm"]'));
  await tap(9);
  await wait(()=>document.querySelector('.w-showroom'));
  console.log('CREATOR_SHOWROOM');
  await focusMatch(/Meridian Horizon/i);
  await tap(0);
  if(await page.locator('.w-showroom').isVisible()){
    await focusMatch(/Get in|Select|Start|Drive|Confirm|Take/i);
    await tap(0);
  }
  await wait(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-family-home');
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()) { await focusMatch(/skip/i);await tap(0); }
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'leave the real slot alone');
  console.log('CHARACTER_AND_SHOWROOM_PASS');

  // Disposable stage only: place the actor beside the actual parked sedan.
  // Enter, motor controls, camera and exit all execute via gamepad.
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x-1.45,z,0), FAMILY_GARAGE_START);
  await wait(()=>document.querySelector('.w-prompt:not(.hidden)')?.textContent.match(/get in|enter.*(vehicle|car)/i));
  await tap(2);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await tap(3);
  await wait(()=>window.__TGG_WORLD__.session.debugVehicleCameraFrame().mode==='hood');
  // Start near the marked exit, preserving the same driver and actual sedan.
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugDrive({x:12.2,z:10.25,heading:0,speed:1.5}));
  await press(7,.82);
  await wait(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood');
  await press(7,0);
  await press(1,1);
  await wait(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.2);
  await press(1,0);
  await tap(0);
  await wait(()=>window.__TGG_WORLD__.session.debugPose().mode==='foot');
  console.log('CAR_TRIGGER_AND_EXIT_PASS');

  await tap(3); await wait(()=>document.querySelector('.w-phone:not([hidden])'));
  await focusMatch(/garage|your ride|ride & garage/i);
  await tap(0);
  await wait(()=>document.querySelector('.w-phone .w-phone-tab[aria-selected="true"]'));
  await tap(5);
  await tap(1);
  await wait(()=>!document.querySelector('.w-phone:not([hidden])'));
  await tap(9);
  await wait(()=>document.querySelector('.w-pause:not([hidden])'));
  await tap(1);
  await wait(()=>!document.querySelector('.w-pause:not([hidden])'));
  console.log('PHONE_SHOULDERS_AND_PAUSE_PASS');

  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),CHESTER_COURT);
  await wait(()=>document.querySelector('.w-prompt:not(.hidden)')?.textContent.includes('Chester Park'));
  await tap(2);
  await wait(()=>document.querySelector('dialog.s4-court[open]'));
  await focusMatch(/^Play 1v1$/i);await tap(0);
  await wait(()=>document.querySelector('dialog.s4-court[data-world-pad-mode="court-play"] [data-actor]'));
  await press(2,1);
  await wait(()=>document.querySelector('.s4-court progress')?.value>.1);
  await press(2,0);
  await wait(()=>/Release|Contested|Shot up/i.test(document.querySelector('[data-streetball-status]')?.textContent||''));
  await page.screenshot({path:join(out,'xbox-couch-court.png')});
  await tap(9);await wait(()=>document.querySelector('.s4-court[data-world-pad-mode="court-paused"]'));
  await tap(1);await wait(()=>document.querySelector('.s4-court[data-world-pad-mode="court-play"]'));
  assert.deepEqual(await page.evaluate(()=>window.__padQA.trusted),[]);
  assert.deepEqual(errors,[]);
  console.log('XBOX_COUCH_FRESH_CAREER_PASS — no trusted mouse, touch or keyboard events; QA staged car and court approach.');
}catch(error){
  const state=await page.evaluate(()=>({
    step:document.querySelector('.w-creation')?.dataset.step,
    focus:document.activeElement?.getAttribute('aria-label')||document.activeElement?.textContent?.slice(0,80),
    keyboard:document.querySelector('.w-pad-keyboard output')?.textContent,
    prompt:document.querySelector('.w-prompt')?.textContent,
    errors:window.__padQA.trusted,
  })).catch(()=>null);
  console.error('COUCH_CHECK_FAILED',JSON.stringify(state),errors,error);
  throw error;
}finally{
  await browser.close();
}
