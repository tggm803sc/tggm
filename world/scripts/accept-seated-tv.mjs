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
const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},hasTouch:touch,isMobile:touch,reducedMotion:pad?'reduce':'no-preference',serviceWorkers:'block',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
if(pad)await ctx.addInitScript(()=>{
 let buttons=[],axes=[0,0,0,0];window.__tvPad=(ks=[],a=[0,0,0,0])=>{buttons=ks;axes=a;};
 Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{index:0,mapping:'standard',connected:true,axes,buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i),touched:buttons.includes(i),value:buttons.includes(i)?1:0}))}]});
});
// Explicit synthetic local voice test double; never calls external or real speech.
await ctx.addInitScript(()=>{
 const voices=[{lang:'en-US',localService:false,name:'Unavailable network voice'},{lang:'en-US',localService:true,name:'Synthetic QA local voice'}];
 const records=[];window.__tvVoiceRecords=records;
 class Utterance{constructor(text){this.text=text;}}
 const synth={speaking:false,pending:false,getVoices:()=>voices,speak(u){records.push({text:u.text,local:u.voice?.localService===true});this.speaking=true;setTimeout(()=>{this.speaking=false;u.onend?.();},50);},cancel(){this.speaking=false;},addEventListener(){},removeEventListener(){}};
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
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,position:window.__TGG_WORLD__.session.worldPosition().player}));
 await act(/sit on the sofa/i,'seat');const seated=await snap();
 assert.equal(seated.seat.seat,FAMILY_TV_REMOTE_SEAT);assert.equal(seated.remote.held,false);
 assert.ok(Math.hypot(seated.seat.body[0]-sofa.x,seated.seat.body[2]-sofa.z)<.30);
 const seatedCapsule=await page.evaluate(()=>window.__TGG_WORLD__.session.worldPosition().player);
 assert.ok(Math.hypot(seatedCapsule.x-before.position.x,seatedCapsule.z-before.position.z)<.01,'seating does not teleport walking capsule');
 watching=true;await act(/grab the TV remote/i,'grip');const grip=await snap();
 assert.ok(grip.remote.gripGap<.01&&grip.remote.hand.length===3&&grip.remote.remote.length===3);
 await remote.getByText('TV OFF · remote held',{exact:true}).waitFor();
 await act(/switch on the TV/i,'on');await remote.waitFor({state:'visible'});
 let n=(await snap()).tv.channel;for(let i=0;i<6&&n!==5;i++)n=await dial(n);assert.equal(n,5);
 const p=(await snap()).tv.program;assert.match(p.dialogue,/TGG News/);
 await remote.locator('.w-tv-channel-caption').waitFor();assert.match(await remote.locator('.w-tv-channel-caption').innerText(),/Caption: TGG News/);
 await remote.getByRole('button',{name:'Speak TV caption with local voice'}).click();
 const voices=await page.evaluate(()=>window.__tvVoiceRecords);assert.ok(voices.length>=1&&voices.at(-1).local);assert.match(voices.at(-1).text,/TGG News/);
 const photo=await page.evaluate(async()=>{
  const {session}=window.__TGG_WORLD__;
  session.debugObserve({x:-4.25,y:1.45,z:6.0,tx:-5.15,ty:.86,tz:4.72});
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return {png:session.captureFrame(),calls:session.debugRenderAudit().calls};
 });
 assert.ok(photo.png?.startsWith('data:image/png;base64,')&&photo.calls>0);
 await writeFile(out+'/'+input+'-seat-tv.png',Buffer.from(photo.png.split(',')[1],'base64'));
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 assert.equal((await snap()).seat.phase,'seated');
 await act(/switch off the TV/i,'off');await remote.getByText('TV OFF · remote held',{exact:true}).waitFor();
 assert.equal((await snap()).remote.held,true);
 if(touch){await remote.getByRole('button',{name:'Put remote down and stand'}).tap();}
 else if(pad){await page.evaluate(()=>window.__tvPad([],[0,-.8,0,0]));try{await wait('stand');}finally{await page.evaluate(()=>window.__tvPad([],[]));}}
 else {await page.keyboard.down('w');try{await wait('stand');}finally{await page.keyboard.up('w');}}
 await wait('stand');await remote.waitFor({state:'hidden'});
 assert.equal((await snap()).remote.phase,'idle');assert.equal((await snap()).remote.restored,true);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),{cash:before.cash,entry:before.entry});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={input,actualBrowser:true,stagedApproachOnly:true,realSeating:true,capsuleUnmovedWhileSeated:true,physicalRemoteGripGap:grip.remote.gripGap,seatedPowerCycle:true,channelChange:true,originalCaption:true,syntheticLocalVoiceSelection:true,normalStand:true,remoteRestored:true,ordinarySaveUnchanged:true,renderDrawCalls:photo.calls,externalMediaRequests:0};
 await writeFile(out+'/'+input+'-seat-tv.json',JSON.stringify(receipt,null,2));console.log('PASS TGG seated TV',JSON.stringify(receipt));
}catch(error){console.error(await snap().catch(()=>null));console.error('prompt',await page.locator('.w-prompt').innerText().catch(()=>null));throw error;}finally{await browser.close();}
