/** Actual Local Set to authored Courthouse Flash Cypher seam, disposable prior earned-receipt fixture only. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_COURTHOUSE_CYPHER } from '../src/world/chester-crew.js';
import { CHESTER_CAREER_STAGES,chesterCareerPoint } from '../src/world/chester-career-route.js';
import { readCypherBattleCareer,cypherElo,CYPHER_OPPONENT } from '../src/act2-cypher-battle-state.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-courthouse-cypher';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Courthouse Cypher QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

const sceneId='scene-neighborhood',start=chesterCareerPoint(CHESTER_CAREER_STAGES.find(s=>s.id==='square-show').site,sceneId),marker=CHESTER_COURTHOUSE_CYPHER;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:0,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Authored optional Courthouse Flash Cypher, not a new story chapter',fixture:['Moving Day','earned Local Set receipts and reward, explicitly seeded for this isolated seam','courthouse soundcheck endpoint'],soundOff:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox courthouse cypher QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__courtCypherPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__courtCypherPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__courtCypherPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__courtCypherPad.buttons[index];let timer;
    const previous=document.activeElement;
    const release=()=>Object.assign(button,{pressed:false,value:0,touched:false});
    const cleanup=()=>{release();clearTimeout(timer);document.removeEventListener('focusin',next,true);};
    const next=e=>{if(e.target!==previous){cleanup();resolve((e.target.getAttribute('aria-label')||e.target.textContent||'').trim().slice(0,160));}};
    document.addEventListener('focusin',next,true);
    timer=setTimeout(()=>{cleanup();reject(Error('Normal D-pad edge did not move focus'));},15000);
    Object.assign(button,{pressed:true,value:1,touched:true});
   }),index);}catch(error){console.log('FOCUS STALL '+JSON.stringify({copy,scope,direction:index===13?'down':'up'}));await page.screenshot({path:out+'/focus-stall.jpg',type:'jpeg',quality:65});throw error;}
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
     const session=window.__TGG_WORLD__.session,pad=window.__courtCypherPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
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



 const scope='.act2-cypher-duel',panel=page.getByRole('dialog',{name:'Courthouse Flash Cypher 1v1'});
 const battle=async()=>readCypherBattleCareer(await read());
 const near=(a,b,t=.4)=>Math.hypot(a.x-b.x,a.z-b.z)<t;
 function invariant(state,base){
  assert.equal(state.profile.cash,base.profile.cash);assert.equal(state.profile.reputation,base.profile.reputation);
  assert.deepEqual(state.progress,base.progress);
  for(const k of ['garage','entry','story','chesterCareerRoute'])assert.deepEqual(state.world[k],base.world[k],k);
 }
 async function open(){
  await page.waitForFunction(()=>/flash cypher/i.test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''));
  await press(2,()=>!!document.querySelector('.act2-cypher-duel'));
  await panel.waitFor({state:'visible'});
  await target('^0 REP$',scope); // default zero stake is already selected
  // Release was observed before starting; never select any paid REP stake.
  assert.equal(await panel.getByRole('button',{name:'0 REP',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await panel.getByRole('button',{name:'Beat: off',exact:true}).isVisible(),true);
  await target('^Lock REP and start$',scope);
  await press(0,()=>/^Round 1\/3/.test(document.querySelector('.act2-cypher-duel .cypher-phase')?.textContent??''));
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),prior=await battle(),at=(await pose()).player;
 assert.ok(near(at,start));assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,5);
 assert.equal(prior.plays,0);assert.equal(prior.last,null);
 await walk('soundcheck-to-cypher',marker.x,marker.z,.32,true);
 const arrived=(await pose()).player;assert.ok(near(arrived,marker));invariant(await read(),before);
 await page.screenshot({path:out+'/courthouse-arrival.png'});
 await open();
 // Cancel an actually started match (opponent turn visible); no receipt or cash/REP.
 await press(1,()=>!!Array.from(document.querySelectorAll('.act2-cypher-duel button')).find(b=>b.textContent==='Leave without saving'));
 await target('^Leave without saving$',scope);await press(0,()=>!document.querySelector('.act2-cypher-duel'));
 invariant(await read(),before);assert.deepEqual(await battle(),prior);report.cancelledUnfinished=true;
 await open();
 const accepted=[];
 // Card input is exclusively synthetic controller D-pad and A. Use real visible
 // phase and beat indicators, never call a battle or clock mutation API.
 async function playBar(round,bar){
   const phasePrefix='Round '+round+'/3 · YOUR TURN · Bar '+bar+'/8';
   const start=Date.now();
   await page.waitForFunction(prefix=>document.querySelector('.act2-cypher-duel .cypher-phase')?.textContent?.startsWith(prefix)&&!!document.querySelector('.act2-cypher-duel .cypher-cards button:enabled'),phasePrefix,{timeout:95000});
   const r=await page.evaluate(async prefix=>{
     const pad=window.__courtCypherPad,now=performance.now(),root=document.querySelector('.act2-cypher-duel');
     const phase=()=>root.querySelector('.cypher-phase')?.textContent??'';
     const usable=()=>Array.from(root.querySelectorAll('.cypher-cards button:enabled'));
     const next=()=>new Promise(requestAnimationFrame);
     const release=index=>Object.assign(pad.buttons[index],{pressed:false,value:0,touched:false});
     const hold=index=>Object.assign(pad.buttons[index],{pressed:true,value:1,touched:true});
     try{
      // Existing UI normally focuses the first card on every new bar.
      // If not, move through visible UI with normal D-pad until a real card is focused.
      for(let steps=0;!usable().includes(document.activeElement)&&steps<12;steps++){
       const previous=document.activeElement;
       hold(13);let deadline=performance.now()+450;
       while(document.activeElement===previous&&phase().startsWith(prefix)&&performance.now()<deadline)await next();
       release(13);
       let up=performance.now()+135;while(performance.now()<up&&phase().startsWith(prefix))await next();
      }
      const card=document.activeElement;
      if(!usable().includes(card)||!phase().startsWith(prefix))throw Error('Normal card focus missed bar '+prefix);
      const id=card.dataset.cardId,line=card.querySelector('.cypher-card-text')?.textContent?.replace(/^\d+\.\s*/, '');
      // Observe actual live beat; if its brief visual window passed during focus,
      // submit the still-open actual bar rather than fabricate perfect timing.
      const waitFrom=performance.now();
      while(phase().startsWith(prefix)&&!root.querySelector('.cypher-beat[data-live="true"]')&&performance.now()-waitFrom<1250)await next();
      if(!phase().startsWith(prefix)||!usable().includes(card))throw Error('Card window ended '+prefix);
      const live=!!root.querySelector('.cypher-beat[data-live="true"]');
      hold(0);let deadline=performance.now()+1800;
      while(phase().startsWith(prefix)&&!card.disabled&&performance.now()<deadline)await next();
      release(0);
      const roundFinished=prefix.endsWith('Bar 8/8')&&!!root.querySelector('.cypher-flow h3');
      const submitted=card.disabled||roundFinished;
      if(!submitted)throw Error('Controller A did not submit card '+prefix);
      // Render resulting Jordan line or round result; do not log verse text.
      const visible=roundFinished||Boolean(line&&root.querySelector('.cypher-player:not([hidden])')?.textContent?.includes(line));
      if(!visible)throw Error('No actual card response rendered '+prefix);
      return {id,liveCueObserved:live,actualResponse:visible,elapsedMs:performance.now()-now};
     }finally{release(13);release(0);}
   },phasePrefix);
   accepted.push({round,bar,...r});console.log('CARD '+JSON.stringify({round,bar,id:r.id,live:r.liveCueObserved,elapsed:r.elapsedMs}));
   await neutral();
 }
 for(let round=1;round<=3;round++){
  for(let bar=1;bar<=8;bar++){
   await playBar(round,bar);
   if(round===1&&bar===1)await page.screenshot({path:out+'/first-card.png'});
  }
  if(round<3){
   await panel.getByRole('button',{name:'Next round',exact:true}).waitFor();
   invariant(await read(),before);assert.deepEqual(await battle(),prior);
   await page.screenshot({path:out+'/round-'+round+'.png'});
   await target('^Next round$',scope);await press(0,r=>document.querySelector('.act2-cypher-duel .cypher-phase')?.textContent?.startsWith('Round '+r+'/3'),round+1);
  }
 }
 await page.waitForFunction(()=>document.querySelector('.act2-cypher-duel .cypher-flow')?.textContent?.includes('Saved · +0 REP'));
 assert.equal(await panel.locator('.cypher-result li').count(),3);
 const rows=await panel.locator('.cypher-result li').allTextContents();
 const settled=await battle(),final=await read();
 assert.equal(accepted.length,24);assert.equal(settled.plays,prior.plays+1);assert.ok(['win','loss','draw'].includes(settled.last?.verdict));
 assert.equal(settled.last.stake,0);assert.equal(settled.last.repDelta,0);
 assert.equal(settled.last.wins+settled.last.losses+settled.last.draws,3);
 assert.equal(settled.rating,cypherElo(prior.rating,CYPHER_OPPONENT.rating,settled.last.verdict));
 for(const [name,verdict] of [['wins','win'],['losses','loss'],['draws','draw']])assert.equal(settled[name],prior[name]+Number(settled.last.verdict===verdict));
 invariant(final,before);
 report.cards=accepted;report.result={prior,settled,roundScores:rows};
 await page.screenshot({path:out+'/actual-match-result.png'});
 await target('^Leave 1v1$',scope);await press(0,()=>!document.querySelector('.act2-cypher-duel'));
 assert.deepEqual(await battle(),settled);invariant(await read(),before);
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 assert.ok(near((await pose()).player,arrived,.45));assert.deepEqual(await battle(),settled);
 invariant(await read(),before);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 report.continuePreserved=true;report.ordinarySaveUntouched=true;report.walks=walked;report.errors=errors;report.external=external;
 await page.screenshot({path:out+'/continued.png'});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));
 console.log('PASS full three-round Courthouse Flash Cypher '+JSON.stringify({walk:walked[0].distance,cards:accepted.length,live:accepted.filter(c=>c.liveCueObserved).length,verdict:settled.last.verdict,rating:settled.rating,repDelta:settled.last.repDelta,continue:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}