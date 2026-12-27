/** Actual packaged camera proof: two independent disposable fixtures from
 * verified #1289 audit. Normal Xbox pickup, relay and right-stick orbit.
 * No debug position/clock writes, geometry hiding, or save changes after seed.
 */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {CHESTER_CAREER_STAGES,chesterCareerPoint} from '../src/world/chester-career-route.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qa='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-not-for-camera-audit';
const [kit,spin,court]=CHESTER_CAREER_STAGES,sceneId='scene-neighborhood';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const reports=[];let page;
try{
 for(const stage of ['porch','court']){
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Camera Audit QA'}),backgroundId:'graft',careerId:'producer',now:10});
  let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
  save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
  save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};save.world.day=2;save.world.hour=16;
  save.world.chesterCareerRoute={receipts:stage==='court'?{
    [kit.id]:{id:kit.id,type:kit.type,count:1,seconds:0,cash:0,rep:0,at:30},
    [spin.id]:{id:spin.id,type:spin.type,count:3,seconds:4.38,cash:0,rep:0,at:31}
  }:{}};
  const spot=stage==='porch'?chesterCareerPoint(kit.site,sceneId):{x:49.57,z:32.65};
  save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:spot.x,z:spot.z,y:stage==='porch'?.12:.08,heading:0},vehicle:null,seatId:null});
  const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
  const ctx=await browser.newContext({viewport:{width:970,height:690},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qa,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  await ctx.addInitScript(()=>{const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox camera-only audit',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__camPad=pad;window.__TGG_GEO__=true;});
  const report={stage,seededPriorReceipts:stage==='court'?2:0,initial:spot,frames:[],walks:[],errors:[],external:[]};reports.push(report);
  await ctx.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();report.external.push(req.origin);return route.abort();});
  page=await ctx.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.setDefaultTimeout(95000);
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  const settle=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=22?resolve():requestAnimationFrame(f);requestAnimationFrame(f);}));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok)&&document.body.classList.contains('w-controller'));
  const before=await read(),initial=await pose();
  assert.ok(Math.hypot(initial.player.x-spot.x,initial.player.z-spot.z)<.25);
  function invariant(state){assert.equal(state.profile.cash,before.profile.cash);assert.equal(state.profile.reputation,before.profile.reputation);assert.deepEqual(state.progress,before.progress);
   for(const k of ['garage','entry','story'])assert.deepEqual(state.world[k],before.world[k],k);
   for(const [id,receipt] of Object.entries(before.world.chesterCareerRoute.receipts))assert.deepEqual(state.world.chesterCareerRoute.receipts[id],receipt);}
  async function capture(label,{guard=null,expectClearOrbit=false}={}){
   await settle();
   const state=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session,pose=s.debugPose(),picks=[];for(const y of [.25,.4,.5,.6,.75])for(const x of [.25,.4,.5,.6,.75])picks.push({x,y,hits:s.debugPick({x,y})});
     return {pose,bodyVisible:s.debugState.bodyVisible,prompt:document.querySelector('.w-prompt-label')?.textContent??'',picks,receipt:window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts};});
   state.label=label;report.frames.push(state);
   await page.screenshot({path:out+'/'+label+'.jpg',type:'jpeg',quality:86});
   assert.equal(state.bodyVisible,true,'Actual renderer body is hidden: '+label);
   const center=state.picks.find(p=>p.x===.5&&p.y===.5).hits[0];
   assert.ok(center?.trail?.includes('player-identity'),'Actual camera centre does not see player: '+JSON.stringify({label,center,pose:state.pose}));
   if(guard)assert.equal(state.pose.framing.collision.localGuard?.site,guard,JSON.stringify(state.pose));
   if(expectClearOrbit){assert.equal(state.pose.framing.collision.localGuard?.site,undefined);assert.ok(state.pose.framing.collision.boom>=6.3);}
   if(guard==='chester-court-scoreboard')assert.equal(state.picks.filter(p=>p.hits[0]?.name==='chester-court-scoreboard'&&p.hits.slice(1).some(h=>h.trail?.includes('player-identity'))).length,0,'Opaque board still hides the player on sampled rays');
   console.log('CAMERA FRAME '+JSON.stringify({label,pose:state.pose,body:state.bodyVisible,center}));
   return state;
  }
  async function press(pred){
   await page.evaluate(()=>Object.assign(window.__camPad.buttons[0],{pressed:true,value:1,touched:true}));
   try{await page.waitForFunction(pred,undefined,{timeout:15000});}
   finally{await page.evaluate(()=>Object.assign(window.__camPad.buttons[0],{pressed:false,value:0,touched:false}));}
   await page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=3?resolve():requestAnimationFrame(f);requestAnimationFrame(f);}));
  }
  let state;
  if(stage==='porch'){
   await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Pick up local set kit'));
   await capture('porch-before-pickup',{guard:'outer-porch'});
   await press(()=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts['collect-kit']);
   state=await capture('porch-after-pickup',{guard:'outer-porch'});
   assert.equal(state.receipt['collect-kit'].count,1);
  }else{
   await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Start Park court footwork run'));
   await capture('court-before-start',{expectClearOrbit:true});
   await press(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
   for(const mark of court.gates.map(point=>chesterCareerPoint({...court.site,point},sceneId))){
    const walked=await page.evaluate(async({x,z})=>{const s=window.__TGG_WORLD__.session,pad=window.__camPad,t=performance.now();let prev=s.debugPose().player,distance=0,maxY=prev.y;
     try{for(;;){const cur=s.debugPose().player,dx=x-cur.x,dz=z-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;maxY=Math.max(maxY,cur.y);if(range<.35)return {cur,distance,maxY};if(performance.now()-t>95000)throw Error('normal foot path blocked '+JSON.stringify({cur,x,z}));
      const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
      pad.axes[0]=Math.abs(error)>.055?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;pad.axes[1]=Math.abs(error)<.075?-Math.min(.75,Math.max(.33,range*.55)):0;await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}},mark);
    assert.ok(walked.maxY<.35);report.walks.push(walked);
   }
   await page.waitForFunction(()=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts['court-relay']);
   state=await capture('court-after-relay',{guard:'chester-court-scoreboard'});assert.equal(state.receipt['court-relay'].count,3);assert.ok(state.pose.framing.collision.boom>1.9&&state.pose.framing.collision.boom<6.4);
  }
  const original=state.pose.player;
  // Right-stick orbit only; actual pose and state must stay fixed.
  for(const direction of [1,-1]){
   await page.evaluate(async direction=>{const s=window.__TGG_WORLD__.session,pad=window.__camPad,t=performance.now(),from=s.debugPose().player.orbitYaw;pad.axes[2]=direction*.85;
    try{while(Math.abs(s.debugPose().player.orbitYaw-from)<1.4){if(performance.now()-t>25000)throw Error('normal right stick did not orbit');await new Promise(requestAnimationFrame);}}finally{pad.axes[2]=0;}},direction);
   const label=stage+(direction===1?'-orbit-left':'-orbit-reset');
   const alt=await capture(label,stage==='porch'?{guard:'outer-porch'}:direction===1?{expectClearOrbit:true}:{guard:'chester-court-scoreboard'});
   assert.ok(Math.hypot(alt.pose.player.x-original.x,alt.pose.player.z-original.z)<.12);
  }
  const final=await read();invariant(final);
  report.ordinarySaveUntouched=await page.evaluate(k=>localStorage.getItem(k)=== 'ordinary-save-not-for-camera-audit',SAVE_KEY);assert.equal(report.ordinarySaveUntouched,true);
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  report.receipt=final.world.chesterCareerRoute.receipts;report.normalInput=true;await ctx.close();
 }
 await writeFile(out+'/receipt.json',JSON.stringify({actualBrowser:true,fixturesOnly:true,noPositionOrClockWritesAfterInitialFixture:true,noGeometryHiding:true,reports},null,2));
 console.log('PASS Local Set camera localized normal Xbox porch pickup, court relay, same-pose orbits');
}catch(e){
 if(page)await page.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:85}).catch(()=>{});
 await writeFile(out+'/failure.json',JSON.stringify({error:String(e),reports},null,2));throw e;
}finally{await browser.close();}
