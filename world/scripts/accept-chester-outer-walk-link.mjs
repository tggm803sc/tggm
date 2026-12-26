/** Court-complete disposable fixture; actual normal Xbox walk only to the historic connector approach, not the Saluda notice. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_CAREER_STAGES,chesterCareerPoint,chesterCareerView } from '../src/world/chester-career-route.js';
import { MAIN_CROSSING } from '../src/world/game/street-right-of-way.js';
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-outer-local-set-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Outer Walk QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
const sceneId='scene-neighborhood';
const [kit,spin,court,board,show]=CHESTER_CAREER_STAGES;
save.world.chesterCareerRoute={receipts:{
 [kit.id]:{id:kit.id,type:kit.type,count:1,seconds:0,cash:0,rep:0,at:30},
 [spin.id]:{id:spin.id,type:spin.type,count:3,seconds:4.38,cash:0,rep:0,at:31},
 [court.id]:{id:court.id,type:court.type,count:3,seconds:10,cash:0,rep:0,at:32}
}};
assert.equal(chesterCareerView(save,{sceneId}).current.id,board.id);
const start=probe?{x:-154.9,z:-26}:chesterCareerPoint({...court.site,point:court.gates.at(-1)},sceneId);
const fixture=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:.12,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Local Set QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__localSetPad=pad;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__localSetPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__localSetPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__localSetPad.buttons[index];let timer;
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

 const card=page.locator('.w-chester-route-card:not([hidden])');
 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 async function resume(){
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
   await target('^Continue',null);await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
   await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'}catch{return false;}});
   await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
 }
 async function pin(id){
   await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
   await target('^Phone$','.w-pause');await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
   await target('^Missions(?:, [0-9]+ waiting)?$','.w-phone');
   await press(0,()=>!!document.querySelector('.w-phone [aria-label="Chester Local Set"]'));
   await target('^Pin Chester stop$','.w-phone');
   await press(0,id=>!document.querySelector('.w-phone:not([hidden])')&&window.__TGG_WORLD__.session.debugPose().navigation.target==='chester-career:'+id,id);
 }
 const walked=[];
 const trafficProof=[];
 async function walk(id,x,z,radius=.35,tight=false){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius,tight})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let distance=0,prev=session.debugPose().player;
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;
       if(id==='main-zebra-crossing'){
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual zebra walk');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight});walked.push(point);console.log('WALK '+JSON.stringify(point));
 }


 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),wallet=before.profile.cash,rep=before.profile.reputation,garage=JSON.stringify(before.world.garage),prior=structuredClone(before.world.chesterCareerRoute);
 const stripSamples=await page.evaluate(()=>{
   const session=window.__TGG_WORLD__.session,rows=[];
   // Inspect all 1.50m-wide actual support strips, not just the walking centre.
   for(let z=4.25;z>=-54;z-=.25){
     if(z<=-41.5&&z>=-48.5)continue;
     for(const x of [-155.64,-155.4,-154.9,-154.4,-154.16]){
       const ground=session.debugGroundAt(x,z);
       const hit=session.debugColliders.find(b=>(b.maxY??b.top??3)>.36&&(b.minY??0)<1.78&&x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ);
       rows.push({x,z,ground,hit:hit?.tag??null});
     }
   }
   return rows;
 });
 const drivewayHeights=await page.evaluate(()=>[-54,-138.5].map(x=>({x,z:5.58,ground:window.__TGG_WORLD__.session.debugGroundAt(x,5.58)})));
 if(probe){
   await page.screenshot({path:out+'/'+probe+'-connector.jpg',type:'jpeg',quality:85});
   await writeFile(out+'/'+probe+'-samples.json',JSON.stringify({pose:await pose(),samples:stripSamples,drivewayHeights},null,2));
   if(probe==='after'){
     assert.ok(stripSamples.every(p=>p.ground?.kind==='sidewalk'&&p.ground.top>=.074&&p.ground.top<=.121&&!p.hit),'actual clear 1.50m sidewalk supports');
     assert.ok(drivewayHeights.every(p=>p.ground?.kind==='driveway'&&Math.abs(p.ground.top-.0635)<1e-5),'existing concrete height after correction');
   }else assert.ok(drivewayHeights.every(p=>p.ground&&p.ground.top===0),'baseline showed missing physical concrete supports');
 }else{
   const bad=stripSamples.filter(p=>p.ground?.kind!=='sidewalk'||p.ground.top<.074||p.ground.top>.121||p.hit);
   assert.deepEqual(bad,[],'every sampled 1.50m connector support is present and unobstructed');
   assert.equal(chesterCareerView(before,{sceneId}).current.id,board.id);
   const steps=[
     ['court-return-gate-2',55.6,35.7],['court-return-gate-1',53.3,35.5],['court-west-entrance',49.6,33],['court-west-approach',49.6,29.2],['court-exit',53,26.2],['park-path',54,23.1],['park-front',54,18.42],['main-south-46',46,18.42],['main-south-40',40.3,18.15],
     ['main-south-35',35,18.15],['main-south-30',30,18.15],['main-south-24',24,18.15],['market-east',21.1,18.4],
     ['market-east-join',20.9,17.97],['market-east-19',19,17.97],['market-centre-16',16,17.97],['market-west-13',13,17.97],['market-west-10.5',10.5,17.97],['market-west-9',9,17.97],['zebra-south',MAIN_CROSSING.x,MAIN_CROSSING.farZ],
   ];
   for(const [id,x,z] of steps)await walk(id,x,z,.24,true);
   const crossingStart=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.trafficHits);
   const gate=await page.waitForFunction(cross=>{
     const session=window.__TGG_WORLD__.session,s=session.debugState,boxes=[...(s.chesterLaneBodies||[])];
     const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
     const clear=!boxes.some(b=>b.minX<cross.x+cross.halfWidth+1&&b.maxX>cross.x-cross.halfWidth-1&&b.minZ<cross.farZ-1&&b.maxZ>cross.nearZ+1);
     return clear?{clear,boxes,walker:s.chesterCrossing}:false;
   },MAIN_CROSSING,{timeout:95000});
   trafficProof.push(await gate.jsonValue());
   await walk('main-zebra-crossing',MAIN_CROSSING.x,MAIN_CROSSING.nearZ,.28,true);
   trafficProof.push({hitsBefore:crossingStart,hitsAfter:await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.trafficHits)});
   assert.equal(trafficProof.at(-1).hitsAfter,crossingStart);
   await page.screenshot({path:out+'/main-zebra-crossed.jpg',type:'jpeg',quality:70});
   // Actual driveways remain driveways; measure their existing pavement support.
   const drivewaySupport=await page.evaluate(()=>[-8.52,-8.3,-5.6,-2.9,-2.68,-56.42,-56.3,-54,-51.7,-51.58,-140.92,-140.8,-138.5,-136.2,-136.08].map(x=>({x,z:5.58,ground:window.__TGG_WORLD__.session.debugGroundAt(x,5.58)})));
   assert.ok(drivewaySupport.every(p=>p.ground&&p.ground.top>=0&&p.ground.top<=.121),'existing driveway support stays walkable');
   assert.ok(drivewayHeights.every(p=>p.ground?.kind==='driveway'&&Math.abs(p.ground.top-.0635)<1e-5));
   let cursor=MAIN_CROSSING.x;
   for(const x of [0,-2.4,-5.6,-8.8,-20,-34,-48,-51.3,-54,-56.7,-70,-90,-110,-135.7,-138.5,-141.2,-150,-154.9]){
     const count=Math.ceil(Math.abs(x-cursor)/6);for(let j=1;j<=count;j++)await walk('main-north-'+(cursor+(x-cursor)*j/count).toFixed(2),cursor+(x-cursor)*j/count,5.58,.25,true);cursor=x;
   }
   const drivenFootHeights=walked.filter(p=>['main-north--54.00','main-north--138.50'].includes(p.id));
   assert.equal(drivenFootHeights.length,2);
   assert.ok(drivenFootHeights.every(p=>Math.abs(p.y-.0635)<.012),'normal walker actually stands on existing concrete');
   await page.screenshot({path:out+'/main-connector-join.jpg',type:'jpeg',quality:70});
   for(const z of [0,-7,-14,-21,-28,-35,-40.4])await walk('outer-footway-'+z,-154.9,z,.24,true);
   // Existing Gadsden road, crossing mark, and lane are not a new road. There
   // is no claim of downtown traffic yielding; record actual live lane bodies.
   const gd=await page.evaluate(()=>{const session=window.__TGG_WORLD__.session,s=session.debugState;return {laneBodies:s.chesterLaneBodies||[],bus:session.debugChesterBus?.(),ground:session.debugGroundAt(-154.9,-45)};});
   assert.ok(gd.ground&&Math.abs(gd.ground.top-.074)<.025,'actual Gadsden crossing road support');
   assert.ok(!gd.laneBodies.some(b=>b.minX<-153.9&&b.maxX>-155.9&&b.minZ<-39.4&&b.maxZ>-50.6),'actual crossing clear');
   await page.screenshot({path:out+'/gadsden-crossing-approach.jpg',type:'jpeg',quality:70});
   for(const z of [-45,-49.6,-54])await walk('gadsden-existing-crossing-'+z,-154.9,z,.24,true);
   const final=await read(),arrived=await pose();assert.equal(arrived.scene,sceneId);assert.equal(arrived.mode,'foot');
   assert.ok(Math.hypot(arrived.player.x+154.9,arrived.player.z+54)<.35);
   assert.deepEqual(final.world.chesterCareerRoute,prior);assert.equal(final.profile.cash,wallet);assert.equal(final.profile.reputation,rep);assert.equal(JSON.stringify(final.world.garage),garage);
   assert.equal(chesterCareerView(final,{sceneId}).current.id,board.id);
   await page.screenshot({path:out+'/outer-approach-stop.jpg',type:'jpeg',quality:75});
   await page.reload({waitUntil:'domcontentloaded'});await resume();const restored=await read();
   assert.deepEqual(restored.world.chesterCareerRoute,prior);assert.equal(restored.profile.cash,wallet);assert.equal(restored.profile.reputation,rep);assert.equal(JSON.stringify(restored.world.garage),garage);assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
   const receipt={actualBrowser:true,normalSyntheticXbox:true,keyboardOrPointerInputInjected:false,initialFixture:'prior three Local Set receipts at native final court gate',noDebugTicks:true,actualContinuousWalk:true,stopBeforeDowntownJunction:true,notSaludaCompletion:true,walked,stripSamples,drivewaySupport,drivewayHeights,drivenFootHeights,trafficProof,gdCrossing:gd,walletBefore:wallet,walletAfter:restored.profile.cash,repBefore:rep,repAfter:restored.profile.reputation,ordinarySaveUntouched:true,personalGarageUnchanged:true,storyAudioNotPlayed:true};
   await writeFile(out+'/outer-walk-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS actual outer Chester walk '+JSON.stringify({distance:walked.reduce((n,p)=>n+p.distance,0),waypoints:walked.length,widthSamples:stripSamples.length,cash:wallet,rep,drivewayHeights,drivenFootHeights,stop:arrived.player}));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{await browser.close();}
