/** Real browser proof: stage only safe sofa approach, then real sit, grip, TV, channel, stand. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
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
save={...save,world:{...save.world,hour:8+50/60,day:3}};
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
// Passive source-texture observation: the actual local TV painter writes this title to its CanvasTexture.
// No drawing or control is replaced; capture the existing canvas after a complete game frame.
await ctx.addInitScript(()=>{
 const original=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.fillText=function(text,...args){
  const result=original.call(this,text,...args);
  if(text==='TGG SPORTS'&&[160,256].includes(this.canvas.width)&&[90,144].includes(this.canvas.height)){
   window.__tggSportsReviewCanvas=this.canvas;
   const tv=window.__TGG_WORLD__?.session?.debugHomeDetails()?.tv,w=this.canvas.width,h=this.canvas.height;
   if(tv?.channel===6&&!window.__firstSportsPaint){const actorROI=[Math.floor(.10*w),Math.floor(.40*h),Math.ceil(.23*w),Math.ceil(.27*h)],centerCourtROI=[Math.floor(.33*w),Math.floor(.40*h),Math.ceil(.36*w),Math.ceil(.27*h)];window.__firstSportsPaint={frame:tv.frame,program:tv.program.programId,roi:actorROI,pixels:Array.from(this.getImageData(...actorROI).data),backdrop:{roi:centerCourtROI,pixels:Array.from(this.getImageData(...centerCourtROI).data)}};}
  }
  return result;
 };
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
 {
  assert.ok(geometry.controls.length>=4);
  assert.ok(geometry.controls.every(c=>c.accepted&&c.inside),'every visible TV control center is an actual unobstructed hit');
  if(!touch)assert.equal(geometry.stripOverlap,false,'TV dock does not overlap bottom HUD strip');
 }
 return geometry;
}
async function captureSportsTexture(label){
 const shot=await page.evaluate(()=>{
  const tv=window.__TGG_WORLD__.session.debugHomeDetails().tv,canvas=window.__tggSportsReviewCanvas;
  if(tv?.channel!==6||!canvas)return null;
  const {width:w,height:h}=canvas,c=canvas.getContext('2d');
  const x=Math.floor(.10*w),y=Math.floor(.40*h),rw=Math.ceil(.23*w),rh=Math.ceil(.27*h);
  const data=c.getImageData(x,y,rw,rh);
  const bx=Math.floor(.33*w),by=Math.floor(.40*h),bw=Math.ceil(.36*w),bh=Math.ceil(.27*h);
  const backdrop=c.getImageData(bx,by,bw,bh);
  const fx=Math.floor(.75*w),fy=Math.floor(.82*h),fw=Math.floor(.24*w),fh=Math.floor(.17*h),footer=c.getImageData(fx,fy,fw,fh);
  const sx=Math.floor(.27*w),sy=Math.floor(.24*h),sw=Math.ceil(.46*w),sh=Math.ceil(.14*h),scorePixels=c.getImageData(sx,sy,sw,sh);
  return {frame:tv.frame,paintCount:tv.paintCount,channel:tv.channel,width:w,height:h,roi:[x,y,rw,rh],
   clock:tv.program.clock,score:tv.program.score,scorePixels:{roi:[sx,sy,sw,sh],pixels:Array.from(scorePixels.data)},pixels:Array.from(data.data),footer:{roi:[fx,fy,fw,fh],pixels:Array.from(footer.data)},backdrop:{roi:[bx,by,bw,bh],pixels:Array.from(backdrop.data)},png:canvas.toDataURL('image/png'),program:tv.program.programId};
 });
 assert.ok(shot?.png?.startsWith('data:image/png;base64,'));
 await writeFile(out+'/'+input+'-sports-'+label+'.png',Buffer.from(shot.png.split(',')[1],'base64'));
 return shot;
}
function pixelDifference(a,b){
 assert.deepEqual(a.roi,b.roi);
 let changed=0;
 for(let i=0;i<a.pixels.length;i+=4){
  if(Math.abs(a.pixels[i]-b.pixels[i])+Math.abs(a.pixels[i+1]-b.pixels[i+1])+Math.abs(a.pixels[i+2]-b.pixels[i+2])>12)changed++;
 }
 return changed;
}
const pixelHash=shot=>createHash('sha256').update(Buffer.from(shot.pixels)).digest('hex');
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
 let n=(await snap()).tv.channel;for(let i=0;i<6&&n!==6;i++)n=await dial(n);assert.equal(n,6);
 const p=(await snap()).tv.program;assert.match(p.programId,/^sports-\d+-\d+$/);assert.ok(p.score&&p.dialogue);
 await remote.locator('.w-tv-channel-caption').waitFor();assert.match(await remote.locator('.w-tv-channel-caption').innerText(),/Caption: On TGG Sports/);
 await page.waitForFunction(()=>!!window.__tggSportsReviewCanvas);
 const initialGeometry=await remoteGeometry();
 const firstSports=await captureSportsTexture('first');
 const samples=[];
 if(pad){await page.waitForFunction(({id,clock})=>{const p=window.__TGG_WORLD__.session.debugHomeDetails().tv?.program;return p?.programId===id&&p.clock!==clock;},{id:firstSports.program,clock:firstSports.clock});samples.push(await captureSportsTexture('second'));}
 else {
  for(let i=1;i<=3;i++){
   const lastFrame=(samples.at(-1)??firstSports).frame;
   await page.waitForFunction(f=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.frame>=f+5,lastFrame);
   samples.push(await captureSportsTexture('sample-'+i));
  }
 }
 const secondSports=samples.reduce((best,shot)=>pixelDifference(firstSports,shot)>pixelDifference(firstSports,best)?shot:best,samples[0]);
 const changedSportsPixels=pixelDifference(firstSports,secondSports);
 const backdropPixels=Math.max(...samples.map(shot=>pixelDifference(firstSports.backdrop,shot.backdrop)));
 assert.ok(samples.every(shot=>shot.program===firstSports.program),'same original scheduled fixture throughout pixel sampling');
 assert.equal(firstSports.width,160);assert.equal(firstSports.height,90);
 if(pad){assert.equal(secondSports.frame,0);assert.equal(changedSportsPixels,0,'reduced motion keeps the illustrated actors still');assert.equal(backdropPixels,0,'reduced motion keeps the same-fixture center court still');}
 else {assert.ok(secondSports.frame>firstSports.frame&&secondSports.paintCount>firstSports.paintCount);assert.ok(changedSportsPixels>=3,'actual actor ROI changes across normal video frames');assert.ok(backdropPixels>=3,'actual backdrop ROI changes');}
 let stillProof=null;
 if(pad){
  const initial=await page.evaluate(()=>window.__firstSportsPaint);
  assert.equal(initial.program,firstSports.program);assert.equal(initial.frame,0);
  assert.equal(pixelDifference(initial,firstSports),0,'first actual tuned actor art stays unchanged');
  assert.equal(pixelDifference(initial.backdrop,firstSports.backdrop),0,'first actual tuned backdrop stays unchanged');
  const footerChange=pixelDifference(firstSports.footer,secondSports.footer);
  const scoreChange=pixelDifference(firstSports.scorePixels,secondSports.scorePixels);
  assert.ok(secondSports.score.homeScore>firstSports.score.homeScore&&secondSports.score.matchMinute>firstSports.score.matchMinute);
  assert.ok(scoreChange>0,'actual authoritative scoreboard pixels advance');
  assert.notEqual(firstSports.clock,secondSports.clock);
  assert.ok(footerChange>0,'actual clock footer pixels change during held art');
  // No time injection: wait for the normal game clock to reach its next scheduled sports fixture.
  await page.waitForFunction(id=>{const p=window.__TGG_WORLD__.session.debugHomeDetails().tv?.program;return p?.programId&&p.programId!==id;},firstSports.program);
  const cut=await captureSportsTexture('natural-fixture-cut');
  assert.equal(cut.frame,0);assert.notEqual(cut.program,firstSports.program);
  assert.equal(cut.score.quarter,1);assert.ok(cut.score.home!==firstSports.score.home||cut.score.away!==firstSports.score.away);
  const cutActors=pixelDifference(firstSports,cut),cutBackdrop=pixelDifference(firstSports.backdrop,cut.backdrop);
  assert.ok(cutActors>0&&cutBackdrop>0,'natural scheduled fixture cut repaints both original court regions');
  stillProof={initialActorHash:pixelHash(initial),initialBackdropHash:pixelHash(initial.backdrop),clockFrom:firstSports.clock,clockTo:secondSports.clock,footerChange,scoreChange,scoreFrom:firstSports.score,scoreTo:secondSports.score,cutScore:cut.score,cutProgram:cut.program,cutClock:cut.clock,cutActors,cutBackdrop};
 }
 const sportsTexture={width:firstSports.width,height:firstSports.height,roi:firstSports.roi,firstFrame:firstSports.frame,secondFrame:secondSports.frame,
  firstPaintCount:firstSports.paintCount,secondPaintCount:secondSports.paintCount,changedPixels:changedSportsPixels,
  firstHash:pixelHash(firstSports),secondHash:pixelHash(secondSports),centerCourtROI:firstSports.backdrop.roi,centerCourtChangedPixels:backdropPixels,centerCourtFirstHash:pixelHash(firstSports.backdrop),program:firstSports.program,reducedMotion:pad,stillProof};
 const finalGeometry=await remoteGeometry();
 await remote.getByRole('button',{name:'Speak TV caption with local voice'}).click();
 if(touch)await remote.locator('.w-tv-guide summary').tap();else await remote.locator('.w-tv-guide summary').click();assert.equal(await remote.locator('.w-tv-guide').getAttribute('open'),'');
 if(touch)await remote.locator('.w-tv-guide summary').tap();else await remote.locator('.w-tv-guide summary').click();assert.equal(await remote.locator('.w-tv-guide').getAttribute('open'),null);
 const voices=await page.evaluate(()=>window.__tvVoiceRecords);assert.ok(voices.length>=1&&voices.at(-1).local);assert.match(voices.at(-1).text,/On TGG Sports/);
 const photo=await page.evaluate(async()=>{
  const {session}=window.__TGG_WORLD__;
  session.debugObserve({x:-4.25,y:1.45,z:6.0,tx:-5.15,ty:.86,tz:4.72});
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return {png:session.captureFrame(),calls:session.debugRenderAudit().calls};
 });
 assert.ok(photo.png?.startsWith('data:image/png;base64,')&&photo.calls>0);
 await writeFile(out+'/'+input+'-seat-sports.png',Buffer.from(photo.png.split(',')[1],'base64'));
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
 const receipt={input,actualBrowser:true,stagedApproachOnly:true,realSeating:true,capsuleUnmovedWhileSeated:true,physicalRemoteGripGap:grip.remote.gripGap,seatedPowerCycle:true,channelChange:true,originalCaption:true,syntheticLocalVoiceSelection:true,normalStand:true,remoteRestored:true,ordinarySaveUnchanged:true,renderDrawCalls:photo.calls,sportsTexture,initialGeometry,finalGeometry,externalMediaRequests:0};
 await writeFile(out+'/'+input+'-seat-sports.json',JSON.stringify(receipt,null,2));console.log('PASS TGG seated Sports',JSON.stringify(receipt));
}catch(error){console.error(await snap().catch(()=>null));console.error('prompt',await page.locator('.w-prompt').innerText().catch(()=>null));throw error;}finally{await browser.close();}
