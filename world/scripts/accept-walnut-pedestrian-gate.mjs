/** Real game-only Walnut pedestrian approach gate proof: fixture outside the
 * crossing, normal controller input, naturally changing authored rail phase.
 * Never enter the track while closed. No clock/position writes after Continue. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-game-not-walnut-pedestrian-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Walnut Pedestrian QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=8;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
const start={x:-175.13,z:40.5,y:0,heading:Math.PI};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:start,vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={actualBrowser:true,normalSyntheticXbox:true,fixtureOnlyBeforeContinue:true,noPositionOrClockWritesAfterFixture:true,scope:'Existing west sidewalk gate, not an accessibility or real crossing safety certification.',captures:[]};
let page;
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
   const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Walnut foot gate QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__walnutFootPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[];await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(180000);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok);}catch{return false;}});
 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const before=await read();
 const inspect=()=>page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),rail:window.__TGG_WORLD__.session.debugWalnutRailroad()}));
 const initial=await inspect();
 assert.ok(Math.hypot(initial.pose.player.x-start.x,initial.pose.player.z-start.z)<.03);
 async function capture(id){
   const state=await inspect(),jpg=await page.screenshot({path:out+'/'+id+'.jpg',type:'jpeg',quality:78}),hash=createHash('sha256').update(jpg).digest('hex');
   report.captures.push({id,state,sha256:hash});
   const enc=jpg.toString('base64');for(let i=0;i<enc.length;i+=10000)console.log('WALNUT FOOT FRAME '+id+' '+i+' '+enc.slice(i,i+10000));
 }
 // Start outside. Let the clock advance without walking onto the tracks.
 await page.waitForFunction(()=>{const r=window.__TGG_WORLD__.session.debugWalnutRailroad();return r?.stage==='freight'&&r.down===1&&r.blocked&&r.secondsIntoCycle<37},null,{timeout:200000});
 await capture('lowered-start');
 report.closed=await page.evaluate(async()=>{
   const s=window.__TGG_WORLD__.session,pad=window.__walnutFootPad,start=s.debugWalnutRailroad().elapsedSeconds,wall=performance.now(),samples=[];let minZ=Infinity,maxXDrift=0,distance=0,prev=s.debugPose().player;
   try{for(;;){const p=s.debugPose().player,r=s.debugWalnutRailroad(),target={x:-175.13,z:37.45},dx=target.x-p.x,dz=target.z-p.z,range=Math.hypot(dx,dz);
    distance+=Math.hypot(p.x-prev.x,p.z-prev.z);prev=p;minZ=Math.min(minZ,p.z);maxXDrift=Math.max(maxXDrift,Math.abs(dx));
    samples.push({p,stage:r.stage,blocked:r.blocked,down:r.down,elapsed:r.elapsedSeconds});
    if(!r.blocked||r.down!==1)throw Error('Not a fully lowered gate trial');
    // Stop immediately if the original defect returns, never enter the tracks.
    if(p.z<38.9-.42)throw Error('Pedestrian passed closed gate plane '+JSON.stringify(p));
    if(r.elapsedSeconds-start>=3.5){return {samples,minZ,maxXDrift,distance,simHeld:r.elapsedSeconds-start};}
    if(performance.now()-wall>45000)throw Error('Insufficient normal walking simulation time');
    const angle=Math.atan2(dx,dz)-p.yaw-p.orbitYaw,e=Math.atan2(Math.sin(angle),Math.cos(angle));
    pad.axes[0]=Math.abs(e)>.055?-Math.sign(e)*Math.min(.9,Math.max(.18,Math.abs(e)*1.55)):0;
    pad.axes[1]=Math.abs(e)<.075?-Math.min(.65,Math.max(.33,range*.55)):0;
    await new Promise(requestAnimationFrame);
   }}finally{pad.axes[0]=pad.axes[1]=0;}
 });
 assert.ok(report.closed.distance>.45,'walked up to actual gate, not simply standing');
 assert.ok(report.closed.minZ>=39.50&&report.closed.minZ<39.85,'physical capsule stops south of gate');
 assert.ok(report.closed.samples.every(s=>s.blocked&&s.down===1));
 assert.ok(report.closed.samples.slice(-5).every(s=>Math.abs(s.p.z-report.closed.minZ)<.06),'continues pressing but stays stopped');
 await capture('lowered-stop');
 // Wait where the player actually stopped; the authored crossing opens by
 // its natural clock, and only then allow ordinary walking across the rails.
 await page.waitForFunction(()=>{const r=window.__TGG_WORLD__.session.debugWalnutRailroad();return r?.stage==='open'&&r.down===0&&!r.blocked},null,{timeout:200000});
 await capture('open-released');
 report.open=await page.evaluate(async()=>{
   const s=window.__TGG_WORLD__.session,pad=window.__walnutFootPad,wall=performance.now(),samples=[];let distance=0,prev=s.debugPose().player,railFrames=0,trafficChecks=0;
   try{for(;;){const p=s.debugPose().player,r=s.debugWalnutRailroad(),target={x:-175.13,z:26.0},dx=target.x-p.x,dz=target.z-p.z,range=Math.hypot(dx,dz);
    distance+=Math.hypot(p.x-prev.x,p.z-prev.z);prev=p;samples.push({p,stage:r.stage,blocked:r.blocked,down:r.down,elapsed:r.elapsedSeconds});
    if(r.blocked||r.stage!=='open')throw Error('Open-phase route window ended before traversal');
    if(Math.abs(p.z-33)<2){railFrames++;if(r.units.some(u=>p.x+.42>u.minX&&p.x-.42<u.maxX&&Math.abs(p.z-u.z)<1.11+.42))throw Error('Unexpected freight overlap');}
    const boxes=[...(s.debugState.chesterLaneBodies||[])],bus=s.debugChesterBus?.();if(bus){const hx=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,hz=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-hx,maxX:bus.x+hx,minZ:bus.z-hz,maxZ:bus.z+hz});}
    if(boxes.some(b=>p.x+.42>b.minX&&p.x-.42<b.maxX&&p.z+.42>b.minZ&&p.z-.42<b.maxZ))throw Error('Unexpected live traffic overlap');trafficChecks++;
    if(range<.17)return {samples,distance,railFrames,trafficChecks,end:p};
    if(performance.now()-wall>105000)throw Error('Normal open-phase route blocked '+JSON.stringify(p));
    const angle=Math.atan2(dx,dz)-p.yaw-p.orbitYaw,e=Math.atan2(Math.sin(angle),Math.cos(angle));
    pad.axes[0]=Math.abs(e)>.055?-Math.sign(e)*Math.min(.9,Math.max(.18,Math.abs(e)*1.55)):0;
    pad.axes[1]=Math.abs(e)<.075?-Math.min(.65,Math.max(.33,range*.55)):0;
    await new Promise(requestAnimationFrame);
   }}finally{pad.axes[0]=pad.axes[1]=0;}
 });
 assert.ok(report.open.distance>12&&report.open.railFrames>0&&report.open.end.z<26.2);
 await capture('open-north-side');
 const after=await read();
 for(const k of ['profile','progress'])assert.deepEqual(before[k],after[k]);
 for(const k of ['entry','story','garage','chesterCareerRoute'])assert.deepEqual(before.world[k],after.world[k]);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 Object.assign(report,{profileAndStoryUnchanged:true,ordinarySaveUntouched:true,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));
 console.log('PASS WALNUT PEDESTRIAN '+JSON.stringify({closed:{frames:report.closed.samples.length,minZ:report.closed.minZ,distance:report.closed.distance,simHeld:report.closed.simHeld},open:{distance:report.open.distance,railFrames:report.open.railFrames,trafficChecks:report.open.trafficChecks,end:report.open.end},captures:report.captures.map(c=>({id:c.id,sha256:c.sha256,rail:c.state.rail.stage,pose:c.state.pose.player})),storyUnchanged:true}));
 await context.close();
}catch(e){if(page)await page.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:75}).catch(()=>{});throw e;}
finally{await browser.close();}
