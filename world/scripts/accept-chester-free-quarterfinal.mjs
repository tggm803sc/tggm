/** QA only: prior earned Chester receipts and public court approach are a disposable fixture; subsequent game actions and clock are normal controller input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readActivities, defaultActivities, doActivity } from '../src/world/life/city-activities.js';
import { readStreetball } from '../src/world/streetball.js';
import { chesterParkLadder } from '../src/world/chester-park-ladder.js';
import { readStreetballMerch } from '../src/world/streetball-merch.js';
import { readRide, settleCabinFare } from '../src/world/tgg-ride.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-quarterfinal-test';
const created=createPlayerProfile({avatar:defaultAvatarConfig({name:'Court QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(created.ok,JSON.stringify(created.errors));const {profile}=created;
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=13;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86+25+26,reputation:save.profile.reputation+7+2+3};

const sceneId='scene-neighborhood';
// Actual earned #1375 receipt from the verified normal-controller hosted artifact.
const priorVIP={id:'vip-kit',sceneId,count:2,seconds:10.99,cash:25,rep:2,at:1798355458850};
const priorRelay={id:'rival-relay',sceneId,count:3,seconds:11.94,cash:26,rep:3,at:1798356731514};
save.world.liveCityEvents={receipts:{'vip-kit':priorVIP,'rival-relay':priorRelay}};

const priorRide=Object.freeze({id:'cabin-2f56cd13-e8ee-46b8-8c7f-d10b0f398686',phase:'dropped-off',
 fromId:'curb:scene-neighborhood',toId:'dropoff:scene-neighborhood',fromName:'Pickup curb',toName:'Eastside Hardware',
 classId:'sedan',className:'TGG Ride Sedan',metres:15,minutes:.1,fare:5,day:2,
 kind:'passenger',mode:'passenger',total:5,tip:0,at:1798359444885});
const priorFare=settleCabinFare(save,priorRide,priorRide.at);
assert.ok(priorFare.ok&&priorFare.charged);assert.deepEqual(priorFare.trip,priorRide);save=priorFare.save;
const frontage={x:54,z:22.8},marker={x:54,z:25.2};
const activities=defaultActivities();
save.world.life={...save.world.life,activities:{...activities,stats:{...activities.stats,energy:45,hunger:55,mood:50,stress:30}}};
const previousHardware=doActivity(save,'hardware-store',{day:2,hour:12.535958333333316,at:1798360115722});
assert.ok(previousHardware.ok);assert.equal(previousHardware.save.profile.cash,1466);save=previousHardware.save;
const priorHardware=readActivities(save).last;assert.deepEqual(priorHardware,{id:'hardware-store',at:1798360115722,day:2,hour:12.535958333333316,cost:16,cashGain:0,minutes:35});
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.08,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Existing free original Chester 3v3 Quarterfinal, naturally earned verdict; no championship, gear equip, wager or real payment',seeded:['Moving Day','five earlier earned Local Set receipts/reward','exact prior VIP/Rival/Ride/Hardware receipt fixtures #1375/#1377/#1380/#1383','supported public court path and game clock only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Court QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__courtPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__courtPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__courtPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
  await neutral();
 }
 // Controller general menu path enumerates visible controls in DOM order.
 // Match a required target within the actual surface, then move solely by
 // D-pad focus events; never set focus or click ourselves.
 async function target(copy,scope){
  for(let tries=0;tries<180;tries++){
   const info=await page.evaluate(({copy,scope})=>{
    const root=scope?document.querySelector(scope):document;
    const controls=[...root.querySelectorAll('button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(e=>!e.disabled&&e.getAttribute('aria-hidden')!=='true'&&!e.closest('[hidden]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length&&(()=>{for(let p=e.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS'&&!p.open&&!Array.from(p.children).find(x=>x.tagName==='SUMMARY')?.contains(e))return false;}return true;})());
    const label=e=>(e?.getAttribute('aria-label')||e?.textContent||'').trim().replace(/\s+/g,' ');
    const regex=new RegExp(copy,'i'),to=controls.findIndex(e=>(!scope||e.closest(scope))&&regex.test(label(e)));
    return {from:controls.indexOf(document.activeElement),to,n:controls.length,focus:label(document.activeElement),labels:controls.map(label).slice(0,45)};
   },{copy,scope});
   if(info.to<0)throw Error('No visible target '+copy+' '+JSON.stringify(info));
   if(info.to===info.from){trail.push({copy,actualFocus:info.focus,method:'normal D-pad edges'});return;}
   const down=info.from<0?0:(info.to-info.from+info.n)%info.n,up=info.from<0?1:(info.from-info.to+info.n)%info.n;
   const index=down<=up?13:12;
   let focused;
   try{focused=await page.evaluate(index=>new Promise((resolve,reject)=>{
    const button=window.__courtPad.buttons[index];let timer;
    const previous=document.activeElement;
    const release=()=>Object.assign(button,{pressed:false,value:0,touched:false});
    const cleanup=()=>{release();clearTimeout(timer);document.removeEventListener('focusin',next,true);};
    const next=e=>{if(e.target!==previous){cleanup();resolve((e.target.getAttribute('aria-label')||e.target.textContent||'').trim().slice(0,160));}};
    document.addEventListener('focusin',next,true);
    timer=setTimeout(()=>{cleanup();reject(Error('Normal D-pad edge did not move focus'));},15000);
    Object.assign(button,{pressed:true,value:1,touched:true});
   }),index);}catch(error){console.log('FOCUS STALL '+JSON.stringify({copy,scope,info,direction:index===13?'down':'up',trail:trail.slice(-12),actual:await page.evaluate(()=>({focus:document.activeElement?.outerHTML?.slice(0,700),phone:document.querySelector('.w-phone:not([hidden])')?.innerText?.slice(0,1400)}))}));await page.screenshot({path:out+'/focus-stall.jpg',type:'jpeg',quality:65});throw error;}
   trail.push({direction:index===13?'down':'up',focus:focused});await neutral();
  }
  throw Error('Target not reached: '+copy);
 }

 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 async function resume(){
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
   await target('^Continue',null);await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
   await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'}catch{return false;}});
   await page.waitForFunction(()=>document.body.classList.contains('w-controller')&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
 }
 const walked=[];
 async function walk(id,x,z,radius=.35,tight=false,corridor=null){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius,tight,corridor})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__courtPad,start=performance.now();let capsuleSamples=0,distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
     const nearest=p=>Math.min(...corridor.slice(1).map((b,i)=>{const a=corridor[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
       for(const p of [{x:cur.x,z:cur.z},...Array.from({length:32},(_,k)=>({x:cur.x+.42*Math.cos(k*Math.PI/16),z:cur.z+.42*Math.sin(k*Math.PI/16)}))]){
         const g=session.debugGroundAt(p.x,p.z),solid=session.debugColliders.find(c=>(c.maxY??Infinity)>cur.y+.04&&(c.minY??0)<cur.y+1.54&&p.x>c.minX&&p.x<c.maxX&&p.z>c.minZ&&p.z<c.maxZ);
         capsuleSamples++;if(!g||g.top<.04||g.top>.13||solid)throw Error('Actual court capsule support/clearance '+JSON.stringify({id,cur,p,g,solid}));
       }
       if(corridor){const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);if(offset>.33)throw Error('Player capsule leaves 1.50m marked route '+JSON.stringify({id,cur,offset}));}
       {
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual public court approach');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,capsuleSamples,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }





 const dialog=page.locator('.s4-chester-live[open]');
 const phase=()=>page.evaluate(()=>document.querySelector('.s4-chester-live[open]')?.dataset.matchPhase??null);
 function invariants(state,base){
  assert.deepEqual(state.profile,base.profile);assert.deepEqual(state.progress,base.progress);
  for(const key of ['garage','entry','story','chesterCareerRoute','liveCityEvents','tggRide','streetballMerch','proAm'])assert.deepEqual(state.world[key],base.world[key],key);
  assert.deepEqual(readActivities(state).history,readActivities(base).history);assert.equal(readActivities(state).count,1);
  assert.deepEqual(readRide(state).history,[priorRide]);assert.deepEqual(readRide(state).passenger,priorRide);assert.deepEqual(readActivities(state).last,priorHardware);
  assert.equal(state.world.streetball?.paidEntry,undefined,'No paid game selected or reserved');
 }
 function stableCourt(state){const {carryover,...stable}=readStreetball(state);return stable;}
 async function startFreeQuarterfinal(){
  await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Chester Park Pickup'));
  await press(2,()=>document.querySelector('.s4-chester-live[open]')?.dataset.matchPhase==='live');
  await press(9,()=>document.querySelector('.s4-chester-live[open]')?.dataset.matchPhase==='setup');
  const button=dialog.locator('[data-match-tournament]');await button.waitFor();assert.equal(await button.textContent(),'3v3 tournament · Park Regulars');
  await target('^3v3 tournament · Park Regulars$','.s4-chester-live');
  assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-match-tournament')),true);
  await page.screenshot({path:out+'/free-quarterfinal-focused.png'});
  await press(0,()=>document.querySelector('.s4-chester-live[open]')?.dataset.matchPhase==='live');
  assert.equal(await phase(),'live');
  const current=await read();invariants(current,before);assert.equal(readStreetball(current).games,0);
  await page.waitForFunction(()=>!!window.__TGG_WORLD__.session.debugChesterPickup());
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),initial=(await pose()).player;
 assert.ok(Math.hypot(initial.x-frontage.x,initial.z-frontage.z)<.22,JSON.stringify(initial));assert.equal(before.profile.cash,1466);assert.equal(before.profile.reputation,18);
 assert.equal(readStreetball(before).games,0);assert.equal(readStreetball(before).rep,0);assert.equal(chesterParkLadder(before).won,0);
 assert.equal(readStreetballMerch(before).items.find(d=>d.id==='chester-court-lows').unlocked,false);assert.equal(readStreetballMerch(before).clout,0);
 invariants(before,before);await page.screenshot({path:out+'/public-court-approach.png'});
 await walk('court-entry-public-path',marker.x,marker.z,.15,true);
 const approach=(await pose()).player;
 await page.screenshot({path:out+'/native-court-prompt.png'});
 await startFreeQuarterfinal();await page.screenshot({path:out+'/cancel-attempt-live.png'});
 await press(1,()=>!document.querySelector('.s4-chester-live[open]'));
 const cancelled=await read();invariants(cancelled,before);
 assert.deepEqual(stableCourt(cancelled),stableCourt(before));assert.deepEqual(chesterParkLadder(cancelled),chesterParkLadder(before));
 assert.equal(readStreetballMerch(cancelled).items.find(d=>d.id==='chester-court-lows').unlocked,false);
 assert.ok(Math.hypot((await pose()).player.x-approach.x,(await pose()).player.z-approach.z)<.15);
 report.cancelled={normalB:true,noNewResult:true,noRep:true,noCharge:true};
 await startFreeQuarterfinal();
 const view=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterPickup());
 await page.evaluate(()=>{window.__courtPad.axes[1]=-.68});
 try{await page.waitForFunction(x=>(window.__TGG_WORLD__.session.debugChesterPickup()?.hero.x??x)<x-.42,view.hero.x,{timeout:15000});}
 finally{await page.evaluate(()=>{window.__courtPad.axes[1]=0});}
 const moved=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterPickup());assert.ok(view.hero.x-moved.hero.x>.42);
 await page.screenshot({path:out+'/actual-controller-movement.png'});
 // Normal controller only: repeat ordinary movement, pass, steal and hold/release X
 // from the visible meter. The game owns the clock, scores, random outcome and
 // settlement; the test never supplies a game state or a verdict.
 const playing=await page.evaluate(async()=>{
  const pad=window.__courtPad,dlg=()=>document.querySelector('.s4-chester-live[open]'),score=()=>dlg()?.querySelector('[aria-label="Match score"]')?.textContent??'';
  const meter=()=>dlg()?.querySelector('[aria-label="Shot meter"]'),status=()=>dlg()?.querySelector('[data-streetball-status]')?.textContent??'';
  const set=(i,value)=>Object.assign(pad.buttons[i],{pressed:value,value:Number(value),touched:value});
  const began=performance.now();let stage='shoot',stageAt=began,frames=0,shotAttempts=0,meterReleases=0,passes=0,steals=0,maxMeter=0;const clockSamples=[];
  const next=(name,now)=>{stage=name;stageAt=now;};
  try{
   for(;;){
    const now=performance.now(),root=dlg();if(!root)throw Error('Court unexpectedly closed during free match');
    if(root.dataset.matchPhase==='final')return {frames,shotAttempts,meterReleases,passes,steals,maxMeter,clockSamples,finalScore:score(),finalStatus:status(),wallMs:now-began};
    if(now-began>360000)throw Error('Natural free match did not finish: '+JSON.stringify({frames,stage,score:score(),clockSamples:clockSamples.slice(-8)}));
    frames++;if(frames===1||frames%60===0)clockSamples.push({score:score(),status:status(),ms:now-began});
    const elapsed=now-stageAt,m=meter();
    if(stage==='shoot'){
      if(!pad.buttons[2].pressed){set(2,true);shotAttempts++;}
      const actual=m&&!m.hidden&&m.getClientRects().length?Number(m.value):0;
      maxMeter=Math.max(maxMeter,actual);
      if(actual>=.66||elapsed>=1350){set(2,false);if(actual>0)meterReleases++;next('release',now);}
    }else if(stage==='release'&&elapsed>=150){set(0,true);passes++;next('pass',now);}
    else if(stage==='pass'&&elapsed>=120){set(0,false);next('move',now);}
    else if(stage==='move'){
      pad.axes[1]=-.68;
      if(elapsed>=560){pad.axes[1]=0;set(5,true);steals++;next('steal',now);}
    }else if(stage==='steal'&&elapsed>=120){set(5,false);next('neutral',now);}
    else if(stage==='neutral'&&elapsed>=180){next('shoot',now);}
    await new Promise(requestAnimationFrame);
   }
  }finally{pad.axes[0]=pad.axes[1]=0;for(const i of [0,2,5])set(i,false);}
 });
 assert.ok(playing.frames>0&&playing.shotAttempts>0&&playing.clockSamples.length>0,JSON.stringify(playing));
 report.playing=playing;await page.waitForFunction(()=>document.querySelector('.s4-chester-live [data-streetball-status]')?.textContent?.includes('Match saved.'));
 const result=await read(),ledger=readStreetball(result),ladder=chesterParkLadder(result),gear=readStreetballMerch(result);
 const finalUi=await page.evaluate(()=>({score:document.querySelector('.s4-chester-live [aria-label="Match score"]')?.textContent,status:document.querySelector('.s4-chester-live [data-streetball-status]')?.textContent}));
 const scoreMatch=finalUi.score.match(/HOME\s+(\d+)\s*·\s*(\d+)\s+AWAY/);assert.ok(scoreMatch,JSON.stringify(finalUi));
 const home=Number(scoreMatch[1]),away=Number(scoreMatch[2]),winner=home>away?'home':home<away?'away':null,won=winner==='home';
 assert.match(finalUi.status,won?/You won\. Match saved\./:winner==='away'?/Away takes it\. Match saved\./:/Draw\. Match saved\./);
 invariants(result,before);
 assert.equal(ledger.games,1);assert.equal(ledger.wins,Number(won));assert.equal(ledger.settled.length,1);assert.equal(typeof ledger.settled[0],'string');
 const actionCount=['shots','assists','breakers','steals'].reduce((n,k)=>n+ledger.stats[k],0);
 assert.ok(actionCount>0&&playing.meterReleases>0,'actual released shot and saved played action are required, not idle clock completion');
 assert.equal(ledger.rep,won?6:2);assert.equal(ladder.won,Number(won));assert.equal(ladder.losses,Number(winner==='away'));assert.equal(ladder.draws,Number(winner===null));assert.equal(ladder.champion,false);
 assert.equal(ladder.next?.round,won?'Semifinal':'Quarterfinal');
 assert.equal(gear.rep,ledger.rep);assert.equal(gear.clout,0);assert.equal(gear.items.find(d=>d.id==='chester-court-lows').unlocked,true);assert.deepEqual(gear.equipped,{sneakers:null,apparel:null});
 report.actualResult={finalUi,winner,home,away,actionCount,ledger,ladder,gear:gear.items.map(d=>({id:d.id,unlocked:d.unlocked,equipped:d.equipped})),noWager:true};
 await page.screenshot({path:out+'/natural-quarterfinal-result.png'});
 await press(1,()=>!document.querySelector('.s4-chester-live[open]'));assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterPickup()),null);
 assert.ok(Math.hypot((await pose()).player.x-approach.x,(await pose()).player.z-approach.z)<.15);
 await walk('court-exit-public-path',frontage.x,frontage.z,.12,true);
 const returned=(await pose()).player;assert.ok(Math.hypot(returned.x-frontage.x,returned.z-frontage.z)<.2);
 await page.screenshot({path:out+'/public-court-return.png'});
 const beforeReload=await read();invariants(beforeReload,before);assert.deepEqual(stableCourt(beforeReload),stableCourt(result));
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read(),restoredPose=(await pose()).player;invariants(restored,before);assert.deepEqual(stableCourt(restored),stableCourt(result));assert.deepEqual(chesterParkLadder(restored),ladder);
 assert.equal(readStreetballMerch(restored).items.find(d=>d.id==='chester-court-lows').unlocked,true);assert.deepEqual(readStreetballMerch(restored).equipped,{sneakers:null,apparel:null});
 assert.ok(Math.hypot(restoredPose.x-returned.x,restoredPose.z-returned.z)<.22,JSON.stringify({returned,restoredPose}));
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.ok(walked.every(w=>w.capsuleSamples>0&&w.maxStep<=.13&&w.minY>=.04&&w.maxY<=.13));
 await page.screenshot({path:out+'/continued-court-approach.png'});
 Object.assign(report,{beforeCash:before.profile.cash,afterCash:restored.profile.cash,careerRep:restored.profile.reputation,initial,approach,returned,restoredPose,walked,controllerFocus:trail,actualControllerMovement:{before:view.hero,after:moved.hero},ordinarySaveUntouched:true,priorReceiptsPreserved:true,continued:true,duplicateSettlementUnitOnly:true,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS actual free Chester quarterfinal '+JSON.stringify({finalUi,winner,actionCount,gameId:ledger.settled[0],courtRep:ledger.rep,ladder,cash:restored.profile.cash,gearUnlocked:true,continued:true,walked}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
