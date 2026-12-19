// Disposable local Vault QA career; only pad gameplay advances the new encounter.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {KEON_VAULT as contract} from '../src/world/game/keon-skyline-hook.js';
import {applyPilotCastEvent} from '../src/world/game/carolinas-cast-pilot.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [address,out]=process.argv.slice(2),url=new URL(address);
assert.equal(url.origin,`http://127.0.0.1:${url.port}`);
await mkdir(out,{recursive:true});
const marker='ordinary-career-untouched-skyline-hook';
const qa='tgg-world:qa:family-house:saves:v1';
let {save}=createCareerSave({profile:{id:'skyline-hook-qa',name:'Jordan',nickname:'Local',cash:1400,careerId:'producer'}});
save.world.hour=21;save.world.timeOfDay='night';
save.world.entry={...save.world.entry,stage:'chester',starterGaragePending:false};
save.settings={...save.settings,displayProfile:'mobile-low',sound:true,reducedMotion:true};
// An existing completed Second Spin receipt is the isolation sentinel.
for(const [type,checkpoint] of [['offer'],['checkpoint','keep-kick-practice-take'],['checkpoint','mark-kick-cue']]){
  const result=applyPilotCastEvent(save,'keon',{type,checkpoint},
    {sceneId:'scene-chester-second-spin',venueId:'second-spin'});
  assert.ok(result.ok);save=result.save;
}
const storage=new Map();
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:0,y:0,z:5.85,heading:0},vehicle:null,seatId:null}),
{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
const context=await browser.newContext({viewport:{width:880,height:520},storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[{name:qa,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:marker}]},
]}});
await context.addInitScript(()=>{
  window.skylineAudioStarts=0;
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){
    if(document.querySelector('.w-sequencer'))window.skylineAudioStarts++;
    return start.apply(this,args);
  };
  window.skylinePad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.skylinePad]});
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
  const set=pressed=>page.evaluate(([n,on])=>Object.assign(window.skylinePad.buttons[n],{pressed:on,value:Number(on)}),[index,pressed]);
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
        window.skylinePad.axes[1]=gap<.7?-.54:-1;s.debugTick(.042);
      }
      window.skylinePad.axes[1]=0;s.debugTick(.042);
      return s.debugPose();
    },{x,z});
    assert.equal(pose.scene,contract.scene);
    if(Math.hypot(pose.player.x-x,pose.player.z-z)<.29)return;
    await frames();
  }
  assert.fail('Jordan could not walk to '+x+','+z);
}
async function enterVault(){
  // Stage the existing entrance, then walk from the real room spawn.
  const current=await page.evaluate(()=>window.__TGG_WORLD__.session.debugEnterVenue('the-vault'));
  assert.equal(current,'the-vault');
  await walk(1.9,5.6);
  await walk(1.9,4.45);
}
const waitStep=n=>page.waitForFunction(step=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.active?.step===step,n);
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
const panel=page.getByRole('dialog',{name:'Skyline Hook Session session'});
const play=panel.getByRole('button',{name:/ Play$/});
const keep=panel.getByRole('button',{name:'Keep this audition',exact:true});
const pickup=panel.getByRole('button',{name:'Melody step 6',exact:true});
async function desk(){
  await page.locator('.w-prompt:not(.hidden)').getByText(/Rehearse the Skyline hook/).waitFor();
  await press(2,()=>panel.waitFor());
  await panel.locator(':scope[data-pad-ready]').waitFor();
  assert.equal(await pickup.getAttribute('aria-pressed'),'false');
  assert.ok(await panel.getByRole('button',{name:'Kick step 1',exact:true}).isDisabled());
  assert.ok(await keep.isDisabled());
}
async function focused(button){
  return button.evaluate(el=>el===document.activeElement);
}
async function downTo(button){
  for(let i=0;i<5;i++){
    if(await focused(button))return;
    await press(13);
  }
  assert.fail('D-pad did not focus '+await button.textContent());
}
async function audition(){
  assert.ok(await focused(play));
  const count=await page.evaluate(()=>window.skylineAudioStarts);
  await press(0,()=>panel.getByRole('button',{name:/ Stop$/}).waitFor());
  await panel.getByText('Full loop auditioned. Your private take is ready.',{exact:true}).waitFor();
  assert.ok(await page.evaluate(before=>window.skylineAudioStarts>before,count));
  await downTo(keep);
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
  await enterVault();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().actors.some(a=>a.id==='keon-vault'&&a.authored));
  await open('Start Skyline Hook Session');await press(1,close);
  assert.equal((await snapshot()).active,null);
  await open('Start Skyline Hook Session');await choose('Start Skyline Hook Session');
  await waitStep(0);
  const before=await page.evaluate(()=>({music:window.__TGG_WORLD__.save.world.music,releases:window.__TGG_WORLD__.save.releases}));
  await walk(contract.mark.x,contract.mark.z);
  await waitStep(1);
  await desk();
  await press(1,()=>panel.waitFor({state:'hidden'}));
  await waitStep(1);
  await page.reload({waitUntil:'domcontentloaded'});await resume();await waitStep(1);
  await enterVault();await walk(contract.mark.x,contract.mark.z);await desk();
  await audition();
  await press(2,()=>panel.getByText(/Turn on Melody step 6 and audition the whole guide/).waitFor());
  assert.equal((await snapshot()).active.step,1,'A complete but unchanged guide is not enough');
  await press(1,()=>panel.waitFor({state:'hidden'}));await desk();
  await downTo(pickup);
  await press(0,()=>page.waitForFunction(()=>document.activeElement?.getAttribute('aria-pressed')==='true'));
  assert.ok(await keep.isDisabled());
  for(let i=0;i<4&&!await focused(play);i++)await press(12);
  await audition();
  await press(2,()=>panel.waitFor({state:'hidden'}));await waitStep(2);
  await walk(1.9,4.45);
  await open('Keep the Skyline stage cue');await choose('Keep the Skyline stage cue');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.redeemed['tgg-cast-1086:keon-vault']===true);
  const progress=await snapshot();
  assert.deepEqual(progress.completed,{'tgg-cast-1086:keon':true,'tgg-cast-1086:keon-vault':true});
  assert.deepEqual(progress.redeemed,progress.completed);
  await page.reload({waitUntil:'domcontentloaded'});await resume();assert.deepEqual(await snapshot(),progress);
  await enterVault();await open('Read your Skyline stage cue card');
  const after=await page.evaluate(()=>({music:window.__TGG_WORLD__.save.world.music,releases:window.__TGG_WORLD__.save.releases}));
  assert.deepEqual(after,before);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),marker);
  assert.deepEqual(errors,[]);
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,')&&frame.length>6000);
  await writeFile(out+'/skyline-hook.png',Buffer.from(frame.split(',')[1],'base64'));
  await writeFile(out+'/receipt.json',JSON.stringify({progress,completeSynthAudition:true,controller:'simulated Xbox',ordinarySlotUntouched:true,errors},null,2));
  console.log('PASS Skyline Hook: physical walk, Xbox cancel, rejected unchanged guide, edited and replayed original loop, kept both separate receipts through Continue');
}finally{await browser.close();}
