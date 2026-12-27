/** Disposable Chester Local Set continuity; earlier three station receipts are
 * fixture data only. No debug ticks, teleports, position writes or media calls
 * after initial Continue. Read-only renderer geometry guides normal Xbox walk. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_CAREER_STAGES,chesterCareerPoint,chesterCareerView } from '../src/world/chester-career-route.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { planChesterDowntownFinish } from '../src/world/game/chester-downtown-finish.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-local-set-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Local Set QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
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
const start=chesterCareerPoint(board.site,sceneId),clip=chesterCareerPoint({...board.site,point:board.gates[0]},sceneId),end=chesterCareerPoint(show.site,sceneId);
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
 async function walk(id,x,z,radius=.35){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let distance=0,prev=session.debugPose().player;
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>.09?Math.max(-.9,Math.min(.9,-error*1.55)):0;
       pad.axes[1]=Math.abs(error)<.12?-Math.min(1,Math.max(.38,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius});walked.push(point);console.log('WALK '+JSON.stringify(point));
 }
 // Read-only collider and authored road graph: a small 1m grid plan favors
 // public road-edge verges and mapped crossing landings, never hidden moves.
 function planWalk(start,goal,colliders){
   const roads=planChesterDowntown(),crossings=planChesterDowntownFinish({roads,colliders}).flatMap(s=>s.crossings);
   const bounds={x0:Math.floor(Math.min(start.x,goal.x)-24),x1:Math.ceil(Math.max(start.x,goal.x)+24),z0:Math.floor(Math.min(start.z,goal.z)-22),z1:Math.ceil(Math.max(start.z,goal.z)+22)};
   const close=colliders.filter(c=>c.maxX>=bounds.x0&&c.minX<=bounds.x1&&c.maxZ>=bounds.z0&&c.minZ<=bounds.z1).filter(c=>(c.top??c.maxY??3)>.24);
   const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
   const blocked=p=>p.x<bounds.x0||p.x>bounds.x1||p.z<bounds.z0||p.z>bounds.z1||close.some(c=>p.x>c.minX-.65&&p.x<c.maxX+.65&&p.z>c.minZ-.65&&p.z<c.maxZ+.65);
   const roadEdge=p=>Math.min(...roads.map(r=>{const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z,t=Math.max(0,Math.min(1,((p.x-r.from.x)*dx+(p.z-r.from.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-r.from.x-t*dx,p.z-r.from.z-t*dz)-r.width/2;}));
   const marked=p=>crossings.some(c=>Math.abs((p.x-c.center.x)*c.d.x+(p.z-c.center.z)*c.d.z)<1.65&&Math.abs((p.x-c.center.x)*c.n.x+(p.z-c.center.z)*c.n.z)<c.half+1.8);
   const cost=p=>{const e=roadEdge(p);return e<0?(marked(p)?1.5:9):1+Math.min(4,Math.abs(e-1.5)*.22);};
   const nearGrid=p=>{let nearest=null;for(let x=Math.floor(p.x)-2;x<=Math.ceil(p.x)+2;x++)for(let z=Math.floor(p.z)-2;z<=Math.ceil(p.z)+2;z++){const n={x,z};if(!blocked(n)&&(!nearest||dist(n,p)<dist(nearest,p)))nearest=n;}return nearest;};
   const from=nearGrid(start),to=nearGrid(goal);assert.ok(from&&to,'grounded route endpoints');
   const key=p=>p.x+','+p.z, grid=new Map(), open=[{...from,g:0,f:dist(from,to)}], closed=new Set();
   grid.set(key(from),open[0]);let found=null;
   while(open.length){
     open.sort((a,b)=>b.f-a.f);const n=open.pop(),nk=key(n);if(closed.has(nk))continue;closed.add(nk);
     if(nk===key(to)){found=n;break;}
     for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
       if(!dx&&!dz)continue;const p={x:n.x+dx,z:n.z+dz};const k=key(p);
       if(closed.has(k)||blocked(p)||(dx&&dz&&(blocked({x:n.x+dx,z:n.z})||blocked({x:n.x,z:n.z+dz}))))continue;
       const g=n.g+Math.hypot(dx,dz)*cost(p);if(grid.has(k)&&grid.get(k).g<=g)continue;
       const entry={...p,g,f:g+dist(p,to),prev:n};grid.set(k,entry);open.push(entry);
     }
   }
   assert.ok(found,'actual collider-free Chester public route');
   const raw=[];for(let n=found;n;n=n.prev)raw.push({x:n.x,z:n.z});raw.reverse();
   const nodes=[start,...raw,goal];
   // Compress locally only, keeping original safe grid corners when changing
   // direction and checking every interpolated half-meter against colliders.
   const path=[start],clear=(a,b)=>{const d=dist(a,b);if(d>7)return false;for(let n=.5;n<d;n+=.5){const p={x:a.x+(b.x-a.x)*n/d,z:a.z+(b.z-a.z)*n/d};if(blocked(p)||cost(p)>8)return false;}return true;};
   let i=0;while(i<nodes.length-1){let next=i+1;while(next+1<nodes.length&&clear(nodes[i],nodes[next+1]))next++;path.push(nodes[next]);i=next;}
   return {path:path.slice(1),gridSteps:raw.length,roadCrossings:raw.filter(p=>roadEdge(p)<0).length,markedCrossings:raw.filter(p=>roadEdge(p)<0&&marked(p)).length};
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),wallet=before.profile.cash,rep=before.profile.reputation,garage=JSON.stringify(before.world.garage),prior=structuredClone(before.world.chesterCareerRoute.receipts);
 assert.equal(await card.getAttribute('data-stage'),board.id);
 await pin(board.id);
 assert.deepEqual((await read()).world.chesterCareerRoute.receipts,prior);assert.equal((await read()).profile.cash,wallet);
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 // Cancel an incomplete notice by ordinary reload before securing the clip.
 // Earlier committed receipts carry over; this live timer does not.
 assert.deepEqual((await read()).world.chesterCareerRoute.receipts,prior);
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 await card.waitFor();assert.equal(await card.getAttribute('data-stage'),board.id);assert.equal(await card.getAttribute('data-active'),'no');
 assert.deepEqual((await read()).world.chesterCareerRoute.receipts,prior);assert.equal((await read()).profile.cash,wallet);
 await pin(board.id);await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 await walk('Saluda cable mark',clip.x,clip.z,.4);
 await card.getByRole('button',{name:'Secure last cable clip',exact:true}).waitFor();assert.equal(await card.getByRole('button',{name:'Secure last cable clip',exact:true}).isEnabled(),true);
 assert.equal((await read()).world.chesterCareerRoute.receipts[board.id],undefined);
 await press(0,id=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts[id],board.id);
 const boardDone=await read();assert.equal(boardDone.world.chesterCareerRoute.receipts[board.id].count,2);assert.equal(boardDone.profile.cash,wallet);assert.equal(boardDone.profile.reputation,rep);
 await page.screenshot({path:out+'/saluda-completed.jpg',type:'jpeg',quality:65});
 await pin(show.id);
 assert.equal((await read()).world.chesterCareerRoute.receipts[show.id],undefined);assert.equal((await read()).profile.cash,wallet);
 const startPose=(await pose()).player;
 const colliders=await page.evaluate(()=>window.__TGG_WORLD__.session.debugColliders);
 const route=planWalk(startPose,end,colliders);
 const support=await page.evaluate(points=>points.map(p=>window.__TGG_WORLD__.session.debugGroundAt(p.x,p.z)),route.path);
 assert.ok(support.every(p=>p&&p.top<.6&&p.top>-.3),'every planned waypoint lies on actual grounded street/verge');
 console.log('CHESTER WALK PLAN '+JSON.stringify({route,support}));
 for(const [i,p] of route.path.entries())await walk('downtown-waypoint-'+(i+1),p.x,p.z,i===route.path.length-1 ? .35 : .55);
 const arrived=await pose();assert.equal(arrived.scene,sceneId);assert.equal(arrived.mode,'foot');assert.ok(Math.hypot(arrived.player.x-end.x,arrived.player.z-end.z)<end.radius);
 assert.equal((await read()).world.chesterCareerRoute.receipts[show.id],undefined);assert.equal((await read()).profile.cash,wallet);
 await card.waitFor();assert.equal(await card.getAttribute('data-stage'),show.id);
 // Miss one whole four-cue soundcheck deliberately; no pay or completion.
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 await page.waitForFunction(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='no',null,{timeout:95000});
 assert.equal((await read()).world.chesterCareerRoute.receipts[show.id],undefined);assert.equal((await read()).profile.cash,wallet);
 // The normal renderer emits visible NOW cue windows. Only actual A edges
 // occur within observed windows; no debugTick or direct interaction calls.
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 const cues=await page.evaluate(async()=>{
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
 const final=await read();assert.equal(final.profile.cash,wallet+86);assert.equal(final.profile.reputation,rep+7);
 assert.equal(final.world.chesterCareerRoute.receipts[show.id].count,3);
 assert.ok(cues.filter(c=>c.type==='press').length>=3);assert.equal(JSON.stringify(final.world.garage),garage);
 await page.screenshot({path:out+'/courthouse-show-completed.jpg',type:'jpeg',quality:65});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read();assert.equal(restored.profile.cash,wallet+86);assert.equal(restored.profile.reputation,rep+7);
 assert.deepEqual(restored.world.chesterCareerRoute,final.world.chesterCareerRoute);assert.equal(JSON.stringify(restored.world.garage),garage);
 // Actual second Continue and normal interaction at the old stage cannot pay again.
 await neutral();const p=await pose();assert.equal(p.scene,sceneId);
 await page.evaluate(()=>Object.assign(window.__localSetPad.buttons[0],{pressed:true,value:1,touched:true}));await neutral();
 await page.evaluate(()=>Object.assign(window.__localSetPad.buttons[0],{pressed:false,value:0,touched:false}));await neutral();
 const repeat=await read();assert.equal(repeat.profile.cash,wallet+86);assert.deepEqual(repeat.world.chesterCareerRoute,restored.world.chesterCareerRoute);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,normalSyntheticXbox:true,keyboardOrPointerInputInjected:false,earlierFixture:['collect-kit','second-spin','court-relay'],noDebugTicks:true,interruptedNoticeRestart:true,cueRetryNoPay:true,pinsReadOnly:true,actualContinuousWalk:true,walked,route,visibleCues:cues,walletBefore:wallet,walletAfter:repeat.profile.cash,repBefore:rep,repAfter:repeat.profile.reputation,earned86Once:true,earned7RepOnce:true,ordinarySaveUntouched:true,personalGarageUnchanged:true,storyAudioNotPlayed:true};
 await writeFile(out+'/chester-local-set-continuity.json',JSON.stringify(receipt,null,2));console.log('PASS Chester Local Set '+JSON.stringify(receipt));
}finally{await browser.close();}
