/** One original Kicks sneaker plaque, actual matched front and existing service/cancel/Continue. No purchase or wardrobe change. */
import assert from 'node:assert/strict';
import { mkdir,writeFile,readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
const [entry,out,phase,mode]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-kicks-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Kicks QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=12;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

const sceneId='scene-neighborhood',frontage={x:mode==='view'?823:803,z:mode==='view'?24.5:27.5},marker={x:823,z:22.65};
const path=[frontage,{x:803,z:28.2},{x:813,z:28.2},{x:823,z:28.2},marker];
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'wave-fade',sneakers:'original'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;save.profile={...save.profile,cash:save.profile.cash-24};
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.082,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Original dimensional sneaker plaque; existing exterior Kicks boutique and canceled free style preview, no purchase or wardrobe change',seeded:['Moving Day','five earlier Local Set receipts and reward','earlier documented Wave fade service and virtual $24 payment (not replayed)','barber public frontage pose only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Kicks QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__kicksPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__kicksPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__kicksPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__kicksPad.buttons[index];let timer;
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
     const session=window.__TGG_WORLD__.session,pad=window.__kicksPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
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
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }




 const prompt=copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy);
 const shop='dialog.streetball-boutique[open]',studio='.w-avatar-studio.is-live-wardrobe[aria-modal="true"]';
 function near(p,q,tolerance=.35){return Math.hypot(p.x-q.x,p.z-q.z)<tolerance;}
 async function identity(){
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity.status==='licensed');
  return page.evaluate(()=>({identity:window.__TGG_WORLD__.session.playerIdentity,body:window.__TGG_WORLD__.session.playerBody,sculpt:window.__TGG_WORLD__.session.debugAvatarBodySculpt(),character:window.__TGG_WORLD__.session.characterPath()}));
 }
 function invariant(state,base,changed){
  const avatar=structuredClone(base.profile.avatar);if(changed)avatar.drip.sneakers='808-ember';
  assert.deepEqual(state.profile.avatar,avatar,'only authored sneaker ID changes');
  assert.deepEqual(state.profile,{...base.profile,avatar});
  assert.deepEqual(state.progress,base.progress);
  for(const k of ['garage','entry','story','chesterCareerRoute','streetball','streetballMerch'])assert.deepEqual(state.world[k],base.world[k],k);
  assert.equal(state.world.streetball?.rep??0,0);
 }
 async function openShop(){
  await prompt('808 Kicks');await press(2,()=>!!document.querySelector('dialog.streetball-boutique[open]'));
  await page.getByRole('dialog',{name:'TGG Boutique'}).waitFor();
  const actual=await page.locator(shop).evaluate(el=>({text:el.innerText,drops:[...el.querySelectorAll('[data-drop-id]')].map(card=>({id:card.dataset.dropId,text:card.innerText,buttons:card.querySelectorAll('button').length}))}));
  assert.match(actual.text,/Nothing is bought/);assert.match(actual.text,/Court rep 0.*Label clout 0/);
  assert.equal(actual.drops.length,6);assert.ok(actual.drops.every(d=>/Locked/.test(d.text)&&d.buttons===0));
  assert.deepEqual(actual.drops.map(d=>d.id),['chester-court-lows','west-end-crew-jacket','eighty-eight-ones','tgg-headliner-jacket','neon-highway-bomber','zero-gravity-high-tops']);
  report.lockedDrops=actual.drops;
 }
 async function openStudio(){
   await target('^Open style booth$',shop);
   await press(0,()=>!!document.querySelector('.w-avatar-studio.is-live-wardrobe[aria-modal="true"]'));
   await page.getByRole('dialog',{name:'Wardrobe / Outfits'}).waitFor();
   await page.waitForFunction(()=>document.querySelector('.is-live-wardrobe .w-studio-status')?.textContent.includes('Casual Man · CC0'));
   assert.equal(await page.locator(studio+' [data-drip-slot="sneakers"][data-drip-id="original"]').getAttribute('aria-pressed'),'true');
 }
 async function chooseSneakers(){
   await target('^TGG 808 Ember$',studio);
   await press(0,()=>document.querySelector('.is-live-wardrobe [data-drip-slot="sneakers"][data-drip-id="808-ember"]')?.getAttribute('aria-pressed')==='true');
   await page.waitForFunction(()=>document.querySelector('.is-live-wardrobe .w-studio-status')?.textContent.includes('Casual Man · CC0'));
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),beforePose=(await pose()).player;assert.ok(near(beforePose,frontage));assert.equal(before.profile.cash,1412);assert.equal(before.profile.reputation,13);assert.equal(before.profile.avatar.drip.hair,'wave-fade');assert.equal(before.profile.avatar.drip.sneakers,'original');assert.equal(before.world.streetball?.rep??0,0);assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,5);
 if(mode==='view'){
  await identity();
  await page.waitForFunction(()=>{const s=window.__TGG_WORLD__.session,q=s.debugRenderAudit({frameEvidence:true});return q.quality.profile==='mobile-low'&&q.quality.qualityStep===5&&q.player.speed===0&&s.debugNpcs().some(n=>/Tasha Barber/i.test(n.name));},null,{timeout:120000});
  const sample=()=>page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session,q=s.debugRenderAudit({frameEvidence:true}),bypass=s.debugChesterCity().bypass,state=s.debugState;
    const npc=s.debugNpcs().filter(n=>Math.hypot(n.x-q.player.x,n.z-q.player.z)<25).sort((a,b)=>a.id.localeCompare(b.id));
    return {q,npc,bypass,timeOfDay:state.timeOfDay,weather:state.weather.id,hour:state.hour,
      bypassBehindCamera:!!bypass&&bypass.cars.every(c=>c.z>q.camera.position[2]+1.0),meetInactive:!bypass?.meet?.active};
  });
  const normalizedCamera=c=>({...c,position:c.position.map(x=>Math.round(x*1e8)/1e8),quaternion:c.quaternion.map(x=>Math.round(x*1e8)/1e8)});
  const stateKey=r=>JSON.stringify({camera:normalizedCamera(r.q.camera),quality:r.q.quality,npc:r.npc,phase:r.bypass.phase,carIds:r.bypass.cars.map(c=>c.id),bypassBehindCamera:r.bypassBehindCamera,meetInactive:r.meetInactive,timeOfDay:r.timeOfDay,weather:r.weather,bodyRole:r.q.player.bodyRole});
  const stableKey=r=>JSON.stringify([stateKey(r),r.q.calls,r.q.triangles]);
  const raw=[],captures=[];let serial=-1;
  for(let n=0;n<12;n++){
   await page.waitForFunction(last=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}).serial>last,serial,{timeout:30000});
   const a=await sample();serial=a.q.serial;
   assert.ok(a.npc.some(n=>/Tasha Barber/i.test(n.name))&&a.bypassBehindCamera&&a.meetInactive,'actual nearby authored actor state, real bypass traffic behind camera, meet inactive');
   const file=phase+'-front-'+n+'.jpg',jpeg=await page.screenshot({path:out+'/'+file,type:'jpeg',quality:90}),b=await sample();
   const accepted=b.q.serial>a.q.serial&&stableKey(a)===stableKey(b);const row={file,hash:createHash('sha256').update(jpeg).digest('hex'),a,b,accepted};
   raw.push(row);if(accepted)captures.push(row);
   await page.waitForTimeout(250);
  }
  const evidence={phase,raw,captures,errors,external};
  await writeFile(out+'/'+phase+'-front-frames.json',JSON.stringify(evidence,null,2));
  assert.ok(captures.length>=2,'distinct completed stable screenshots');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  if(phase==='after'){
   const original=JSON.parse(await readFile(out+'/before-front-frames.json','utf8'));
   const group=e=>{const m=new Map();for(const c of e.captures){const r=c.a,k=stateKey(r),set=m.get(k)||new Set();set.add(r.q.calls+':'+r.q.triangles);m.set(k,set);}return m;};
   const a=group(original),b=group(evidence),matched=[];
   for(const [k,states] of a){
    if(!b.has(k))continue;
    const expected=[...states].map(v=>{const [c,t]=v.split(':').map(Number);return (c+1)+':'+(t+100);}).sort();
    assert.deepEqual([...b.get(k)].sort(),expected,'actual same actor, camera, traffic and quality exactly +1 draw/+100 triangles');
    matched.push({state:JSON.parse(k),before:[...states],after:[...b.get(k)]});
   }
   assert.ok(matched.length>=1,'matched actual service actor and real traffic state not inferred from totals');
   await writeFile(out+'/matched-render.json',JSON.stringify({matched,budget:{calls:1,triangles:160}},null,2));console.log('KICKS MATCHED RENDER '+JSON.stringify(matched));
  }
 }else{
 report.ground=await page.evaluate(path=>{
   const session=window.__TGG_WORLD__.session,colliders=session.debugColliders,samples=[],blocked=[];
   for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.2);
    for(let j=0;j<=n;j++){const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,g=session.debugGroundAt(x,z);
      samples.push({x,z,ground:g});
      const solids=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+.39>c.minX&&x-.39<c.maxX&&z+.39>c.minZ&&z-.39<c.maxZ);
      if(solids.length)blocked.push({x,z,tags:solids.map(c=>c.tag)});
    }
   }
   return {path,samples,blocked};
 },path);
 assert.ok(report.ground.samples.every(s=>Number.isFinite(s.ground?.top)&&s.ground.top>=.081&&s.ground.top<=.082));
 assert.deepEqual(report.ground.blocked,[]);
 report.beforeIdentity=await identity();assert.ok(report.beforeIdentity.character.isAuthored);
 for(let i=1;i<path.length;i++)await walk('outside-to-kicks-'+i,path[i].x,path[i].z,.24,true,path);
 const servicePose=(await pose()).player;assert.ok(near(servicePose,marker));
 await page.screenshot({path:out+'/'+phase+'-kicks-arrival.png'});
 await openShop();await page.screenshot({path:out+'/'+phase+'-locked-drops.png'});
 await target('^Close$',shop);await press(0,()=>!document.querySelector('dialog.streetball-boutique[open]'));
 invariant(await read(),before,false);report.closeUnchanged=true;
 await openShop();await openStudio();await page.screenshot({path:out+'/'+phase+'-original-sneakers.png'});
 await chooseSneakers();
 await target('^Cancel$',studio);await press(0,()=>!document.querySelector('.w-avatar-studio.is-live-wardrobe[aria-modal="true"]'));
 invariant(await read(),before,false);report.cancelUnchanged=true;
 const after=await read();invariant(after,before,false);const afterPose=(await pose()).player;assert.ok(near(afterPose,servicePose));
 for(let i=path.length-2;i>=0;i--)await walk('kicks-to-public-frontage-'+i,path[i].x,path[i].z,.24,true,path);
 const returned=(await pose()).player;assert.ok(near(returned,frontage));
 await page.screenshot({path:out+'/'+phase+'-returned.png'});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=(await pose()).player;assert.ok(near(restored,returned,.40),JSON.stringify({returned,restored}));
 invariant(await read(),before,false);report.restoredIdentity=await identity();assert.equal(report.restoredIdentity.body,report.beforeIdentity.body);assert.ok(report.restoredIdentity.character.isAuthored);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 Object.assign(report,{phase,beforeCash:before.profile.cash,afterCash:after.profile.cash,beforeSneakers:before.profile.avatar.drip.sneakers,afterSneakers:after.profile.avatar.drip.sneakers,preservedHair:after.profile.avatar.drip.hair,courtRep:0,beforePose,servicePose,afterPose,returned,restored,continued:true,ordinarySaveUntouched:true,walked,distance:walked.reduce((sum,w)=>sum+w.distance,0),controllerFocus:trail,errors,external});
 await writeFile(out+'/'+phase+'-route-receipt.json',JSON.stringify(report,null,2));console.log('PASS unchanged Chester Kicks cancel route '+JSON.stringify({distance:report.distance,afterCash:report.afterCash,beforeSneakers:report.beforeSneakers,afterSneakers:report.afterSneakers,continued:true}));
 }
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/'+phase+'-'+mode+'-failure.png'}).catch(()=>{});await writeFile(out+'/'+phase+'-'+mode+'-failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
