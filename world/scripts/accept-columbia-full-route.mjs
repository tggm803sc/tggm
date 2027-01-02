// Real browser regression; one disposable SC-9 starting pose, no scene/position
// setters after initialization. The engine's regular physics update is accelerated.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { sc9LanePoints } from '../src/world/life/chester-sc9-route.js';
import { canPlanColumbiaReview } from '../src/world/data/columbia-corridor-review.js';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:8796');
assert.equal(origin.hostname, '127.0.0.1');
const out = new URL('../columbia-full-route-evidence/', import.meta.url);
await mkdir(out, {recursive:true});
const evidence = {passed:false, scope:'single eligible disposable Chester career, ordinary map GPS selection, continuous physical route and return; no position/scene setters after initial save', steps:[], errors:[], buildSha256:createHash('sha256').update(await readFile(new URL('../dist/world.html',import.meta.url))).digest('hex')};
const lane = sc9LanePoints(-2.45);
const heading = Math.atan2(lane[1].x-lane[0].x,lane[1].z-lane[0].z);
const start = {...lane[0], heading, y:0};
const id = 'family-sedan';
const profile = createPlayerProfile({avatar:defaultAvatarConfig({name:'Columbia Full Route QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.settings={...save.settings,sound:false,reducedMotion:true,profile:'mobile-low',displayProfile:'mobile'};
save.world.hour=10;
save.world.entry={...save.world.entry,stage:'chester',vehicleId:id,starterGaragePending:false,movingDay:{...save.world.entry.movingDay,firstNightClosed:true}};
save.world.garage={...save.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG QA',fuel:100,condition:100}]};
assert.ok(canPlanColumbiaReview({sceneId:'scene-neighborhood',save}));
const staged=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'vehicle',player:start,vehicle:{...start,id},seatId:'driver'});
const mem=new Map();
assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const norm=v=>Math.atan2(Math.sin(v),Math.cos(v));
function densify(path,step=1.2){
 const result=[path[0]];
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/step));
  for(let k=1;k<=n;k++)result.push({x:a.x+(b.x-a.x)*k/n,z:a.z+(b.z-a.z)*k/n});
 }
 return result;
}
const straight=(x,a,b)=>[{x,z:a},{x,z:b}];
let browser,context,page;
function record(name,data){const step={name,...data};evidence.steps.push(step);console.log(JSON.stringify(step));}
try{
 browser=await chromium.launch({...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 context=await browser.newContext({viewport:{width:760,height:510},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());
 await context.addInitScript(({key,value})=>{if(!localStorage.getItem(key))localStorage.setItem(key,value);},{key:SAVE_KEY,value:mem.get(SAVE_KEY)});
 page=await context.newPage();page.setDefaultTimeout(70000);
 page.on('pageerror',e=>evidence.errors.push('page: '+e.message));
 page.on('console',m=>{if(m.type()==='error')evidence.errors.push('console: '+m.text())});
 page.on('response',r=>{if(r.status()>=400)evidence.errors.push('http: '+r.status()+' '+r.url())});
 page.on('requestfailed',r=>{if(new URL(r.url()).origin===origin.origin && r.failure()?.errorText!=='net::ERR_ABORTED')evidence.errors.push('request: '+r.url()+' '+r.failure()?.errorText)});
 async function ready(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.());
  await page.locator('.w-loadscreen').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity?.status!=='loading');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
 }
 const state=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {scene:s.debugState.sceneId,vehicle:s.debugDriveState(),player:s.debugPosition}});
 const persistent=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.save;return {cash:s.profile.cash,garage:s.world.garage}});
 const tick=(n=8)=>page.evaluate(n=>{const s=window.__TGG_WORLD__.session;for(let i=0;i<n;i++)s.debugTick(1/60)},n);
 await page.goto(origin.origin+'/world.html#debug',{waitUntil:'domcontentloaded'});await ready();
 const seeded=await state();assert.equal(seeded.scene,'scene-neighborhood');assert.ok(Math.hypot(seeded.vehicle.x-start.x,seeded.vehicle.z-start.z)<1.5);record('chester_start',seeded);
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/World map/i}).click();
 await page.locator('.tgg-map-layer[data-layer="south-carolina"]').click();
 await page.getByRole('button',{name:'Columbia, planned',exact:true}).click();
 assert.equal(await page.locator('.tgg-map-root').getAttribute('data-selected-south-carolina'),'columbia');
 const locked=page.getByRole('button',{name:/^NOT IN THIS BUILD(?:\s|$)/i});
 assert.equal(await locked.count(),1,'expected one locked regional destination');
 assert.ok(await locked.isDisabled());
 const review=page.getByRole('button',{name:/^PLAN I-77 SOUTH REVIEW ROUTE(?:\s|$)/i});
 assert.equal(await review.count(),1,'eligible career has a single review GPS route');
 await review.click();
 const planned=await state();assert.equal(planned.scene,seeded.scene);assert.ok(Math.hypot(planned.vehicle.x-seeded.vehicle.x,planned.vehicle.z-seeded.vehicle.z)<.5);
 record('normal_map_selection',{locked:true,positionUnchanged:true,scene:planned.scene});
 let cdp=await context.newCDPSession(page),touching=false;
 async function stick(x,y){
  if(!x&&!y){if(touching)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});touching=false;return}
  const rect=await page.locator('.w-stick').boundingBox();assert.ok(rect);
  await cdp.send('Input.dispatchTouchEvent',{type:touching?'touchMove':'touchStart',touchPoints:[{id:1,x:rect.x+rect.width/2+x*rect.width*.38,y:rect.y+rect.height/2+y*rect.height*.38}]});touching=true;
 }
 async function follow(path,target,{pace=9,minDistance=0,finish=null,maxDeviation=4,lookahead=2,steerGain=1.85,steerLimit=.82}={}){
  const points=densify(path),first=await state(); let closest=0,travel=0,prior=first.vehicle,deviation=0;
  try{for(let frame=0;frame<5000;frame++){
   const a=await state(),p=a.vehicle;
   if(target&&a.scene===target){assert.ok(p.canDrive&&p.seated);assert.ok(travel>=minDistance,'insufficient physical travel '+travel);record('drive_gate',{from:first.scene,to:target,metres:travel,maxDeviation:deviation,arrival:a});return a}
   assert.equal(a.scene,first.scene,'unexpected scene transition');assert.ok(p.canDrive&&p.seated,'driver lost');
   const delta=Math.hypot(p.x-prior.x,p.z-prior.z);assert.ok(delta<20,'unexpected displacement '+delta);travel+=delta;prior=p;
   let nearest=Infinity;
   for(let k=closest;k<Math.min(points.length,closest+20);k++){const d=Math.hypot(points[k].x-p.x,points[k].z-p.z);if(d<nearest){closest=k;nearest=d}}
   deviation=Math.max(deviation,nearest);assert.ok(nearest<=maxDeviation,'left authored road '+JSON.stringify({a,nearest,closest}));
   if(finish?.(p)){assert.ok(travel>=minDistance);record('drive_segment',{scene:a.scene,metres:travel,maxDeviation:deviation,arrival:a});return a}
   const aim=points[Math.min(points.length-1,closest+Math.max(1,Math.round(lookahead+Math.abs(p.speed)*.4)))];
   const error=norm(Math.atan2(aim.x-p.x,aim.z-p.z)-p.heading);
   await stick(-Math.max(-steerLimit,Math.min(steerLimit,error*steerGain)),p.speed<pace?-.72:p.speed>pace+1.5?.35:0);
   await tick(12);
   if(frame%200===0)console.log('drive progress',first.scene,frame,Math.round(travel),p);
  }throw Error('route timed out '+JSON.stringify(await state()))}finally{await stick(0,0)}
 }
 async function brake(){await page.keyboard.down('Space');try{for(let i=0;i<80;i++){await tick(12);if(Math.abs((await state()).vehicle.speed)<.2)return}}finally{await page.keyboard.up('Space')}throw Error('brake failed')}
 await follow(lane,'scene-corridor',{minDistance:1100,pace:10,maxDeviation:4.8});
 await follow(straight(28,96,5),'scene-i77-southern',{minDistance:65});
 await follow(straight(28,414,-18),'scene-corridor-columbia',{minDistance:400});
 await follow(straight(28,506,-5),'scene-columbia-arrival',{minDistance:480});
 await follow(straight(4,75,28),null,{pace:6,minDistance:20,finish:p=>p.z<45});
 await brake();let arrived=await state();record('arrived_and_braked',arrived);
 await page.screenshot({path:new URL('arrival.png',out).pathname});
 await page.keyboard.press('e');for(let i=0;i<12;i++)await tick(12);
 const foot=await state();assert.equal(foot.player.mode,'foot');await page.keyboard.down('w');try{await tick(45)}finally{await page.keyboard.up('w')}
 const walked=await state();assert.ok(Math.hypot(walked.player.x-foot.player.x,walked.player.z-foot.player.z)>1);record('walk_in_columbia',{foot,walked});
 // Return to the actual driver-door side, not an assumed symmetric key
 // duration: the generic entry logic selects the nearest authored seat.
 // A short backward walk can overshoot into the rear-left seat.
 const parked=arrived.vehicle;
 const relative=(p)=>{const dx=p.x-parked.x,dz=p.z-parked.z;return {x:dx*Math.cos(parked.heading)-dz*Math.sin(parked.heading),z:dx*Math.sin(parked.heading)+dz*Math.cos(parked.heading)}};
 let door=null;
 for(let i=0;i<48;i++){
  const pos=await state();assert.equal(pos.player.mode,'foot');assert.ok(Math.hypot(pos.vehicle.x-parked.x,pos.vehicle.z-parked.z)<.15,'parked car moved');
  const local=relative(pos.player);
  if(local.x < -1 && local.x > -4 && local.z >= .35 && local.z <= 1.25){door={...pos,local};break;}
  assert.ok(local.x < -1 && local.x > -4,'left driver-door side '+JSON.stringify(local));
  const key=local.z>1.25?'s':'w';
  await page.keyboard.down(key);try{await tick(4)}finally{await page.keyboard.up(key)}
 }
 assert.ok(door,'could not walk back to front driver door '+JSON.stringify(await state()));
 record('driver_door_approach',door);
 await page.keyboard.press('e');
 let reentered=null;
 for(let i=0;i<40;i++){
  await tick(12);const a=await state();
  if(a.vehicle.mode==='vehicle' && a.vehicle.seated && !a.vehicle.entering){
   assert.equal(a.vehicle.seat,'driver','selected a passenger seat '+JSON.stringify(a));
   if(a.vehicle.canDrive){reentered=a;break;}
  }
 }
 assert.ok(reentered,'could not return to same vehicle '+JSON.stringify(await state()));
 assert.ok(Math.hypot(reentered.vehicle.x-parked.x,reentered.vehicle.z-parked.z)<.15);
 record('same_car_driver_reentry',reentered);
 await page.keyboard.press('Escape');await page.getByRole('button',{name:/Save career/i}).click();
 const before=await state(),saved=await persistent();await page.reload({waitUntil:'domcontentloaded'});await ready();
 const restored=await state();assert.equal(restored.scene,before.scene);assert.ok(Math.hypot(restored.vehicle.x-before.vehicle.x,restored.vehicle.z-before.vehicle.z)<1.5);assert.deepEqual(await persistent(),saved);
 record('arrival_save_reload',{before,restored,careerAndGarageUnchanged:true});
 cdp=await context.newCDPSession(page);touching=false;
 // The original four-metre-radius arc was tighter than the vehicle could
 // follow at its commanded speed. Use the 16m paved avenue's width, slower
 // input and shorter steering lookahead; keep the same off-path assertion.
 const p=restored.vehicle,radius=5.8,turn=[{x:p.x,z:p.z},{x:radius,z:32},{x:radius,z:26}];
 for(let i=1;i<=24;i++){const t=Math.PI*i/24;turn.push({x:radius*Math.cos(t),z:26-radius*Math.sin(t)})}
 turn.push({x:-radius,z:40},{x:-4,z:62},{x:-4,z:90});
 await follow(turn,'scene-corridor-columbia',{pace:2.8,minDistance:40,lookahead:1,steerGain:2.2,steerLimit:.9});
 await follow(straight(5,9,520),'scene-i77-southern',{minDistance:480});
 await follow(straight(5,-5,415),'scene-corridor',{minDistance:390});
 const back=[{x:2.6,z:18},{x:2.6,z:860}];
 for(let i=1;i<=32;i++){const t=Math.PI*i/32;back.push({x:14-11.4*Math.cos(t),z:860+11.4*Math.sin(t)})}
 back.push({x:25.4,z:150},{x:25,z:130},{x:2,z:58},{x:2,z:5});
 await follow(back,'scene-neighborhood',{pace:7,minDistance:1500,maxDeviation:4.8});
 await brake();record('returned_chester',await state());await page.screenshot({path:new URL('return.png',out).pathname});
 assert.deepEqual(evidence.errors,[]);evidence.passed=true;
}catch(e){evidence.failure=String(e);if(page){try{evidence.lastState=await page.evaluate(()=>{const s=window.__TGG_WORLD__?.session;return s?{scene:s.debugState.sceneId,vehicle:s.debugDriveState(),player:s.debugPosition}:null});evidence.lastPageText=(await page.locator('body').innerText({timeout:5000})).slice(0,8000);await page.screenshot({path:new URL('failure.png',out).pathname,timeout:10000});}catch{}}throw e}finally{await writeFile(new URL('receipt.json',out),JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));await context?.close();await browser?.close()}
