/** Real browser proof: stage only safe sofa approach, then real sit, grip, TV, channel, stand. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {HOME_FURNITURE_SEATS} from '../src/world/game/furniture-seating.js';
import {FAMILY_TV_REMOTE_SEAT} from '../src/world/game/seated-tv-remote.js';
const [entry,out,input='keyboard']=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
assert.ok(['keyboard','touch','gamepad'].includes(input));
const touch=input==='touch',pad=input==='gamepad';
const sofa=HOME_FURNITURE_SEATS.find(s=>s.id===FAMILY_TV_REMOTE_SEAT);
const sentinel='isolated-seated-tv-qa-ordinary-save-protected';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Jordan QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
let save=skipMovingDay(createCareerSave({profile:{...profile,cash:6500},now:20}).save,21).save;
save={...save,world:{...save.world,hour:10,day:3}};
save=withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:sofa.approachX,y:0,z:sofa.approachZ,heading:Math.PI},vehicle:null,seatId:null});
const data=new Map();assert.ok(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const ctx=await browser.newContext({viewport:touch?{width:360,height:800}:{width:960,height:640},hasTouch:touch,isMobile:touch,reducedMotion:pad?'reduce':'no-preference',serviceWorkers:'block',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
if(pad)await ctx.addInitScript(()=>{
 let buttons=[],axes=[0,0,0,0];window.__tvPad=(ks=[],a=[0,0,0,0])=>{buttons=ks;axes=a;};
 Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{index:0,mapping:'standard',connected:true,axes,buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i),touched:buttons.includes(i),value:buttons.includes(i)?1:0}))}]});
});
// Synthetic local voice fixture only. No audible speech, network provider or real audio.
await ctx.addInitScript(()=>{
 const local={lang:'en-US',localService:true},online={lang:'en-US',localService:false};
 const records=[];const cancels=[];const trace=[];let voiceMode='online',owned=null;window.__voiceTrace=trace;
 document.addEventListener('click',e=>{const button=e.target?.closest?.('button');if(button?.getAttribute('aria-label')==='Toggle automatic local TV dialogue')trace.push({action:'trusted-ui-click',trusted:e.isTrusted,pressed:button.getAttribute('aria-pressed'),program:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.programId,quarter:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.score?.quarter});},true);
 window.__tvVoiceRecords=records;window.__tvVoiceCancels=cancels;window.__tvVoiceMode=mode=>{voiceMode=mode;};
 class Utterance{constructor(text){this.text=text;}}
 const synth={speaking:false,pending:false,getVoices:()=>voiceMode==='local'?[online,local]:[online],
  speak(u){u.__qaId=records.length+1;trace.push({action:'speak',id:u.__qaId,text:u.text,program:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.programId});records.push({text:u.text,liveCaption:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.dialogue,local:u.voice?.localService===true,rate:u.rate});owned=u;this.speaking=true;u.onstart?.();},
  cancel(){if(owned){trace.push({action:'cancel',id:owned.__qaId,text:owned.text,program:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.programId,seat:window.__TGG_WORLD__?.session?.debugSeating()?.player?.phase});cancels.push(owned.text);const u=owned;owned=null;this.speaking=false;u.onend?.();}},
  addEventListener(){},removeEventListener(){}};
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:synth});Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:Utterance});
});
const page=await ctx.newPage();page.setDefaultTimeout(80000);const errors=[],external=[];
page.on('pageerror',e=>errors.push(e.message));
let watching=false;page.on('request',r=>{if(watching&&/^https?:/.test(r.url())&&!r.url().startsWith(url.origin+'/')&&['media','xhr','fetch'].includes(r.resourceType()))external.push(r.url());});
const remote=page.getByRole('group',{name:'TGG TV channel remote'});
const snap=()=>page.evaluate(()=>({seat:window.__TGG_WORLD__.session.debugSeating().player,remote:window.__TGG_WORLD__.session.debugSeatedTvRemote(),tv:window.__TGG_WORLD__.session.debugHomeDetails().tv}));
async function padAction(button,expected){
 await page.evaluate(btn=>window.__tvPad([btn]),button);
 try{await wait(expected,30000);await page.waitForTimeout(500);}
 finally{await page.evaluate(()=>window.__tvPad([]));await page.waitForTimeout(700);}
}
async function wait(expected,timeout=80000){
 await page.waitForFunction(w=>{
  const s=window.__TGG_WORLD__.session,seat=s.debugSeating().player,remote=s.debugSeatedTvRemote(),tv=s.debugHomeDetails().tv;
  if(w==='seat')return seat?.phase==='seated'&&seat.seat==='home-sofa-right';
  if(w==='grip')return remote.held===true;
  if(w==='on')return !!tv;
  if(w==='off')return tv===null;
  if(w==='stand')return seat===null&&remote.held===false;
  if(Number.isInteger(w))return tv?.channel===w;
  return false;
 },expected,{timeout});
}
async function act(name,expected){
 const prompt=page.getByRole('button',{name});await prompt.waitFor({state:'visible'});
 if(touch)await prompt.tap();else if(pad)await padAction(0,expected);else await page.keyboard.press('e');
 await wait(expected);
}
async function dial(number){
 const current=(await snap()).tv.channel,expected=current%6+1;
 if(touch)await remote.getByRole('button',{name:'Next TV channel'}).tap();else if(pad)await padAction(15,expected);else await page.keyboard.press(']');
 await wait(expected);return expected;
}
async function remoteGeometry(){
 const geometry=await page.evaluate(()=>{
  const remote=document.querySelector('.w-home-tv-remote');
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
  const controls=Array.from(remote.querySelectorAll('button,summary')).filter(e=>!e.disabled&&!e.hidden&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible').map(e=>{
   const r=rect(e),hit=document.elementFromPoint(r.x+r.w/2,r.y+r.h/2);
   return {name:e.getAttribute('aria-label')||e.textContent,rect:r,accepted:e===hit||e.contains(hit),
    hit:hit?.outerHTML?.slice(0,150),inside:r.x>=0&&r.y>=0&&r.x+r.w<=innerWidth+.5&&r.y+r.h<=innerHeight+.5};
  });
  const dock=rect(remote),strip=rect(document.querySelector('.w-hud-buttons'));
  return {dock,strip,stripOverlap:dock.x<strip.x+strip.w&&dock.x+dock.w>strip.x&&dock.y<strip.y+strip.h&&dock.y+dock.h>strip.y,controls};
 });
 console.log('TGG TV hit geometry '+JSON.stringify(geometry));
 if(process.env.TGG_NEWS_BASELINE_COMPARE!=='1'){
  assert.ok(geometry.controls.length>=4);
  assert.ok(geometry.controls.every(c=>c.accepted&&c.inside),'every visible TV control center is an actual unobstructed hit');
  if(!touch)assert.equal(geometry.stripOverlap,false,'TV dock does not overlap bottom HUD strip');
 }
 return geometry;
}
const auto=remote.getByRole('button',{name:'Toggle automatic local TV dialogue'});
const records=()=>page.evaluate(()=>({calls:window.__tvVoiceRecords,cancels:window.__tvVoiceCancels}));
async function realClick(locator){if(touch)await locator.tap();else await locator.click();}
async function tuneTo(n){
 let current=(await snap()).tv.channel;for(let i=0;i<6&&current!==n;i++)current=await dial(current);assert.equal(current,n);
}
async function enableVoice(){
 const before=await records();
 await realClick(auto);await page.waitForFunction(n=>window.__tvVoiceRecords.length===n+1,before.calls.length);
 assert.equal(await auto.getAttribute('aria-pressed'),'true');
 const after=await records();assert.equal(after.calls.at(-1).text,after.calls.at(-1).liveCaption);assert.equal(after.calls.at(-1).local,true);assert.equal(after.calls.at(-1).rate,1);
 return after;
}
async function assertDisarmed(before){
 await page.waitForFunction(n=>window.__tvVoiceCancels.length===n+1,before.cancels.length);
 const after=await records();assert.equal(after.calls.length,before.calls.length);
}
try{
 assert.ok((await page.goto(url.href,{waitUntil:'load'}))?.ok());
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSeatedTvRemote);
 await page.evaluate(([x,z])=>{
  const {session}=window.__TGG_WORLD__;
  if(session.debugScene()?.sceneId!=='scene-family-home')session.enterScene('scene-family-home');
  session.skipCinematic?.();session.applyProfile('mobile-low');
  session.debugTeleport(x,z,Math.PI);
 },[sofa.approachX,sofa.approachZ]);
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,position:window.__TGG_WORLD__.session.debugPose().player}));
 await act(/sit on the sofa/i,'seat');const seated=await snap();
 assert.equal(seated.seat.seat,FAMILY_TV_REMOTE_SEAT);assert.equal(seated.remote.held,false);
 assert.ok(Math.hypot(seated.seat.body[0]-sofa.x,seated.seat.body[2]-sofa.z)<.30);
 const seatedCapsule=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
 assert.ok(Math.hypot(seatedCapsule.x-before.position.x,seatedCapsule.z-before.position.z)<.01,'seating does not teleport walking capsule');
 watching=true;await act(/grab the TV remote/i,'grip');const grip=await snap();
 assert.ok(grip.remote.gripGap<.01&&grip.remote.hand.length===3&&grip.remote.remote.length===3);
 await remote.getByText('TV OFF · remote held',{exact:true}).waitFor();
 await act(/switch on the TV/i,'on');await remote.waitFor({state:'visible'});
 await tuneTo(5);
 assert.equal(await auto.getAttribute('aria-pressed'),'false');assert.equal((await records()).calls.length,0,'never starts audibly by default');
 const initialGeometry=await remoteGeometry();
 assert.ok(initialGeometry.controls.some(c=>c.name==='Toggle automatic local TV dialogue'&&c.accepted&&c.inside));
 await realClick(auto);assert.equal(await auto.getAttribute('aria-pressed'),'false');
 assert.match(await remote.locator('.w-tv-channel-voice').innerText(),/unavailable/);assert.equal((await records()).calls.length,0,'never selects nonlocal voice');
 await page.evaluate(()=>window.__tvVoiceMode('local'));
 const first=await enableVoice(),firstProgram=(await snap()).tv.program.programId;
 await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.program?.programId!==id,firstProgram);
 await page.waitForFunction(n=>window.__tvVoiceRecords.length===n+1,first.calls.length);
 const second=await records();assert.equal(second.cancels.length,first.cancels.length+1);
 assert.equal(second.calls.at(-1).text,second.calls.at(-1).liveCaption);
 assert.ok(second.calls.every(x=>x.local&&x.rate===1));
 const guide=remote.locator('.w-tv-guide summary');await realClick(guide);assert.equal(await remote.locator('.w-tv-guide').getAttribute('open'),'');
 await realClick(guide);assert.equal(await remote.locator('.w-tv-guide').getAttribute('open'),null);
 const finalGeometry=await remoteGeometry();
 // Real manual tune cancels the owned voice and disarms, even between eligible stations.
 const beforeTune=await records();await tuneTo(6);await assertDisarmed(beforeTune);
 assert.equal(await auto.getAttribute('aria-pressed'),'false');
 const sports=await enableVoice();console.log('AUTO DIAG sports enabled',JSON.stringify({sports,state:await snap()}));await realClick(auto);console.log('AUTO DIAG sports clicked',JSON.stringify({records:await records(),pressed:await auto.getAttribute('aria-pressed'),state:await snap(),trace:await page.evaluate(()=>window.__voiceTrace)}));await assertDisarmed(sports);
 assert.equal(await auto.getAttribute('aria-pressed'),'false');
 // Explicit one-shot Speak remains available.
 const beforeManual=await records();
 await realClick(remote.getByRole('button',{name:'Speak TV caption with local voice'}));
 await page.waitForFunction(n=>window.__tvVoiceRecords.length===n+1,beforeManual.calls.length);
 assert.equal((await records()).calls.at(-1).text,(await records()).calls.at(-1).liveCaption);
 const manual=await records();await tuneTo(4);await assertDisarmed(manual);
 // Power-off revokes auto; power-on never re-enables it.
 const movie=await enableVoice();await act(/switch off the TV/i,'off');await assertDisarmed(movie);
 await remote.getByText('TV OFF · remote held',{exact:true}).waitFor();
 assert.equal(await auto.isVisible(),false);
 await act(/switch on the TV/i,'on');await tuneTo(5);assert.equal(await auto.getAttribute('aria-pressed'),'false');
 const last=await enableVoice();console.log('AUTO DIAG last',JSON.stringify({last,state:await snap()}));
 const photo=await page.evaluate(async()=>{
  const {session}=window.__TGG_WORLD__;
  session.debugObserve({x:-4.25,y:1.45,z:6.0,tx:-5.15,ty:.86,tz:4.72});
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return {png:session.captureFrame(),calls:session.debugRenderAudit().calls};
 });
 assert.ok(photo.png?.startsWith('data:image/png;base64,')&&photo.calls>0);
 await writeFile(out+'/'+input+'-auto-voice.png',Buffer.from(photo.png.split(',')[1],'base64'));
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());console.log('AUTO DIAG after photo',JSON.stringify({records:await records(),state:await snap(),auto:await auto.getAttribute('aria-pressed')}));
 assert.equal((await snap()).seat.phase,'seated');
 // Stand while the opted-in voice is still active; do not inject a stop.
 if(touch){await remote.getByRole('button',{name:'Put remote down and stand'}).tap();}
 else if(pad){await page.evaluate(()=>window.__tvPad([],[0,-.8,0,0]));try{await wait('stand');}finally{await page.evaluate(()=>window.__tvPad([],[]));}}
 else {await page.keyboard.down('w');try{await wait('stand');}finally{await page.keyboard.up('w');}}
 await wait('stand');await remote.waitFor({state:'hidden'});console.log('AUTO DIAG stood',JSON.stringify({records:await records(),state:await snap(),trace:await page.evaluate(()=>window.__voiceTrace)}));await assertDisarmed(last);
 assert.equal((await snap()).remote.phase,'idle');assert.equal((await snap()).remote.restored,true);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),{cash:before.cash,entry:before.entry});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.ok((await records()).calls.every(x=>x.text===x.liveCaption&&x.local&&x.rate===1));
 const receipt={input,actualBrowser:true,syntheticVoiceOnly:true,actualAudiblePlayback:false,offByDefault:true,networkOnlyRefused:true,originalNewsProgramTransition:true,manualSpeakPreserved:true,channelDisarm:true,explicitCancel:true,powerDisarm:true,standDisarm:true,records:await records(),initialGeometry,finalGeometry,physicalRemoteGripGap:grip.remote.gripGap,ordinarySaveUnchanged:true,renderDrawCalls:photo.calls,externalMediaRequests:0};
 await writeFile(out+'/'+input+'-auto-voice.json',JSON.stringify(receipt,null,2));console.log('PASS TGG local auto voice',JSON.stringify(receipt));
}catch(error){console.error('AUTO DIAG failure records',JSON.stringify({records:await records().catch(()=>null),trace:await page.evaluate(()=>window.__voiceTrace).catch(()=>null)}));console.error(await snap().catch(()=>null));console.error('prompt',await page.locator('.w-prompt').innerText().catch(()=>null));throw error;}finally{await browser.close();}
