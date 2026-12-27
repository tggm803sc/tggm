/** Real browser proof: stage only safe sofa approach, then real sit, grip, TV, channel, stand. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {HOME_FURNITURE_SEATS} from '../src/world/game/furniture-seating.js';
import {canWatchFamilyTv} from '../src/world/life/family-visits.js';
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
 const records=[];const cancels=[];const cancelIds=[];const clickTrace=[];let voiceMode='online',owned=null;
 window.__tvVoiceCancelIds=cancelIds;window.__tvAutoClickTrace=clickTrace;
 document.addEventListener('click',e=>{const button=e.target?.closest?.('button');if(button?.getAttribute('aria-label')==='Toggle automatic local TV dialogue')clickTrace.push({trusted:e.isTrusted,pressed:button.getAttribute('aria-pressed'),calls:[...records],cancels:[...cancels],cancelIds:[...cancelIds],ownedId:owned?.__qaId,program:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.programId,quarter:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.score?.quarter});},true);
 window.__tvVoiceRecords=records;window.__tvVoiceCancels=cancels;window.__tvVoiceMode=mode=>{voiceMode=mode;};
 class Utterance{constructor(text){this.text=text;}}
 const synth={speaking:false,pending:false,getVoices:()=>voiceMode==='local'?[online,local]:[online],
  speak(u){u.__qaId=records.length+1;records.push({id:u.__qaId,text:u.text,liveCaption:window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv?.program?.dialogue,local:u.voice?.localService===true,rate:u.rate});owned=u;this.speaking=true;u.onstart?.();},
  cancel(){if(owned){cancelIds.push(owned.__qaId);cancels.push(owned.text);const u=owned;owned=null;this.speaking=false;u.onend?.();}},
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
const records=()=>page.evaluate(()=>({calls:window.__tvVoiceRecords,cancels:window.__tvVoiceCancels,cancelIds:window.__tvVoiceCancelIds}));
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
 assert.equal(after.cancelIds.at(-1),before.ownedId??before.calls.at(-1).id,'cancel exactly the utterance owned at the action boundary');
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
 await enableVoice();await realClick(auto);
 const action=await page.evaluate(()=>window.__tvAutoClickTrace.at(-1));assert.equal(action.trusted,true);assert.equal(action.pressed,'true');assert.ok(action.ownedId);
 await assertDisarmed(action);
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
 await act(/switch on the TV/i,'on');await tuneTo(4);assert.equal(await auto.getAttribute('aria-pressed'),'false');
 const photo=await page.evaluate(async()=>{
  const {session}=window.__TGG_WORLD__;
  session.debugObserve({x:-4.25,y:1.45,z:6.0,tx:-5.15,ty:.86,tz:4.72});
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return {png:session.captureFrame(),calls:session.debugRenderAudit().calls};
 });
 assert.ok(photo.png?.startsWith('data:image/png;base64,')&&photo.calls>0);
 await writeFile(out+'/'+input+'-auto-voice.png',Buffer.from(photo.png.split(',')[1],'base64'));
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 assert.equal((await snap()).seat.phase,'seated');
 const last=await enableVoice();
 // Stand while the opted-in voice is still active; do not inject a stop.
 if(touch){await remote.getByRole('button',{name:'Put remote down and stand'}).tap();}
 else if(pad){await page.evaluate(()=>window.__tvPad([],[0,-.8,0,0]));try{await wait('stand');}finally{await page.evaluate(()=>window.__tvPad([],[]));}}
 else {await page.keyboard.down('w');try{await wait('stand');}finally{await page.keyboard.up('w');}}
 await wait('stand');await assertDisarmed(last);
 // Physical remote release and automatic speech disarm are independent of
 // the standing-only channel dock permitted in the authored viewing area.
 const deadline=Date.now()+80000,remaining=()=>Math.max(1,deadline-Date.now());
 const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
 const standingState=()=>page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session,p=s.debugPose(),foot=s.debugFoot(),dock=document.querySelector('.w-home-tv-remote');
  const shown=e=>!!e&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible';
  const controls=[...dock.querySelectorAll('button,summary')].filter(shown).map(e=>e.getAttribute('aria-label')||e.textContent);
  return {scene:p.scene,mode:p.mode,pose:p.player,foot,ground:s.debugGroundAt(foot.x,foot.z),seat:s.debugSeating().player,
   remote:s.debugSeatedTvRemote(),dockVisible:shown(dock),controls,autoPressed:dock.querySelector('[aria-label="Toggle automatic local TV dialogue"]')?.getAttribute('aria-pressed')??null};
 });
 const inside=s=>canWatchFamilyTv({x:s.foot.x,z:s.foot.z});
 const neutralVoice=await records();
 assert.deepEqual(neutralVoice.cancelIds,neutralVoice.calls.map(c=>c.id),'all synthetic utterances canceled exactly once');
 await page.waitForFunction(()=>{const s=window.__TGG_WORLD__.session;return s.debugSeating().player===null&&s.debugFoot().grounded&&s.debugSeatedTvRemote().phase==='idle';},null,{timeout:remaining()});
 await frame();await frame();await frame();
 const stood=await standingState();
 const checkStand=s=>{
  assert.equal(s.scene,'scene-family-home');assert.equal(s.mode,'foot');assert.equal(s.seat,null);
  assert.equal(s.remote.phase,'idle');assert.equal(s.remote.held,false);assert.equal(s.remote.restored,true);
  assert.equal(s.foot.grounded,true);assert.ok(Number.isFinite(s.foot.groundTop)&&s.ground,'standing capsule has actual ground');
  assert.ok(Math.abs(s.foot.y-s.foot.groundTop)<=.12,'standing capsule follows ground');
  assert.ok(s.autoPressed==='false'||s.autoPressed===null);
  for(const name of ['Put remote down and stand','TV remote power','Toggle automatic local TV dialogue'])assert.ok(!s.controls.includes(name),'seated-only control absent: '+name);
 };
 checkStand(stood);
 const walkedOut=[];
 if(stood.dockVisible){
  assert.equal(inside(stood),true,'visible standing-only dock is inside authored watch area');
  assert.deepEqual([...stood.controls].sort(),['Next TV channel','Previous TV channel','Program guide','Speak TV caption with local voice'].sort(),'only existing standing manual controls');
  // Move east from the actual sofa approach onto the open living-room floor.
  // Use the normal input profile; never write player position.
  const targetX=-3.95,targetZ=stood.foot.z,held=new Set();
  const setKeys=async wanted=>{
   for(const key of [...held])if(!wanted.includes(key)){await page.keyboard.up(key);held.delete(key);}
   for(const key of wanted)if(!held.has(key)){await page.keyboard.down(key);held.add(key);}
  };
  let cdp=null,started=false,stick=null;
  try{
   if(touch){
    stick=await page.getByLabel('Movement stick').boundingBox();assert.ok(stick);
    cdp=await ctx.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width/2,y:stick.y+stick.height/2}]});started=true;
   }
   for(;;){
    const s=await standingState();walkedOut.push({x:s.foot.x,y:s.foot.y,z:s.foot.z,grounded:s.foot.grounded,groundTop:s.foot.groundTop,dockVisible:s.dockVisible});
    checkStand(s);assert.ok(Math.abs(s.foot.z-targetZ)<=.35,'normal walk remains on east living-room approach');
    if(s.foot.x>=targetX)break;
    assert.ok(Date.now()<deadline,'normal walk failed to reach exterior of watch rectangle');
    const heading=s.pose.yaw+s.pose.orbitYaw,angle=Math.atan2(targetX-s.foot.x,targetZ-s.foot.z)-heading;
    const error=Math.atan2(Math.sin(angle),Math.cos(angle));
    if(pad)await page.evaluate(([x,y])=>window.__tvPad([],[x,y,0,0]),[Math.abs(error)>.07?-Math.sign(error)*Math.min(.8,Math.max(.18,Math.abs(error)*1.5)):0,Math.abs(error)<.10?-.6:0]);
    else if(touch){
     const speed=stick.width*.25;
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stick.x+stick.width/2-Math.sin(error)*speed,y:stick.y+stick.height/2-Math.cos(error)*speed}]});
    }else await setKeys(Math.abs(error)>.10?[error>0?'a':'d']:['w']);
    await frame();
   }
  }finally{
   if(pad)await page.evaluate(()=>window.__tvPad([],[]));
   if(started)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   if(cdp)await cdp.detach();
   await setKeys([]);
  }
  assert.ok(walkedOut.length>1&&walkedOut.at(-1).x-stood.foot.x>.20,'actual normal movement beyond watch area');
 }else assert.equal(inside(stood),false,'already-hidden dock is observed outside authored watch area');
 await remote.waitFor({state:'hidden',timeout:remaining()});
 await frame();await frame();
 const walkedAway=await standingState();checkStand(walkedAway);
 assert.equal(inside(walkedAway),false);assert.equal(walkedAway.dockVisible,false);
 assert.deepEqual(await records(),neutralVoice,'no new auto speech during standing or walking out');
 const standingDockProof={stood,walkedOut,walkedAway,allOwnedCanceledExactlyOnce:true,noNewSpeechAfterStand:true};
 await writeFile(out+'/'+input+'-standing-dock.json',JSON.stringify(standingDockProof,null,2));
 assert.equal((await snap()).remote.phase,'idle');assert.equal((await snap()).remote.restored,true);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),{cash:before.cash,entry:before.entry});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.ok((await records()).calls.every(x=>x.text===x.liveCaption&&x.local&&x.rate===1));
 const receipt={input,actualBrowser:true,syntheticVoiceOnly:true,actualAudiblePlayback:false,offByDefault:true,networkOnlyRefused:true,originalNewsProgramTransition:true,manualSpeakPreserved:true,channelDisarm:true,explicitCancel:true,powerDisarm:true,standDisarm:true,records:await records(),trustedAutoClicks:await page.evaluate(()=>window.__tvAutoClickTrace),initialGeometry,finalGeometry,physicalRemoteGripGap:grip.remote.gripGap,standingDockProof,ordinarySaveUnchanged:true,renderDrawCalls:photo.calls,externalMediaRequests:0};
 await writeFile(out+'/'+input+'-auto-voice.json',JSON.stringify(receipt,null,2));console.log('PASS TGG local auto voice',JSON.stringify(receipt));
}catch(error){console.error('VOICE ACTION TRACE',JSON.stringify({records:await records().catch(()=>null),clicks:await page.evaluate(()=>window.__tvAutoClickTrace).catch(()=>null)}));console.error(await snap().catch(()=>null));console.error('prompt',await page.locator('.w-prompt').innerText().catch(()=>null));throw error;}finally{await browser.close();}
