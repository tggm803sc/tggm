// Disposable local Studio 808 QA career; advance progress only with gameplay input.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [address,out]=process.argv.slice(2),url=new URL(address);
assert.equal(url.origin,`http://127.0.0.1:${url.port}`);
await mkdir(out,{recursive:true});
const marker='ordinary-career-untouched-two-take-late-night';
const qa='tgg-world:qa:family-house:saves:v1';
const {save}=createCareerSave({profile:{id:'two-take-late-night-qa',name:'Jordan',nickname:'Local',cash:1400,careerId:'producer'}});
save.world.hour=21;save.world.timeOfDay='night';
save.world.entry={...save.world.entry,stage:'chester',starterGaragePending:false};
save.settings={...save.settings,displayProfile:'mobile-low',sound:true,reducedMotion:true};
const storage=new Map();
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:0,y:0,z:5.85,heading:0},vehicle:null,seatId:null}),
{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
const context=await browser.newContext({viewport:{width:880,height:520},storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[{name:qa,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:marker}]},
]}});
await context.addInitScript(()=>{
  window.treyAudioStarts=0;
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){
    if(document.querySelector('.w-sequencer'))window.treyAudioStarts++;
    return start.apply(this,args);
  };
  window.treyPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.treyPad]});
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
  const set=pressed=>page.evaluate(([n,on])=>Object.assign(window.treyPad.buttons[n],{pressed:on,value:Number(on)}),[index,pressed]);
  await set(true);try{if(until)await until();else await frames();}finally{await set(false);await frames();}
}
async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose().scene);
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
        window.treyPad.axes[1]=gap<.7?-.54:-1;s.debugTick(.042);
      }
      window.treyPad.axes[1]=0;s.debugTick(.042);
      return s.debugPose();
    },{x,z});
    assert.equal(pose.scene,'scene-venue-studio-808');
    if(Math.hypot(pose.player.x-x,pose.player.z-z)<.29)return;
    await frames();
  }
  assert.fail('Jordan could not walk to '+x+','+z);
}
async function enterStudio(){
  // Venue interiors are not world-position checkpoints. Stage through the
  // existing venue entry handler from the resumed disposable career, then
  // walk across the real room; never teleport to the collaborator or the desk.
  const current=await page.evaluate(()=>window.__TGG_WORLD__.session.debugEnterVenue('studio-808'));
  assert.equal(current,'studio-808');
  await walk(-4.38,0);
  await walk(-4.38,-2.65);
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
  await enterStudio();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().actors.some(a=>a.id==='trey-v'&&a.authored));
  await page.locator('.w-prompt:not(.hidden)').getByText(/Talk to Trey V/).waitFor();
  await open('Start Two-Take Late Night');await press(1,close);
  assert.equal((await snapshot()).active,null);
  await open('Start Two-Take Late Night');await choose('Start Two-Take Late Night');
  assert.equal((await snapshot()).active.step,0);
  const before=await page.evaluate(()=>({music:window.__TGG_WORLD__.save.world.music,releases:window.__TGG_WORLD__.save.releases}));
  async function desk(name,expectsChord){
    await open('Audition Take '+name);await choose('Audition Take '+name);
    const panel=page.getByRole('dialog',{name:new RegExp('Take '+name+'.*session')});
    await panel.waitFor();
    await page.locator('.w-sequencer[data-pad-ready]').waitFor();
    const chord=panel.getByRole('button',{name:'Chord step 5',exact:true});
    assert.equal(await chord.getAttribute('aria-pressed'),String(expectsChord));
    assert.ok(await chord.isDisabled());
    const confirm=panel.getByRole('button',{name:'Confirm audition',exact:true});
    assert.ok(await confirm.isDisabled());
    return {panel,confirm};
  }
  const cancel=await desk('A',true);
  await press(1,()=>cancel.panel.waitFor({state:'hidden'}));
  assert.equal((await snapshot()).active.step,0);
  async function finish(name,hasChord,step){
    const {panel,confirm}=await desk(name,hasChord);
    const play=panel.getByRole('button',{name:/ Play$/});
    assert.ok(await play.evaluate(el=>el===document.activeElement));
    const oscillators=await page.evaluate(()=>window.treyAudioStarts);
    await press(0,()=>panel.getByRole('button',{name:/ Stop$/}).waitFor());
    await panel.getByText('Full reference loop auditioned. Confirm to continue.',{exact:true}).waitFor();
    assert.ok(await page.evaluate(before=>window.treyAudioStarts>before,oscillators), 'The synth did not actually start a voice');
    await press(13,()=>page.waitForFunction(()=>document.activeElement?.textContent.trim()==='Confirm audition'));
    await press(2,()=>panel.waitFor({state:'hidden'}));
    await page.waitForFunction(n=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.active?.step===n,step);
  }
  await finish('A',true,1);
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  assert.equal((await snapshot()).active.step,1,'Reload preserves the first audition');
  await enterStudio();
  await finish('B',false,2);
  await open('Keep Take A');await choose('Keep Take A');
  assert.equal((await snapshot()).active.step,2,'Wrong take must not complete the comparison');
  await open('Keep Take B');await choose('Keep Take B');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.redeemed['tgg-cast-1086:trey-v']===true);
  const progress=await snapshot();
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  assert.deepEqual(await snapshot(),progress);
  await enterStudio();
  await open('Read your comparison cue card');
  const after=await page.evaluate(()=>({music:window.__TGG_WORLD__.save.world.music,releases:window.__TGG_WORLD__.save.releases}));
  assert.deepEqual(after,before);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),marker);
  assert.deepEqual(errors,[]);
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,')&&frame.length>6000);
  await writeFile(out+'/two-take-late-night.png',Buffer.from(frame.split(',')[1],'base64'));
  await writeFile(out+'/receipt.json',JSON.stringify({progress,twoAuditionedSynthLoops:true,controller:'simulated Xbox X/A/B/D-pad and stick',normalSlotUntouched:true,privateMusicUnchanged:true,errors},null,2));
  console.log('PASS Trey V: both distinct eight-step synth loops; Xbox cancel, audition, wrong/right choice; checkpoint and cue card through Continue');
}finally{await browser.close();}
