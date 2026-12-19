// Local QA career only. Drive the actual session's walking solver with a
// simulated Xbox stick; never dispatch a cast checkpoint or edit progress.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [address,out]=process.argv.slice(2),url=new URL(address);
assert.equal(url.origin,`http://127.0.0.1:${url.port}`);
await mkdir(out,{recursive:true});
const marker='ordinary-career-untouched-bowser-trunk-test';
const qa='tgg-world:qa:family-house:saves:v1';
const {save}=createCareerSave({profile:{id:'bowser-trunk-test-qa',name:'Jordan',nickname:'Local',cash:1400,careerId:'producer'}});
save.world.hour=12;save.world.timeOfDay='day';
save.world.entry={...save.world.entry,stage:'chester',starterGaragePending:false};
save.settings={...save.settings,displayProfile:'mobile-low',sound:true,reducedMotion:true};
const storage=new Map();
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:-165,y:.006,z:-123.2,heading:0},vehicle:{id:'family-sedan',x:-155,z:-115.5,heading:0},seatId:null}),
{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
const context=await browser.newContext({viewport:{width:880,height:520},storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[{name:qa,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:marker}]},
]}});
await context.addInitScript(()=>{
  window.bowserToneStarts=[];
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){
    if(this.type==='sine'&&[32,48].includes(this.frequency.value))window.bowserToneStarts.push(this.frequency.value);
    return start.apply(this,args);
  };
  window.bowserPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.bowserPad]});
});
const page=await context.newPage();page.setDefaultTimeout(60_000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const snapshot=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress);
// The menu poll is throttled to 70 ms even on a 60 Hz display.
const frames=()=>page.evaluate(()=>new Promise(resolve=>{const start=performance.now();const frame=t=>t-start<100?requestAnimationFrame(frame):resolve();requestAnimationFrame(frame);}));
const dialog=page.locator('.w-dialogue[data-pad-choice]');
async function press(index,until){
  if((index===2||index===0)&&await dialog.isVisible())
    await page.locator('.w-dialogue[data-pad-choice][data-pad-ready]').waitFor();
  const set=pressed=>page.evaluate(([n,on])=>Object.assign(window.bowserPad.buttons[n],{pressed:on,value:Number(on)}),[index,pressed]);
  await set(true);try{if(until)await until();else await frames();}finally{await set(false);await frames();}
}
async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood');
  await page.locator('.w-loadscreen').waitFor({state:'hidden'});
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();});
}
async function walk(x,z){
  for(let attempt=0;attempt<12;attempt++){
    const pose=await page.evaluate(({x,z})=>{
      const s=window.__TGG_WORLD__.session;
      for(let i=0;i<24;i++){
        const p=s.debugPose().player,gap=Math.hypot(x-p.x,z-p.z);
        if(gap<.21)break;
        s.debugFace(Math.atan2(x-p.x,z-p.z));
        window.bowserPad.axes[1]=gap<.7?-.54:-1;s.debugTick(.042);
      }
      window.bowserPad.axes[1]=0;s.debugTick(.042);
      return s.debugPose();
    },{x,z});
    assert.equal(pose.scene,'scene-neighborhood');
    if(Math.hypot(pose.player.x-x,pose.player.z-z)<.29)return;
    await frames();
  }
  assert.fail('Jordan could not walk to '+x+','+z);
}
const open=label=>press(2,()=>dialog.getByRole('button',{name:label,exact:true}).waitFor());
const close=()=>dialog.waitFor({state:'hidden'});
async function choose(label){
  const option=dialog.getByRole('button',{name:label,exact:true});
  for(let i=0;i<6;i++){
    if(await option.evaluate(el=>el===document.activeElement)){await press(2,close);return;}
    const current=await page.evaluate(()=>document.activeElement.textContent.trim());
    await press(13,()=>page.waitForFunction(text=>document.activeElement.textContent.trim()!==text,current));
  }
  assert.fail('Xbox focus did not reach: '+label);
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
  await walk(-164.32,-122.1);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().actors.some(a=>a.id==='bowser'&&a.authored));
  await open('Start the 32 Hz Trunk Test');await press(1,close);
  assert.equal((await snapshot()).active,null);
  await open('Start the 32 Hz Trunk Test');await choose('Start the 32 Hz Trunk Test');
  assert.equal((await snapshot()).active.step,0);
  const vehicle=await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  assert.ok(Math.hypot(vehicle.x+155,vehicle.z+115.5)<.65,JSON.stringify(vehicle));
  await walk(-163.15,-124.7);await walk(-161,-124.7);
  const prompt=page.locator('.w-prompt:not(.hidden)');
  await prompt.getByText(/Open the demo trunk/).waitFor();
  await press(2,()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().bowserDemo?.open>0));
  const waitStep=n=>page.waitForFunction(n=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.active?.step===n,n);
  await waitStep(1);
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,')&&frame.length>6000);
  await writeFile(out+'/bowser-open-trunk.png',Buffer.from(frame.split(',')[1],'base64'));
  for(const [label,hz,step] of [['A',48,2],['B',32,3]]){
    await prompt.getByText(new RegExp('Measure test '+label)).waitFor();
    await press(2,()=>prompt.getByText(new RegExp('Measuring test '+label+'.*'+hz+' Hz')).waitFor());
    await waitStep(step);
  }
  assert.deepEqual(await page.evaluate(()=>window.bowserToneStarts),[48,32]);
  await walk(-163.15,-124.7);await walk(-164.32,-122.1);
  await open('Choose test A · 48 Hz');await choose('Choose test A · 48 Hz');
  assert.equal((await snapshot()).active.step,3);
  await open('Choose test B · 32 Hz');await choose('Choose test B · 32 Hz');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.redeemed['tgg-cast-1086:bowser']===true);
  const progress=await snapshot();
  assert.deepEqual(await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState()),vehicle);
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  assert.deepEqual(await snapshot(),progress);
  await open('Read your bass meter cue card');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),marker);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({progress,inputs:'simulated Xbox X/B/D-pad and normal walking solver',originalToneHz:[48,32],actualTrunkOpened:true,regularSlotUntouched:true,playerVehicleUnchanged:true,errors},null,2));
  console.log('PASS Bowser: Xbox, real demo trunk lift, visual 48/32 Hz readings, wrong/right choice and Continue; career vehicle unchanged');
}finally{await browser.close();}
