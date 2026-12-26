/** Complete Chester Local Set in one disposable normal-controller session. Initial porch fixture only; no seeded Local Set receipts, position/time writes, private audio, or mid-run reload. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_CAREER_STAGES,chesterCareerPoint,chesterCareerView } from '../src/world/chester-career-route.js';
import { MAIN_CROSSING } from '../src/world/game/street-right-of-way.js';
import { CHURCH_EAST_POINTS } from '../src/world/game/chester-church-east-walk.js';
import { planChesterChurchGadsdenCrossings } from '../src/world/game/chester-church-gadsden-crossings.js';
import { planChesterHudsonSaluda } from '../src/world/game/chester-hudson-saluda.js';
import { planChesterCourthouseWalk } from '../src/world/game/chester-courthouse-walk.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-complete-local-set-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Complete Local Set QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
const sceneId='scene-neighborhood';
const [kit,spin,court,board,show]=CHESTER_CAREER_STAGES;
assert.equal(chesterCareerView(save,{sceneId}).current.id,kit.id);
const start=chesterCareerPoint(kit.site,sceneId),spinPoint=chesterCareerPoint(spin.site,sceneId),courtPoint=chesterCareerPoint(court.site,sceneId);
const courtGates=court.gates.map(point=>chesterCareerPoint({...court.site,point},sceneId));
const fixture=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:.12,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Local Set QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__localSetPad=pad;window.__TGG_GEO__=true;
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
 async function walk(id,x,z,radius=.35,tight=false,corridor=null){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius,tight,corridor})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
     const nearest=p=>Math.min(...corridor.slice(1).map((b,i)=>{const a=corridor[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
       if(corridor){const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);if(offset>.33)throw Error('Player capsule leaves 1.50m marked route '+JSON.stringify({id,cur,offset}));}
       if(id.startsWith('main-zebra-crossing')||corridor){
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual zebra walk');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));
 }

 const trafficProof=[];
 async function crossMain(direction){
   const crossingStart=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.trafficHits);
   const gate=await page.waitForFunction(cross=>{
     const session=window.__TGG_WORLD__.session,s=session.debugState,boxes=[...(s.chesterLaneBodies||[])];
     const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
     const clear=!boxes.some(b=>b.minX<cross.x+cross.halfWidth+1&&b.maxX>cross.x-cross.halfWidth-1&&b.minZ<cross.farZ-1&&b.maxZ>cross.nearZ+1);
     return clear?{clear,boxes,walker:s.chesterCrossing}:false;
   },MAIN_CROSSING,{timeout:95000});
   const observed=await gate.jsonValue();
   await walk('main-zebra-crossing-'+direction,MAIN_CROSSING.x,direction==='north'?MAIN_CROSSING.nearZ:MAIN_CROSSING.farZ,.28,true);
   const after=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.trafficHits);
   assert.equal(after,crossingStart);trafficProof.push({direction,observed,hitsBefore:crossingStart,hitsAfter:after});
 }
 async function walkPolyline(name,route,{flat=false,grade=false}={}){
   const first=await pose();assert.ok(Math.hypot(first.player.x-route[0].x,first.player.z-route[0].z)<.33,'arrived through prior real seam: '+name);
   const start=walked.length;
   for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.5);
    for(let j=1;j<=n;j++)await walk(name+'-'+i+'-'+j,a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n,.15,true,[a,b]);
   }
   if(flat)assert.ok(walked.slice(start).every(p=>p.minY===0&&p.maxY===0&&p.maxStep===0),'existing flat grade stays unchanged');
   if(grade)assert.ok(walked.slice(start).every(p=>p.maxStep<=.03),'actual shallow join remains walkable');
 }

 const readRoute=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts||{});
 const ready=id=>page.waitForFunction(id=>{const card=document.querySelector('.w-chester-route-card:not([hidden])');return card?.dataset.stage===id&&card?.dataset.active==='no'&&!card?.querySelector('button')?.disabled;},id);
 const complete=id=>page.waitForFunction(id=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts?.[id],id);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&p.draws===2));}catch{return false;}},null,{timeout:95000});
 const before=await read(),wallet=before.profile.cash,rep=before.profile.reputation,garage=JSON.stringify(before.world.garage),story=JSON.stringify(before.world.story),career=JSON.stringify(before.world.career);
 assert.deepEqual(await readRoute(),{});await ready(kit.id);
 await pin(kit.id);assert.deepEqual(await readRoute(),{});
 await press(0,id=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts?.[id],kit.id);
 let receipts=await readRoute();assert.equal(receipts[kit.id].count,1);assert.equal(receipts[spin.id],undefined);
 assert.equal((await read()).profile.cash,wallet);assert.equal((await read()).profile.reputation,rep);
 await page.screenshot({path:out+'/porch-kit-collected.jpg',type:'jpeg',quality:65});
 // Existing front path and public crosswalk, not another house/bedroom loop.
 const publicRoute=[
   ['porch-front-walk',0,-6.6],['front-walk-centre',0,-1],['main-north-sidewalk',0,MAIN_CROSSING.nearZ],
   ['zebra-near-landing',MAIN_CROSSING.x,MAIN_CROSSING.nearZ],
 ];
 for(const [id,x,z] of publicRoute)await walk(id,x,z,.35);
 await crossMain('south');
 // Use the approved 1.50m unobstructed sidewalk, not the old curbside pinch.
 await walk('market-sidewalk-entry',9,17.97,.2,true);
 for(const x of [10.5,13,16,19,20.9])await walk('market-sidewalk-'+x,x,17.97,.22,true);
 await walk('market-sidewalk-exit',21.1,18.4,.35);
 for(const x of [24,30,35,40.3])await walk('main-south-'+x,x,18.15,.35,true);
 await walk('Second Spin frontage',spinPoint.x,spinPoint.z,.35);
 assert.equal((await pose()).scene,sceneId);assert.equal((await pose()).mode,'foot');
 assert.equal((await readRoute())[spin.id],undefined);assert.equal((await read()).profile.cash,wallet);
 await ready(spin.id);
 await page.screenshot({path:out+'/second-spin-approach.jpg',type:'jpeg',quality:65});
 // Intentionally miss an entire soundcheck then retry the existing visible
 // cues. Silent settings avoid playing even the game's original cue tones.
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 await page.waitForFunction(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='no',null,{timeout:95000});
 assert.equal((await readRoute())[spin.id],undefined);assert.equal((await read()).profile.cash,wallet);
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 const cues=await page.evaluate(async()=>{
   const pad=window.__localSetPad,rows=[],start=performance.now();let held=false,lastHits=0,pressedAt=0;
   const set=value=>Object.assign(pad.buttons[0],{pressed:value,value:value?1:0,touched:value});
   try{for(;;){
     const save=window.__TGG_WORLD__.save;
     if(save.world.chesterCareerRoute.receipts['second-spin'])return rows;
     const card=document.querySelector('.w-chester-route-card:not([hidden])');
     const hits=Number(card?.querySelector('p')?.textContent?.match(/(\d+)\/3 cues/)?.[1]||0);
     if(held&&(hits>lastHits||card?.dataset.cue!=='on'||performance.now()-pressedAt>1800)){
       set(false);held=false;rows.push({type:'release',hits});
     }else if(!held&&card?.dataset.cue==='on'){
       lastHits=hits;pressedAt=performance.now();set(true);held=true;rows.push({type:'press',hits,visibleCue:true});
     }
     if(card?.dataset.active==='no'||performance.now()-start>95000)throw Error('Second Spin cue did not settle '+JSON.stringify({rows,card:card?.textContent}));
     await new Promise(requestAnimationFrame);
   }}finally{set(false);}
 });
 receipts=await readRoute();assert.equal(receipts[spin.id].count,3);assert.ok(cues.filter(c=>c.type==='press').length>=3);
 assert.equal((await read()).profile.cash,wallet);assert.equal((await read()).profile.reputation,rep);
 await page.screenshot({path:out+'/second-spin-cues-completed.jpg',type:'jpeg',quality:65});
 // Physically reach the adjacent court via the public entrance path. Being
 // near the court marker isn't a completed relay.
 for(const [id,x,z] of [['main-south-46',46,18.42],['park-path-front',54,18.42],['court-approach',54,23.1],['court-north',53,26.2],['court-west',49.6,29.2],['court-start',courtPoint.x,courtPoint.z]])await walk(id,x,z,.4);
 assert.equal((await pose()).mode,'foot');assert.equal((await readRoute())[court.id],undefined);
 assert.equal((await read()).profile.cash,wallet);await ready(court.id);
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 const gatePose=[];
 for(const [i,p] of courtGates.entries()){
   await walk('court-relay-gate-'+(i+1),p.x,p.z,.35);
   gatePose.push((await pose()).player);
   if(i<courtGates.length-1)assert.equal((await readRoute())[court.id],undefined);
 }
 await complete(court.id);

 const afterCourt=await read();
 assert.equal(afterCourt.world.chesterCareerRoute.receipts[court.id].count,3);
 assert.equal(chesterCareerView(afterCourt,{sceneId}).current.id,board.id);
 async function unchangedBeforeShow(ids){
  const s=await read(),receipts=s.world.chesterCareerRoute?.receipts??{};
  assert.deepEqual(Object.keys(receipts).sort(),[...ids].sort());
  assert.equal(s.profile.cash,wallet);assert.equal(s.profile.reputation,rep);
  assert.equal(JSON.stringify(s.world.garage),garage);assert.equal(JSON.stringify(s.world.story),story);assert.equal(JSON.stringify(s.world.career),career);
  assert.equal(receipts[show.id],undefined);
 }
 const priorIds=[kit.id,spin.id,court.id];
 await unchangedBeforeShow(priorIds);
 await page.screenshot({path:out+'/court-relay-earned.jpg',type:'jpeg',quality:70});
 // Continue the same actual session from final relay gate: no reload or
 // fresh fixture between the five authored stations.
 const steps=[
  ['court-return-gate-2',55.6,35.7],['court-return-gate-1',53.3,35.5],['court-west-entrance',49.6,33],['court-west-approach',49.6,29.2],['court-exit',53,26.2],['park-path',54,23.1],['park-front',54,18.42],['main-south-46',46,18.42],['main-south-40',40.3,18.15],
  ['main-south-35',35,18.15],['main-south-30',30,18.15],['main-south-24',24,18.15],['market-east',21.1,18.4],
  ['market-east-join',20.9,17.97],['market-east-19',19,17.97],['market-centre-16',16,17.97],['market-west-13',13,17.97],['market-west-10.5',10.5,17.97],['market-west-9',9,17.97],['zebra-south',MAIN_CROSSING.x,MAIN_CROSSING.farZ],
 ];
 for(const [id,x,z] of steps)await walk(id,x,z,.24,true);
 await crossMain('north');
 let cursor=MAIN_CROSSING.x;
 for(const x of [0,-2.4,-5.6,-8.8,-20,-34,-48,-51.3,-54,-56.7,-70,-90,-110,-135.7,-138.5,-141.2,-150,-154.9]){
  const count=Math.ceil(Math.abs(x-cursor)/6);for(let j=1;j<=count;j++)await walk('main-north-'+(cursor+(x-cursor)*j/count).toFixed(2),cursor+(x-cursor)*j/count,5.58,.25,true);cursor=x;
 }
 const drivewayFeet=walked.filter(p=>['main-north--54.00','main-north--138.50'].includes(p.id));
 assert.equal(drivewayFeet.length,2);assert.ok(drivewayFeet.every(p=>Math.abs(p.y-.0635)<.012));
 for(const z of [0,-7,-14,-21,-28,-35,-40.4])await walk('outer-footway-'+z,-154.9,z,.24,true);
 const gd=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {laneBodies:s.debugState.chesterLaneBodies||[],bus:s.debugChesterBus?.(),ground:s.debugGroundAt(-154.9,-45)};});
 assert.ok(gd.ground&&Math.abs(gd.ground.top-.074)<.025);
 assert.ok(!gd.laneBodies.some(b=>b.minX<-153.9&&b.maxX>-155.9&&b.minZ<-39.4&&b.maxZ>-50.6));
 for(const z of [-45,-49.6,-54])await walk('gadsden-existing-crossing-'+z,-154.9,z,.24,true);
 await unchangedBeforeShow(priorIds);
 // Exact previously proven physical connector, crossing pairs, and public
 // driveway mouth. This is the same player/session, not the earlier isolated
 // fixtures. Grade assertions are retained for flat new downtown ribbons.
 await walkPolyline('church-east',CHURCH_EAST_POINTS,{grade:true});
 const church=planChesterChurchGadsdenCrossings(),hudson=planChesterHudsonSaluda(),courtWalk=planChesterCourthouseWalk({hudson});
 await walkPolyline('church-gadsden',church.route,{flat:true});
 await walkPolyline('hudson-saluda',hudson.route,{flat:true});
 await unchangedBeforeShow(priorIds);
 await ready(board.id);await pin(board.id);await unchangedBeforeShow(priorIds);
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 await walkPolyline('saluda-clip',courtWalk.paths[0],{flat:true});
 await card.getByRole('button',{name:'Secure last cable clip',exact:true}).waitFor();
 assert.equal(await card.getByRole('button',{name:'Secure last cable clip',exact:true}).isEnabled(),true);
 await unchangedBeforeShow(priorIds);
 await press(0,id=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts[id],board.id);
 assert.equal((await readRoute())[board.id].count,2);
 const earnedFour=[...priorIds,board.id];await unchangedBeforeShow(earnedFour);
 await page.screenshot({path:out+'/saluda-clip-earned.jpg',type:'jpeg',quality:70});
 await pin(show.id);await unchangedBeforeShow(earnedFour);
 await walkPolyline('courthouse-existing-crossings',courtWalk.route,{flat:true});
 await ready(show.id);await unchangedBeforeShow(earnedFour);
 // Miss one whole four-cue soundcheck deliberately; no pay or completion.
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 await page.waitForFunction(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='no',null,{timeout:95000});
 await unchangedBeforeShow(earnedFour);
 // The normal renderer emits visible NOW cue windows. Only actual A edges
 // occur within observed windows; no debugTick or direct interaction calls.
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 const finalCues=await page.evaluate(async()=>{
   const pad=window.__localSetPad,rows=[],start=performance.now();let held=false,lastHits=0,pressedAt=0;
   const set=value=>Object.assign(pad.buttons[0],{pressed:value,value:value?1:0,touched:value});
   try{for(;;){
     const save=window.__TGG_WORLD__.save;
     if(save.world.chesterCareerRoute.receipts['square-show'])return rows;
     const card=document.querySelector('.w-chester-route-card:not([hidden])');
     const hits=Number(card?.querySelector('p')?.textContent?.match(/(\d+)\/3 cues/)?.[1]||0);
     if(held&&(hits>lastHits||card?.dataset.cue!=='on'||performance.now()-pressedAt>1800)){
       set(false);held=false;rows.push({type:'release',hits});
     }else if(!held&&card?.dataset.cue==='on'){
       lastHits=hits;pressedAt=performance.now();set(true);held=true;rows.push({type:'press',hits,visibleCue:true});
     }
     if(card?.dataset.active==='no'||performance.now()-start>95000)throw Error('Soundcheck did not settle '+JSON.stringify({rows,card:card?.textContent}));
     await new Promise(requestAnimationFrame);
   }}finally{set(false);}
 });

 const final=await read(),finalReceipts=final.world.chesterCareerRoute.receipts;
 assert.deepEqual(Object.keys(finalReceipts).sort(),[...earnedFour,show.id].sort());
 assert.equal(final.profile.cash,wallet+86);assert.equal(final.profile.reputation,rep+7);assert.equal(finalReceipts[show.id].count,3);
 assert.ok(finalCues.filter(c=>c.type==='press').length>=3);
 assert.equal(JSON.stringify(final.world.garage),garage);assert.equal(JSON.stringify(final.world.story),story);assert.equal(JSON.stringify(final.world.career),career);
 assert.equal(final.profile.xp,before.profile.xp);
 assert.equal(chesterCareerView(final,{sceneId}).completed,5);
 await page.screenshot({path:out+'/courthouse-show-earned.jpg',type:'jpeg',quality:70});
 // First and only reload occurs AFTER all five genuinely earned receipts.
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read();assert.deepEqual(restored.world.chesterCareerRoute,final.world.chesterCareerRoute);
 assert.equal(restored.profile.cash,wallet+86);assert.equal(restored.profile.reputation,rep+7);
 assert.equal(JSON.stringify(restored.world.garage),garage);assert.equal(JSON.stringify(restored.world.story),story);assert.equal(JSON.stringify(restored.world.career),career);
 await page.evaluate(()=>Object.assign(window.__localSetPad.buttons[0],{pressed:true,value:1,touched:true}));await neutral();
 await page.evaluate(()=>Object.assign(window.__localSetPad.buttons[0],{pressed:false,value:0,touched:false}));await neutral();
 const repeat=await read();assert.equal(repeat.profile.cash,wallet+86);assert.equal(repeat.profile.reputation,rep+7);assert.deepEqual(repeat.world.chesterCareerRoute,restored.world.chesterCareerRoute);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,normalSyntheticXbox:true,keyboardOrPointerInputInjected:false,initialFixture:'outside family porch kit on Chester street frame; zero Local Set receipts, no bedroom replay',noSeedReceipts:true,noDebugTicks:true,noPositionTimeWritesAfterInitialFixture:true,singleLiveSessionThroughAllFiveStops:true,firstReloadAfterPayout:true,actualContinuousWalk:true,pinsReadOnly:true,cueRetriesNoPay:true,storyAudioNotPlayed:true,completed:Object.keys(finalReceipts),earnedReceipts:finalReceipts,walked,trafficProof,actualCourtGates:gatePose,visibleSecondSpinCues:cues,visibleCourthouseCues:finalCues,walletBefore:wallet,walletAfter:repeat.profile.cash,repBefore:rep,repAfter:repeat.profile.reputation,clockBefore:{day:before.world.day,hour:before.world.hour},clockAfter:{day:repeat.world.day,hour:repeat.world.hour},earned86Once:true,earned7RepOnce:true,ordinarySaveUntouched:true,personalGarageUnchanged:true,storyUnchanged:true,notPhysicalDeviceCertification:true,notSurveyedRoadSafetyCertification:true};
 await writeFile(out+'/chester-complete-local-set.json',JSON.stringify(receipt,null,2));
 console.log('PASS COMPLETE CHESTER LOCAL SET '+JSON.stringify({distance:walked.reduce((n,p)=>n+p.distance,0),waypoints:walked.length,completed:receipt.completed,cash:receipt.walletAfter,rep:receipt.repAfter,clockAfter:receipt.clockAfter,earnedReceipts:receipt.earnedReceipts}));
}finally{await browser.close();}
